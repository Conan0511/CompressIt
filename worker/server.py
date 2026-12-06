"""
CompressIt Cloud GPU Worker (FastAPI + Chunked Uploads + Async Jobs + FFmpeg/NVENC)

Runs on:
  - Google Colab Free T4 GPU (via colab/CompressIt_GPU_Worker.ipynb + Cloudflare Quick Tunnel)
  - Modal.com Starter Plan ($30/mo free credits, via worker/modal_app.py)
  - Oracle Cloud Always Free ARM VPS / any local machine (uvicorn worker.server:app --port 8000)

Architecture:
  - 4 MiB chunked uploads (bypasses Cloudflare's 100 MB single-request cap & retries flaky links)
  - Async background worker thread with FFmpeg `-progress pipe:1` live % / speed reporting
    (bypasses Cloudflare's 100s idle HTTP timeout completely)
  - Temporary files are deleted automatically right after download or cancellation.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import BackgroundTasks, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

APP_VERSION = "2.0.0"
MAX_UPLOAD_BYTES = int(os.environ.get("COMPRESSIT_MAX_UPLOAD_MB", "400")) * 1024 * 1024
JOB_TTL_SECONDS = 1800  # Auto-expire abandoned jobs after 30 minutes

app = FastAPI(title="CompressIt Cloud Worker", version=APP_VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "X-CompressIt-Engine",
        "X-CompressIt-Codec",
        "X-CompressIt-Elapsed-Ms",
    ],
)


def _detect_capabilities() -> dict[str, Any]:
    gpu_name = "CPU"
    has_gpu = False
    has_nvenc = False
    has_rife = shutil.which("rife-ncnn-vulkan") is not None

    try:
        smi = subprocess.run(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        if smi.returncode == 0 and smi.stdout.strip():
            gpu_name = smi.stdout.strip().splitlines()[0].strip()
            has_gpu = True
    except Exception:
        pass

    if has_gpu:
        try:
            enc = subprocess.run(
                ["ffmpeg", "-hide_banner", "-encoders"],
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            if enc.returncode == 0 and "h264_nvenc" in enc.stdout:
                probe = subprocess.run(
                    [
                        "ffmpeg",
                        "-hide_banner",
                        "-loglevel",
                        "error",
                        "-f",
                        "lavfi",
                        "-i",
                        "color=c=black:s=128x128:d=0.1",
                        "-frames:v",
                        "1",
                        "-c:v",
                        "h264_nvenc",
                        "-f",
                        "null",
                        "-",
                    ],
                    capture_output=True,
                    timeout=6,
                    check=False,
                )
                has_nvenc = probe.returncode == 0
        except Exception:
            has_nvenc = False

    return {
        "status": "ok",
        "version": APP_VERSION,
        "chunked": True,
        "gpu": has_gpu,
        "gpuName": gpu_name,
        "nvenc": has_nvenc,
        "rife": has_rife,
        "maxUploadMb": MAX_UPLOAD_BYTES // (1024 * 1024),
    }


CAPABILITIES = _detect_capabilities()


@dataclass
class JobState:
    id: str
    work_dir: str
    in_path: Path
    out_path: Path
    filename: str
    expected_size: int
    duration_sec: float
    options: dict[str, Any]
    status: str = "uploading"  # uploading | queued | encoding | done | error | cancelled
    progress: float = 0.0
    speed: str = ""
    message: str = "Waiting for upload chunks…"
    engine_label: str = ""
    codec_label: str = ""
    error: str | None = None
    uploaded_bytes: int = 0
    created_at: float = field(default_factory=time.time)
    started_at: float = 0.0
    elapsed_ms: int = 0
    proc: subprocess.Popen[str] | None = None
    cancelled: bool = False


JOBS: dict[str, JobState] = {}
JOBS_LOCK = threading.Lock()


def _cleanup_dir(path: str) -> None:
    shutil.rmtree(path, ignore_errors=True)


def _prune_old_jobs() -> None:
    now = time.time()
    to_remove: list[tuple[str, str]] = []
    with JOBS_LOCK:
        for job_id, job in list(JOBS.items()):
            if now - job.created_at > JOB_TTL_SECONDS and job.status != "encoding":
                to_remove.append((job_id, job.work_dir))
                del JOBS[job_id]
    for _, work_dir in to_remove:
        _cleanup_dir(work_dir)


def _probe_duration_sec(in_path: Path) -> float:
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                str(in_path),
            ],
            capture_output=True,
            text=True,
            timeout=8,
            check=False,
        )
        val = float((res.stdout or "").strip())
        return val if val > 0 else 0.0
    except Exception:
        return 0.0


def _build_ffmpeg_command(
    in_path: Path,
    out_path: Path,
    opts: dict[str, Any],
    use_nvenc: bool,
    allow_zscale: bool = True,
) -> tuple[list[str], str]:
    target_w = int(opts.get("targetWidth") or 1080)
    target_h = int(opts.get("targetHeight") or 1920)
    downscale = bool(opts.get("downscale", False))
    fps_cap = str(opts.get("fpsCap") or "source")
    fps_boost = str(opts.get("fpsBoost") or "off")
    source_fps = opts.get("sourceFps")
    mode = str(opts.get("mode") or "ultra-crf")
    target_bps = max(250_000, int(opts.get("targetVideoBitrateBps") or 8_500_000))
    audio_kbps = int(opts.get("audioBitrateKbps") or 192)
    has_audio = bool(opts.get("hasAudio", True))
    can_copy_audio = bool(opts.get("canCopyAudio", False))
    enhance_quality = bool(opts.get("enhanceQuality", False))
    tonemap_hdr = bool(opts.get("tonemapHdr", False))
    is_hdr_source = bool(opts.get("isHdrSource", False))
    color_primaries = opts.get("colorPrimaries")

    filters: list[str] = []

    if downscale:
        filters.append(f"scale={target_w}:{target_h}:flags=lanczos")

    if fps_boost == "blend-60":
        # Fast, artifact-free temporal blend (10-20x faster than full mci)
        filters.append("minterpolate=fps=60:mi_mode=blend")
    elif fps_boost == "optical-flow-60":
        # Tuned EPZS + bilateral motion estimation: ~5x faster than default bidir+vsbmc
        filters.append(
            "minterpolate=fps=60:mi_mode=mci:mc_mode=obmc:me_mode=bilat:me=epzs:mb_size=16:search_param=16:scd=fdiff"
        )
    elif fps_boost == "dup-60":
        filters.append("fps=60")

    if allow_zscale and tonemap_hdr and is_hdr_source:
        filters.append(
            "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
            "tonemap=tonemap=hable:desat=2,zscale=t=bt709:m=bt709:r=tv,format=yuv420p"
        )
    elif allow_zscale and tonemap_hdr and color_primaries == "bt2020":
        filters.append(
            "zscale=p=bt709:t=bt709:m=bt709:r=limited:dither=error_diffusion,format=yuv420p"
        )

    if enhance_quality:
        # Fast SIMD clarity pass: 3x3 luma sharpen (3x faster than 5x5 + hqdn3d) + crisp micro-contrast/color
        filters.append("unsharp=3:3:0.65:3:3:0.0,eq=contrast=1.03:saturation=1.06")

    filters.append("format=yuv420p")

    cmd: list[str] = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-progress",
        "pipe:1",
        "-nostats",
        "-y",
        "-threads",
        "0",
        "-filter_threads",
        "0",
        "-i",
        str(in_path),
        "-map",
        "0:v:0",
    ]

    if has_audio:
        cmd += ["-map", "0:a:0?"]
    else:
        cmd += ["-an"]

    if filters:
        cmd += ["-vf", ",".join(filters)]

    if tonemap_hdr:
        cmd += [
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            "-colorspace",
            "bt709",
            "-color_range",
            "tv",
        ]

    if fps_boost != "off":
        cmd += ["-r", "60"]
    elif fps_cap != "source":
        cap_num = int(fps_cap)
        if not source_fps or float(source_fps) > cap_num + 0.5:
            cmd += ["-r", str(cap_num)]

    if use_nvenc:
        codec_label = "H.264 (NVIDIA NVENC)"
        # Fast GPU p3 + Spatial/Temporal AQ + B-frames: sharp detail at ~45% smaller file size
        cmd += [
            "-c:v",
            "h264_nvenc",
            "-pix_fmt",
            "yuv420p",
            "-profile:v",
            "high",
            "-preset",
            "p3",
            "-spatial_aq",
            "1",
            "-temporal_aq",
            "1",
            "-bf",
            "3",
            "-rc-lookahead",
            "16",
        ]
        if mode == "ultra-crf":
            cmd += [
                "-rc",
                "vbr",
                "-cq",
                "19",
                "-b:v",
                "0",
                "-maxrate",
                "14000000",
                "-bufsize",
                "28000000",
            ]
        elif mode == "vbv-7m":
            cmd += ["-rc", "vbr", "-b:v", "7000000", "-maxrate", "7000000", "-bufsize", "7000000"]
        elif mode == "target-bitrate":
            cmd += [
                "-rc",
                "vbr",
                "-b:v",
                str(target_bps),
                "-maxrate",
                str(int(target_bps * 1.25)),
                "-bufsize",
                str(int(target_bps * 2)),
            ]
        else:
            cmd += [
                "-rc",
                "vbr",
                "-cq",
                "23",
                "-b:v",
                "0",
                "-maxrate",
                str(target_bps),
                "-bufsize",
                str(int(target_bps * 2)),
            ]
    else:
        codec_label = "H.264 (Cloud libx264)"
        cmd += ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "high"]
        if mode == "ultra-crf":
            cmd += [
                "-preset",
                "fast",
                "-crf",
                "18",
                "-maxrate",
                "14000000",
                "-bufsize",
                "28000000",
            ]
        elif mode == "vbv-7m":
            cmd += [
                "-preset",
                "veryfast",
                "-b:v",
                "7000000",
                "-maxrate",
                "7000000",
                "-bufsize",
                "7000000",
            ]
        elif mode == "target-bitrate":
            cmd += [
                "-preset",
                "veryfast",
                "-b:v",
                str(target_bps),
                "-maxrate",
                str(int(target_bps * 1.25)),
                "-bufsize",
                str(int(target_bps * 2)),
            ]
        else:
            cmd += [
                "-preset",
                "veryfast",
                "-crf",
                "23",
                "-maxrate",
                str(target_bps),
                "-bufsize",
                str(int(target_bps * 2)),
            ]

    if has_audio:
        if can_copy_audio:
            cmd += ["-c:a", "copy"]
        else:
            cmd += [
                "-c:a",
                "aac",
                "-profile:a",
                "aac_low",
                "-b:a",
                f"{audio_kbps}k",
                "-ar",
                "48000",
                "-ac",
                "2",
            ]

    cmd += [
        "-metadata",
        "comment=Optimized by CompressIt Cloud",
        "-movflags",
        "+faststart",
        str(out_path),
    ]
    return cmd, codec_label


def _run_ffmpeg_with_progress(
    job: JobState,
    cmd: list[str],
    codec_label: str,
) -> tuple[int, str]:
    job.codec_label = codec_label
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1,
    )
    job.proc = proc

    duration = job.duration_sec or 0.0
    assert proc.stdout is not None
    for raw_line in proc.stdout:
        if job.cancelled:
            proc.terminate()
            break
        line = raw_line.strip()
        if line.startswith("out_time_us=") or line.startswith("out_time_ms="):
            val_str = line.split("=", 1)[1]
            if val_str.isdigit():
                us = int(val_str)
                if duration > 0:
                    pct = min(0.99, (us / 1_000_000.0) / duration)
                    job.progress = max(job.progress, pct)
        elif line.startswith("speed="):
            spd = line.split("=", 1)[1].strip()
            if spd and spd != "N/A":
                job.speed = spd
                job.message = f"Encoding on {job.engine_label} ({codec_label}) · {spd}"
        elif line == "progress=end":
            job.progress = 1.0

    _, stderr_text = proc.communicate()
    job.proc = None
    return proc.returncode, (stderr_text or "")


def _execute_job_thread(job_id: str) -> None:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        return

    job.started_at = time.perf_counter()
    job.status = "encoding"
    job.engine_label = (
        f"Cloud GPU ({CAPABILITIES['gpuName']})" if CAPABILITIES["gpu"] else "Cloud CPU"
    )
    job.message = f"Starting FFmpeg on {job.engine_label}…"

    try:
        if job.duration_sec <= 0:
            job.duration_sec = _probe_duration_sec(job.in_path)

        use_nvenc = bool(CAPABILITIES["nvenc"])
        cmd, codec_label = _build_ffmpeg_command(
            job.in_path, job.out_path, job.options, use_nvenc=use_nvenc
        )
        code, stderr_text = _run_ffmpeg_with_progress(job, cmd, codec_label)

        if job.cancelled:
            job.status = "cancelled"
            _cleanup_dir(job.work_dir)
            return

        # Fallback 1: NVENC failed -> retry on native multithreaded libx264
        if code != 0 and use_nvenc:
            job.progress = 0.0
            job.message = "NVENC unavailable for this stream · retrying on Cloud libx264…"
            cmd, codec_label = _build_ffmpeg_command(
                job.in_path, job.out_path, job.options, use_nvenc=False
            )
            code, stderr_text = _run_ffmpeg_with_progress(job, cmd, codec_label)

        # Fallback 2: zscale filter missing -> retry without zscale
        if code != 0 and job.options.get("tonemapHdr") and not job.cancelled:
            job.progress = 0.0
            job.message = "Retrying SDR encode without zscale…"
            cmd, codec_label = _build_ffmpeg_command(
                job.in_path, job.out_path, job.options, use_nvenc=False, allow_zscale=False
            )
            code, stderr_text = _run_ffmpeg_with_progress(job, cmd, codec_label)

        if job.cancelled:
            job.status = "cancelled"
            _cleanup_dir(job.work_dir)
            return

        if code != 0 or not job.out_path.exists() or job.out_path.stat().st_size == 0:
            err_tail = re.sub(r"\s+", " ", stderr_text[-500:]).strip()
            job.status = "error"
            job.error = f"Cloud FFmpeg failed (exit {code}): {err_tail or 'unknown error'}"
            _cleanup_dir(job.work_dir)
            return

        # Delete source input right away to free disk space; keep only output.mp4 until downloaded
        try:
            job.in_path.unlink(missing_ok=True)
        except Exception:
            pass

        job.elapsed_ms = int((time.perf_counter() - job.started_at) * 1000)
        job.progress = 1.0
        job.status = "done"
        job.message = "Render complete · ready to download"
    except Exception as exc:
        job.status = "error"
        job.error = str(exc)
        _cleanup_dir(job.work_dir)


@app.get("/health")
def health() -> dict[str, Any]:
    _prune_old_jobs()
    return CAPABILITIES


@app.post("/api/jobs")
async def create_job(request: Request) -> dict[str, Any]:
    _prune_old_jobs()
    body = await request.json()
    filename = str(body.get("filename") or "input.mp4")
    size = int(body.get("size") or 0)
    duration = float(body.get("duration") or 0.0)
    options = body.get("options") or {}

    if size > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds Cloud Worker limit ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
        )

    job_id = uuid.uuid4().hex[:16]
    work_dir = tempfile.mkdtemp(prefix=f"compressit_{job_id}_")
    ext = Path(filename).suffix.lower() or ".mp4"
    in_path = Path(work_dir) / f"input{ext}"
    out_path = Path(work_dir) / "output.mp4"
    in_path.touch()

    job = JobState(
        id=job_id,
        work_dir=work_dir,
        in_path=in_path,
        out_path=out_path,
        filename=filename,
        expected_size=size,
        duration_sec=duration,
        options=options,
    )
    with JOBS_LOCK:
        JOBS[job_id] = job

    return {"id": job_id, "chunkSize": 8 * 1024 * 1024, "concurrency": 3}


@app.put("/api/jobs/{job_id}/chunk")
async def upload_chunk(
    job_id: str,
    request: Request,
    x_upload_offset: int = Header(default=0),
) -> dict[str, Any]:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job or job.status != "uploading":
        raise HTTPException(status_code=404, detail="Upload session not found or already started.")

    chunk = await request.body()
    if not chunk:
        return {"ok": True, "uploadedBytes": job.uploaded_bytes}

    end_offset = x_upload_offset + len(chunk)
    if end_offset > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Upload exceeds worker size limit.")

    # Atomic positional write so parallel out-of-order chunks never collide
    fd = os.open(str(job.in_path), os.O_RDWR | os.O_CREAT, 0o600)
    try:
        written = 0
        view = memoryview(chunk)
        while written < len(chunk):
            written += os.pwrite(fd, view[written:], x_upload_offset + written)
    finally:
        os.close(fd)

    job.uploaded_bytes = max(job.uploaded_bytes, end_offset)
    return {"ok": True, "uploadedBytes": job.uploaded_bytes}


@app.post("/api/jobs/{job_id}/start")
def start_job(job_id: str) -> dict[str, Any]:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found.")
        if job.status != "uploading":
            return {"ok": True, "status": job.status}
        job.status = "queued"
        job.message = "Queued on Cloud GPU…"

    worker = threading.Thread(target=_execute_job_thread, args=(job_id,), daemon=True)
    worker.start()
    return {"ok": True, "status": "queued"}


@app.get("/api/jobs/{job_id}/status")
def job_status(job_id: str) -> dict[str, Any]:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found or expired.")

    return {
        "id": job.id,
        "status": job.status,
        "progress": round(job.progress, 4),
        "speed": job.speed,
        "message": job.message,
        "engine": job.engine_label,
        "codec": job.codec_label,
        "elapsedMs": job.elapsed_ms,
        "error": job.error,
        "outputSize": job.out_path.stat().st_size if job.status == "done" and job.out_path.exists() else 0,
    }


@app.get("/api/jobs/{job_id}/result")
def job_result(job_id: str, background_tasks: BackgroundTasks) -> FileResponse:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job or job.status != "done" or not job.out_path.exists():
        raise HTTPException(status_code=404, detail="Rendered file not ready or already deleted.")

    def _finalize() -> None:
        with JOBS_LOCK:
            JOBS.pop(job_id, None)
        _cleanup_dir(job.work_dir)

    background_tasks.add_task(_finalize)
    return FileResponse(
        path=str(job.out_path),
        media_type="video/mp4",
        filename="compressit_cloud_output.mp4",
        headers={
            "X-CompressIt-Engine": job.engine_label or "cloud-gpu",
            "X-CompressIt-Codec": job.codec_label or "H.264 (Cloud)",
            "X-CompressIt-Elapsed-Ms": str(job.elapsed_ms),
        },
    )


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict[str, Any]:
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        return {"ok": True}

    job.cancelled = True
    if job.proc and job.proc.poll() is None:
        try:
            job.proc.terminate()
        except Exception:
            pass
    job.status = "cancelled"
    _cleanup_dir(job.work_dir)
    with JOBS_LOCK:
        JOBS.pop(job_id, None)
    return {"ok": True}


# Legacy single-POST endpoint kept for small clips / backward compatibility
@app.post("/api/process")
async def process_video_legacy(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    options: str = Form("{}"),
) -> FileResponse:
    try:
        opts = json.loads(options) if options else {}
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid options JSON: {exc}") from exc

    job_id = uuid.uuid4().hex[:16]
    work_dir = tempfile.mkdtemp(prefix=f"compressit_{job_id}_")
    ext = Path(file.filename or "input.mp4").suffix.lower() or ".mp4"
    in_path = Path(work_dir) / f"input{ext}"
    out_path = Path(work_dir) / "output.mp4"

    with in_path.open("wb") as handle:
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            handle.write(chunk)

    job = JobState(
        id=job_id,
        work_dir=work_dir,
        in_path=in_path,
        out_path=out_path,
        filename=file.filename or "input.mp4",
        expected_size=in_path.stat().st_size,
        duration_sec=0.0,
        options=opts,
    )
    with JOBS_LOCK:
        JOBS[job_id] = job

    _execute_job_thread(job_id)
    if job.status != "done" or not out_path.exists():
        err = job.error or "Cloud encode failed."
        with JOBS_LOCK:
            JOBS.pop(job_id, None)
        _cleanup_dir(work_dir)
        raise HTTPException(status_code=500, detail=err)

    def _finalize() -> None:
        with JOBS_LOCK:
            JOBS.pop(job_id, None)
        _cleanup_dir(work_dir)

    background_tasks.add_task(_finalize)
    return FileResponse(
        path=str(out_path),
        media_type="video/mp4",
        filename="compressit_cloud_output.mp4",
        headers={
            "X-CompressIt-Engine": job.engine_label,
            "X-CompressIt-Codec": job.codec_label,
            "X-CompressIt-Elapsed-Ms": str(job.elapsed_ms),
        },
    )
