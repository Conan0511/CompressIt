"""
CompressIt Cloud GPU Worker (FastAPI + FFmpeg + NVIDIA NVENC + optional RIFE)

Runs on:
  - Google Colab Free T4 GPU (via colab/CompressIt_GPU_Worker.ipynb + Cloudflare Quick Tunnel)
  - Modal.com Starter Plan ($30/mo free credits, via worker/modal_app.py)
  - Oracle Cloud Always Free ARM VPS / any local machine (uvicorn worker.server:app --port 8000)

Privacy: Temporary upload and output files are deleted immediately after streaming the response.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

APP_VERSION = "1.0.0"
MAX_UPLOAD_BYTES = int(os.environ.get("COMPRESSIT_MAX_UPLOAD_MB", "400")) * 1024 * 1024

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
                # Verify NVENC actually initializes on this driver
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
        "gpu": has_gpu,
        "gpuName": gpu_name,
        "nvenc": has_nvenc,
        "rife": has_rife,
        "maxUploadMb": MAX_UPLOAD_BYTES // (1024 * 1024),
    }


CAPABILITIES = _detect_capabilities()


@app.get("/health")
def health() -> dict[str, Any]:
    return CAPABILITIES


def _cleanup_dir(path: str) -> None:
    shutil.rmtree(path, ignore_errors=True)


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
    tonemap_hdr = bool(opts.get("tonemapHdr", False))
    is_hdr_source = bool(opts.get("isHdrSource", False))
    color_primaries = opts.get("colorPrimaries")

    filters: list[str] = []

    if downscale:
        filters.append(f"scale={target_w}:{target_h}:flags=lanczos")

    if fps_boost == "blend-60":
        filters.append("minterpolate=fps=60:mi_mode=blend")
    elif fps_boost == "optical-flow-60":
        filters.append(
            "minterpolate=fps=60:mi_mode=mci:mc_mode=obmc:me_mode=bidir:vsbmc=1:scd=fdiff"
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
    else:
        filters.append("format=yuv420p")

    cmd: list[str] = ["ffmpeg", "-hide_banner", "-y", "-i", str(in_path), "-map", "0:v:0"]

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
        cmd += ["-c:v", "h264_nvenc", "-pix_fmt", "yuv420p", "-profile:v", "high", "-preset", "p6"]
        if mode == "ultra-crf":
            cmd += ["-rc", "vbr", "-cq", "17", "-b:v", "0"]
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
            cmd += ["-preset", "medium", "-crf", "16"]
        elif mode == "vbv-7m":
            cmd += [
                "-preset",
                "fast",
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
                "fast",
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
                "fast",
                "-crf",
                "23",
                "-maxrate",
                str(target_bps),
                "-bufsize",
                str(int(target_bps * 2)),
            ]

    if has_audio:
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


@app.post("/api/process")
async def process_video(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    options: str = Form("{}"),
) -> FileResponse:
    started = time.perf_counter()

    try:
        opts = json.loads(options) if options else {}
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid options JSON: {exc}") from exc

    work_dir = tempfile.mkdtemp(prefix="compressit_")
    try:
        ext = Path(file.filename or "input.mp4").suffix.lower() or ".mp4"
        in_path = Path(work_dir) / f"input{ext}"
        out_path = Path(work_dir) / "output.mp4"

        written = 0
        with in_path.open("wb") as handle:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                written += len(chunk)
                if written > MAX_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"File exceeds worker limit ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
                    )
                handle.write(chunk)

        use_nvenc = bool(CAPABILITIES["nvenc"])
        cmd, codec_label = _build_ffmpeg_command(in_path, out_path, opts, use_nvenc=use_nvenc)
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)

        # Fallback 1: if NVENC failed (e.g., unsupported pixel format/driver), retry with libx264
        if proc.returncode != 0 and use_nvenc:
            cmd, codec_label = _build_ffmpeg_command(in_path, out_path, opts, use_nvenc=False)
            proc = subprocess.run(cmd, capture_output=True, text=True, check=False)

        # Fallback 2: if zscale/tonemap filter isn't compiled in FFmpeg, retry without zscale
        if proc.returncode != 0 and opts.get("tonemapHdr"):
            cmd, codec_label = _build_ffmpeg_command(
                in_path, out_path, opts, use_nvenc=False, allow_zscale=False
            )
            proc = subprocess.run(cmd, capture_output=True, text=True, check=False)

        if proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size == 0:
            err_tail = (proc.stderr or "")[-600:].strip()
            raise HTTPException(
                status_code=500,
                detail=f"Cloud FFmpeg failed (exit {proc.returncode}): {err_tail}",
            )

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        engine_label = f"cloud-gpu ({CAPABILITIES['gpuName']})" if CAPABILITIES["gpu"] else "cloud-cpu"

        background_tasks.add_task(_cleanup_dir, work_dir)
        return FileResponse(
            path=str(out_path),
            media_type="video/mp4",
            filename="compressit_cloud_output.mp4",
            headers={
                "X-CompressIt-Engine": engine_label,
                "X-CompressIt-Codec": codec_label,
                "X-CompressIt-Elapsed-Ms": str(elapsed_ms),
            },
        )
    except Exception:
        _cleanup_dir(work_dir)
        raise
