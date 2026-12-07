"""
CompressIt Cloud GPU Worker (FastAPI + Chunked Uploads + Async Jobs + FFmpeg/NVENC + CUDA RIFE)

Runs on:
  - Google Colab Pro L4 GPU (8th-gen NVENC HQ + PyTorch CUDA RIFE AI 60 FPS)
  - Google Colab Free T4 GPU (via colab/CompressIt_GPU_Worker.ipynb + Cloudflare Quick Tunnel)
  - Modal.com Starter Plan ($30/mo free credits, via worker/modal_app.py)
  - Oracle Cloud Always Free ARM VPS / any local machine (uvicorn worker.server:app --port 8000)

Architecture:
  - 8 MiB chunked uploads (bypasses Cloudflare's 100 MB single-request cap & retries flaky links)
  - Async background worker thread with live % / speed reporting
    (bypasses Cloudflare's 100s idle HTTP timeout completely)
  - Auto-tuned NVIDIA L4/Ada NVENC HQ encoding (-preset p5 -tune hq -multipass qres)
  - Zero-disk streaming PyTorch CUDA RIFE AI 60 FPS pipe (with automatic FFmpeg fallback)
  - Temporary files are deleted automatically right after download or cancellation.
"""

from __future__ import annotations

import inspect
import json
import os
import re
import shutil
import subprocess
import sys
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

APP_VERSION = "2.1.0"
MAX_UPLOAD_BYTES = int(os.environ.get("COMPRESSIT_MAX_UPLOAD_MB", "400")) * 1024 * 1024
JOB_TTL_SECONDS = 1800  # Auto-expire abandoned jobs after 30 minutes

app = FastAPI(title="QualityMax Cloud Worker", version=APP_VERSION)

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


@app.middleware("http")
async def add_cross_origin_headers(request: Request, call_next: Any) -> Any:
    response = await call_next(request)
    # Required by strict COEP (credentialless/require-corp) browsers & Chrome Private Network Access
    response.headers.setdefault("Cross-Origin-Resource-Policy", "cross-origin")
    response.headers.setdefault("Access-Control-Allow-Private-Network", "true")
    if request.url.path == "/health" or request.url.path.endswith("/status"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response

RIFE_LOCK = threading.Lock()
_RIFE_STATE: dict[str, Any] = {
    "loaded": False,
    "model": None,
    "supports_timestep": False,
    "model_dir": "",
    "error": "",
}

_HQ_NVENC_GPU_RE = re.compile(
    r"\b(L4|L40S?|RTX\s*(30|40|50)\d{2}|RTX\s*[2456]000\s*Ada|A10G?|A40|A5000|A6000)\b",
    re.IGNORECASE,
)


def _is_hq_nvenc_gpu(gpu_name: str) -> bool:
    return bool(_HQ_NVENC_GPU_RE.search(gpu_name or ""))


def _probe_nvenc_args(extra_args: list[str], log_error: bool = False) -> bool:
    try:
        # Turing (T4) and Ada (L4) h264_nvenc require a minimum frame size of 145x145; use 256x256.
        probe = subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-f",
                "lavfi",
                "-i",
                "color=c=black:s=256x256:d=0.1",
                "-frames:v",
                "1",
                "-c:v",
                "h264_nvenc",
                "-pix_fmt",
                "yuv420p",
                *extra_args,
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            timeout=8,
            check=False,
        )
        if probe.returncode != 0 and log_error and probe.stderr:
            print(f"[QualityMax] NVENC probe failed ({' '.join(extra_args) or 'default'}): {probe.stderr.strip()}", flush=True)
        return probe.returncode == 0
    except Exception as exc:
        if log_error:
            print(f"[QualityMax] NVENC probe exception: {exc}", flush=True)
        return False


def _find_rife_model_dir() -> Path | None:
    candidates: list[Path] = []
    env_dir = os.environ.get("COMPRESSIT_RIFE_DIR", "").strip()
    if env_dir:
        candidates.append(Path(env_dir))
    candidates.extend(
        [
            Path("/content/rife/train_log"),
            Path("/content/rife"),
            Path.cwd() / "rife" / "train_log",
            Path.cwd() / "rife",
            Path.cwd() / "train_log",
        ]
    )

    for base in candidates:
        if not base.exists():
            continue
        if (base / "RIFE_HDv3.py").exists() and (base / "flownet.pkl").exists():
            return base
        for match in base.rglob("RIFE_HDv3.py"):
            parent = match.parent
            if (parent / "flownet.pkl").exists():
                return parent
    return None


def _init_cuda_rife() -> bool:
    """Detect, load, and smoke-test PyTorch CUDA RIFE (Practical-RIFE v4.x)."""
    if _RIFE_STATE["loaded"]:
        return True

    model_dir = _find_rife_model_dir()
    if not model_dir:
        return False

    try:
        import importlib.util
        import torch
        import torch.nn.functional as F

        if not torch.cuda.is_available():
            _RIFE_STATE["error"] = "CUDA not available for PyTorch RIFE"
            return False

        # Ensure both parent and model_dir are importable (handles `from train_log.IFNet_HDv3` and `from IFNet_HDv3`)
        for p in (str(model_dir.parent), str(model_dir)):
            if p not in sys.path:
                sys.path.insert(0, p)

        # If folder isn't named train_log, alias it if needed by Practical-RIFE scripts
        spec = importlib.util.spec_from_file_location("compressit_rife_hdv3", str(model_dir / "RIFE_HDv3.py"))
        if spec is None or spec.loader is None:
            return False
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        model = mod.Model()
        # PyTorch 2.6+ defaults torch.load(weights_only=True), which can reject older RIFE .pkl checkpoints
        orig_torch_load = torch.load
        try:
            model.load_model(str(model_dir), -1)
        except Exception:
            def _compat_load(*args: Any, **kwargs: Any) -> Any:
                kwargs.setdefault("weights_only", False)
                return orig_torch_load(*args, **kwargs)

            torch.load = _compat_load  # type: ignore[assignment]
            try:
                model.load_model(str(model_dir), -1)
            finally:
                torch.load = orig_torch_load  # type: ignore[assignment]
        model.eval()
        model.device()

        sig = inspect.signature(model.inference)
        supports_timestep = "timestep" in sig.parameters

        # Quick 64x64 CUDA warmup & verification test
        dummy = torch.zeros((1, 3, 64, 64), device="cuda", dtype=torch.float16)
        with torch.inference_mode(), torch.amp.autocast("cuda", dtype=torch.float16):
            if supports_timestep:
                out = model.inference(dummy, dummy, timestep=0.5, scale=1.0)
            else:
                out = model.inference(dummy, dummy, scale=1.0)
        if out is None or tuple(out.shape[-2:]) != (64, 64):
            _RIFE_STATE["error"] = "RIFE smoke test returned unexpected tensor shape"
            print(f"[QualityMax] RIFE disabled: {_RIFE_STATE['error']}", flush=True)
            return False
        del dummy, out
        torch.cuda.empty_cache()

        _RIFE_STATE["loaded"] = True
        _RIFE_STATE["model"] = model
        _RIFE_STATE["supports_timestep"] = supports_timestep
        _RIFE_STATE["model_dir"] = str(model_dir)
        _RIFE_STATE["error"] = ""
        print(f"[QualityMax] RIFE CUDA ready from {model_dir} (timestep={supports_timestep})", flush=True)
        return True
    except Exception as exc:
        _RIFE_STATE["error"] = str(exc)
        print(f"[QualityMax] RIFE disabled: {exc}", flush=True)
        return False


def _detect_capabilities() -> dict[str, Any]:
    gpu_name = "CPU"
    has_gpu = False
    has_nvenc = False
    nvenc_tier = "none"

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
                has_nvenc = _probe_nvenc_args([], log_error=True)
                if has_nvenc:
                    if _is_hq_nvenc_gpu(gpu_name) and _probe_nvenc_args(
                        ["-preset", "p5", "-tune", "hq", "-multipass", "qres", "-rc-lookahead", "32"]
                    ):
                        nvenc_tier = "hq"
                    elif _is_hq_nvenc_gpu(gpu_name) and _probe_nvenc_args(
                        ["-preset", "p5", "-tune", "hq", "-rc-lookahead", "24"]
                    ):
                        nvenc_tier = "hq-compat"
                    else:
                        nvenc_tier = "standard"
        except Exception:
            has_nvenc = False
            nvenc_tier = "none"

    has_rife = _init_cuda_rife() if has_gpu else False

    return {
        "status": "ok",
        "version": APP_VERSION,
        "chunked": True,
        "gpu": has_gpu,
        "gpuName": gpu_name,
        "nvenc": has_nvenc,
        "nvencTier": nvenc_tier,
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
    proc: subprocess.Popen[Any] | None = None
    aux_proc: subprocess.Popen[Any] | None = None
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


def _parse_fps_ratio(raw: str | None) -> float:
    if not raw:
        return 0.0
    text = raw.strip()
    if "/" in text:
        parts = text.split("/", 1)
        try:
            num = float(parts[0])
            den = float(parts[1])
            return num / den if den > 0 else 0.0
        except ValueError:
            return 0.0
    try:
        return float(text)
    except ValueError:
        return 0.0


def _probe_video_stream_info(in_path: Path) -> dict[str, Any]:
    """Probe decoded display width, height (accounting for rotation), fps, and duration."""
    info: dict[str, Any] = {"width": 0, "height": 0, "fps": 0.0, "duration": 0.0}
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height,avg_frame_rate,r_frame_rate,duration:stream_tags=rotate:stream_side_data=rotation:format=duration",
                "-of",
                "json",
                str(in_path),
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if res.returncode != 0 or not res.stdout.strip():
            return info
        data = json.loads(res.stdout)
        streams = data.get("streams") or []
        if streams:
            st = streams[0]
            w = int(st.get("width") or 0)
            h = int(st.get("height") or 0)
            rot = 0
            tags = st.get("tags") or {}
            if "rotate" in tags:
                try:
                    rot = int(float(tags["rotate"]))
                except (ValueError, TypeError):
                    rot = 0
            for sd in st.get("side_data_list") or []:
                if "rotation" in sd:
                    try:
                        rot = int(float(sd["rotation"]))
                    except (ValueError, TypeError):
                        pass
            if abs(rot) % 180 == 90:
                w, h = h, w
            info["width"] = w
            info["height"] = h
            fps = _parse_fps_ratio(st.get("avg_frame_rate"))
            if fps <= 0 or fps > 240:
                fps = _parse_fps_ratio(st.get("r_frame_rate"))
            info["fps"] = fps if 1.0 <= fps <= 240.0 else 0.0
            st_dur = st.get("duration")
            if st_dur is not None:
                try:
                    info["duration"] = max(0.0, float(st_dur))
                except (ValueError, TypeError):
                    pass
        fmt_dur = (data.get("format") or {}).get("duration")
        if fmt_dur is not None:
            try:
                val = float(fmt_dur)
                if val > 0:
                    info["duration"] = val
            except (ValueError, TypeError):
                pass
    except Exception:
        pass
    return info


def _build_video_encoder_args(
    opts: dict[str, Any],
    use_nvenc: bool,
    nvenc_tier: str = "standard",
) -> tuple[list[str], str]:
    mode = str(opts.get("mode") or "ultra-crf")
    target_bps = max(250_000, int(opts.get("targetVideoBitrateBps") or 8_500_000))
    cmd: list[str] = []

    if use_nvenc:
        if nvenc_tier == "hq":
            codec_label = "H.264 (NVIDIA NVENC HQ)"
            # 8th-gen Ada/L4 HQ profile: p5 + HQ tune + quarter-res 2-pass + 32-frame lookahead
            cmd += [
                "-c:v",
                "h264_nvenc",
                "-pix_fmt",
                "yuv420p",
                "-profile:v",
                "high",
                "-preset",
                "p5",
                "-tune",
                "hq",
                "-multipass",
                "qres",
                "-spatial_aq",
                "1",
                "-temporal_aq",
                "1",
                "-bf",
                "3",
                "-rc-lookahead",
                "32",
            ]
        elif nvenc_tier == "hq-compat":
            codec_label = "H.264 (NVIDIA NVENC HQ)"
            cmd += [
                "-c:v",
                "h264_nvenc",
                "-pix_fmt",
                "yuv420p",
                "-profile:v",
                "high",
                "-preset",
                "p5",
                "-tune",
                "hq",
                "-spatial_aq",
                "1",
                "-temporal_aq",
                "1",
                "-bf",
                "3",
                "-rc-lookahead",
                "24",
            ]
        else:
            codec_label = "H.264 (NVIDIA NVENC)"
            # Fast GPU p3 + Spatial/Temporal AQ + B-frames (T4 / standard NVENC)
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
            cq = "17" if nvenc_tier in ("hq", "hq-compat") else "19"
            maxrate = "16000000" if nvenc_tier in ("hq", "hq-compat") else "14000000"
            cmd += [
                "-rc",
                "vbr",
                "-cq",
                cq,
                "-b:v",
                "0",
                "-maxrate",
                maxrate,
                "-bufsize",
                "32000000" if nvenc_tier in ("hq", "hq-compat") else "28000000",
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
                "22" if nvenc_tier in ("hq", "hq-compat") else "23",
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

    return cmd, codec_label


def _build_ffmpeg_command(
    in_path: Path,
    out_path: Path,
    opts: dict[str, Any],
    use_nvenc: bool,
    nvenc_tier: str = "standard",
    allow_zscale: bool = True,
) -> tuple[list[str], str]:
    target_w = int(opts.get("targetWidth") or 1080)
    target_h = int(opts.get("targetHeight") or 1920)
    downscale = bool(opts.get("downscale", False))
    fps_cap = str(opts.get("fpsCap") or "source")
    fps_boost = str(opts.get("fpsBoost") or "off")
    source_fps = opts.get("sourceFps")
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

    enc_args, codec_label = _build_video_encoder_args(opts, use_nvenc=use_nvenc, nvenc_tier=nvenc_tier)
    cmd += enc_args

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
        "comment=Enhanced by QualityMax Cloud",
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


def _read_exact(stream: Any, size: int) -> bytes | None:
    chunks: list[bytes] = []
    remaining = size
    while remaining > 0:
        data = stream.read(remaining)
        if not data:
            return None
        chunks.append(data)
        remaining -= len(data)
    return b"".join(chunks) if len(chunks) > 1 else chunks[0]


def _run_rife_gpu_pipeline(
    job: JobState,
    use_nvenc: bool,
    nvenc_tier: str,
    allow_zscale: bool = True,
) -> tuple[int, str]:
    """
    Zero-disk streaming GPU RIFE 60 FPS pipeline:
      FFmpeg decode (+ scale + HDR tonemap) -> PyTorch CUDA RIFE FP16 -> FFmpeg HQ NVENC + audio mux.
    """
    import torch
    import torch.nn.functional as F

    model = _RIFE_STATE.get("model")
    if not _RIFE_STATE.get("loaded") or model is None:
        return 1, "RIFE model not loaded"
    supports_timestep = bool(_RIFE_STATE.get("supports_timestep", False))

    opts = job.options
    stream_info = _probe_video_stream_info(job.in_path)
    src_fps = float(stream_info.get("fps") or opts.get("sourceFps") or 30.0)
    if src_fps >= 58.0 or src_fps < 5.0:
        return 1, f"Source FPS ({src_fps:.2f}) does not need RIFE 60 FPS interpolation"

    duration = float(stream_info.get("duration") or job.duration_sec or 0.0)
    if duration > 0:
        job.duration_sec = duration

    downscale = bool(opts.get("downscale", False))
    if downscale:
        out_w = int(opts.get("targetWidth") or 1080)
        out_h = int(opts.get("targetHeight") or 1920)
    else:
        out_w = int(stream_info.get("width") or opts.get("targetWidth") or 1080)
        out_h = int(stream_info.get("height") or opts.get("targetHeight") or 1920)

    # Guarantee even dimensions for yuv420p and exact rawvideo frame byte size
    out_w = max(16, out_w - (out_w % 2))
    out_h = max(16, out_h - (out_h % 2))
    frame_bytes = out_w * out_h * 3
    target_fps = 60.0

    # Stage 1: Decode -> optional scale + HDR tonemap -> CFR raw RGB24 pipe
    pre_filters: list[str] = [f"scale={out_w}:{out_h}:flags=lanczos"]
    tonemap_hdr = bool(opts.get("tonemapHdr", False))
    is_hdr_source = bool(opts.get("isHdrSource", False))
    color_primaries = opts.get("colorPrimaries")
    if allow_zscale and tonemap_hdr and is_hdr_source:
        pre_filters.append(
            "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
            "tonemap=tonemap=hable:desat=2,zscale=t=bt709:m=bt709:r=tv"
        )
    elif allow_zscale and tonemap_hdr and color_primaries == "bt2020":
        pre_filters.append(
            "zscale=p=bt709:t=bt709:m=bt709:r=limited:dither=error_diffusion"
        )
    pre_filters.append("format=rgb24")

    decode_cmd = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-threads",
        "0",
        "-i",
        str(job.in_path),
        "-an",
        "-vf",
        ",".join(pre_filters),
        "-r",
        f"{src_fps:.6f}",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "pipe:1",
    ]

    # Stage 3: Raw 60 FPS RGB24 stdin + original audio -> optional clarity sharpen -> HQ NVENC / libx264
    post_filters: list[str] = []
    if bool(opts.get("enhanceQuality", False)):
        post_filters.append("unsharp=3:3:0.65:3:3:0.0,eq=contrast=1.03:saturation=1.06")
    post_filters.append("format=yuv420p")

    enc_args, base_codec_label = _build_video_encoder_args(
        opts, use_nvenc=use_nvenc, nvenc_tier=nvenc_tier
    )
    codec_label = f"RIFE AI 60 FPS + {base_codec_label}"
    job.codec_label = codec_label
    job.message = f"Starting GPU RIFE AI 60 FPS on {job.engine_label}…"

    has_audio = bool(opts.get("hasAudio", True))
    can_copy_audio = bool(opts.get("canCopyAudio", False))
    audio_kbps = int(opts.get("audioBitrateKbps") or 192)

    encode_cmd: list[str] = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-threads",
        "0",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{out_w}x{out_h}",
        "-r",
        "60",
        "-i",
        "pipe:0",
        "-i",
        str(job.in_path),
        "-map",
        "0:v:0",
    ]
    if has_audio:
        encode_cmd += ["-map", "1:a:0?"]
    else:
        encode_cmd += ["-an"]

    encode_cmd += ["-vf", ",".join(post_filters)]

    if tonemap_hdr:
        encode_cmd += [
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            "-colorspace",
            "bt709",
            "-color_range",
            "tv",
        ]

    encode_cmd += enc_args

    if has_audio:
        if can_copy_audio:
            encode_cmd += ["-c:a", "copy"]
        else:
            encode_cmd += [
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

    encode_cmd += [
        "-metadata",
        "comment=Enhanced by QualityMax Cloud (RIFE AI 60 FPS)",
        "-movflags",
        "+faststart",
        str(job.out_path),
    ]

    rife_scale = 0.5 if max(out_w, out_h) > 2160 else 1.0
    pad_align = max(128, int(128 / rife_scale))
    ph = ((out_h - 1) // pad_align + 1) * pad_align
    pw = ((out_w - 1) // pad_align + 1) * pad_align
    pad_tuple = (0, pw - out_w, 0, ph - out_h)

    def _bytes_to_gpu_tensor(raw: bytes) -> Any:
        t = (
            torch.frombuffer(bytearray(raw), dtype=torch.uint8)
            .view(out_h, out_w, 3)
            .to("cuda", non_blocking=True)
            .permute(2, 0, 1)
            .unsqueeze(0)
            .to(torch.float16)
            .div_(255.0)
        )
        if pad_tuple[1] > 0 or pad_tuple[3] > 0:
            t = F.pad(t, pad_tuple, mode="replicate")
        return t

    def _tensor_to_rgb_bytes(tensor: Any) -> bytes:
        cropped = tensor[0, :, :out_h, :out_w]
        u8 = cropped.clamp_(0.0, 1.0).mul_(255.0).round_().to(torch.uint8).permute(1, 2, 0).contiguous()
        return u8.cpu().numpy().tobytes()

    def _is_scene_cut(t0: Any, t1: Any) -> bool:
        s0 = F.interpolate(t0[:, :, :out_h, :out_w], size=(32, 32), mode="bilinear", align_corners=False)
        s1 = F.interpolate(t1[:, :, :out_h, :out_w], size=(32, 32), mode="bilinear", align_corners=False)
        return float((s0 - s1).abs().mean().item()) > 0.22

    decode_proc: subprocess.Popen[bytes] | None = None
    encode_proc: subprocess.Popen[bytes] | None = None
    rife_started = time.perf_counter()

    with RIFE_LOCK:
        try:
            decode_proc = subprocess.Popen(
                decode_cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            encode_proc = subprocess.Popen(
                encode_cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            job.aux_proc = decode_proc
            job.proc = encode_proc

            assert decode_proc.stdout is not None
            assert encode_proc.stdin is not None

            first_raw = _read_exact(decode_proc.stdout, frame_bytes)
            if first_raw is None:
                dec_err = (decode_proc.stderr.read().decode("utf-8", "replace") if decode_proc.stderr else "")
                return 1, f"RIFE decode produced no frames: {dec_err}"

            prev_raw = first_raw
            prev_t = _bytes_to_gpu_tensor(prev_raw)
            in_idx = 0
            out_idx = 0
            est_total_out = max(1.0, duration * target_fps) if duration > 0 else 0.0

            with torch.inference_mode(), torch.amp.autocast("cuda", dtype=torch.float16):
                while True:
                    if job.cancelled:
                        break
                    curr_raw = _read_exact(decode_proc.stdout, frame_bytes)
                    if curr_raw is None:
                        break
                    curr_t = _bytes_to_gpu_tensor(curr_raw)

                    scene_cut: bool | None = None
                    upper_time = (in_idx + 1) / src_fps
                    while (out_idx / target_fps) < upper_time - 1e-6:
                        if job.cancelled:
                            break
                        alpha = (out_idx / target_fps) * src_fps - in_idx
                        if alpha <= 0.02:
                            encode_proc.stdin.write(prev_raw)
                        elif alpha >= 0.98:
                            encode_proc.stdin.write(curr_raw)
                        else:
                            if scene_cut is None:
                                scene_cut = _is_scene_cut(prev_t, curr_t)
                            if scene_cut:
                                encode_proc.stdin.write(prev_raw if alpha < 0.5 else curr_raw)
                            else:
                                if supports_timestep:
                                    mid = model.inference(prev_t, curr_t, timestep=float(alpha), scale=rife_scale)
                                else:
                                    mid = model.inference(prev_t, curr_t, scale=rife_scale)
                                encode_proc.stdin.write(_tensor_to_rgb_bytes(mid))
                        out_idx += 1

                        if out_idx % 15 == 0:
                            elapsed = max(0.05, time.perf_counter() - rife_started)
                            video_sec = out_idx / target_fps
                            spd = f"{video_sec / elapsed:.2f}x"
                            job.speed = spd
                            if est_total_out > 0:
                                job.progress = max(job.progress, min(0.98, out_idx / est_total_out))
                            job.message = f"Encoding on {job.engine_label} ({codec_label}) · {spd}"

                    prev_raw = curr_raw
                    prev_t = curr_t
                    in_idx += 1

                # Flush final source frame so output duration matches source
                if not job.cancelled:
                    encode_proc.stdin.write(prev_raw)
                    out_idx += 1

            try:
                encode_proc.stdin.close()
            except Exception:
                pass

            dec_err_bytes = decode_proc.stderr.read() if decode_proc.stderr else b""
            enc_err_bytes = encode_proc.stderr.read() if encode_proc.stderr else b""
            dec_rc = decode_proc.wait()
            enc_rc = encode_proc.wait()

            if job.cancelled:
                return 1, "Cancelled"
            if enc_rc != 0:
                return enc_rc, enc_err_bytes.decode("utf-8", "replace")
            if dec_rc != 0 and out_idx <= 1:
                return dec_rc, dec_err_bytes.decode("utf-8", "replace")
            return 0, ""
        except Exception as exc:
            return 1, f"RIFE GPU pipeline error: {exc}"
        finally:
            for p in (decode_proc, encode_proc):
                if p and p.poll() is None:
                    try:
                        p.terminate()
                        p.wait(timeout=3)
                    except Exception:
                        try:
                            p.kill()
                        except Exception:
                            pass
            job.aux_proc = None
            job.proc = None
            try:
                torch.cuda.empty_cache()
            except Exception:
                pass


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
        nvenc_tier = str(CAPABILITIES.get("nvencTier") or ("standard" if use_nvenc else "none"))
        fps_boost = str(job.options.get("fpsBoost") or "off")
        use_rife = fps_boost == "optical-flow-60" and bool(CAPABILITIES.get("rife"))

        code = 1
        stderr_text = ""

        # Primary Path A: True GPU AI 60 FPS (PyTorch CUDA RIFE + HQ NVENC / libx264)
        if use_rife:
            code, stderr_text = _run_rife_gpu_pipeline(
                job,
                use_nvenc=use_nvenc,
                nvenc_tier=nvenc_tier,
                allow_zscale=True,
            )
            if job.cancelled:
                job.status = "cancelled"
                _cleanup_dir(job.work_dir)
                return
            if code != 0:
                job.progress = 0.0
                job.message = "RIFE GPU unavailable for this stream · falling back to FFmpeg Optical Flow…"

        # Primary Path B (or RIFE fallback): Direct FFmpeg + HQ NVENC / standard NVENC / libx264
        if code != 0:
            cmd, codec_label = _build_ffmpeg_command(
                job.in_path,
                job.out_path,
                job.options,
                use_nvenc=use_nvenc,
                nvenc_tier=nvenc_tier,
            )
            code, stderr_text = _run_ffmpeg_with_progress(job, cmd, codec_label)

        if job.cancelled:
            job.status = "cancelled"
            _cleanup_dir(job.work_dir)
            return

        # Fallback 1: HQ NVENC flags rejected -> retry standard NVENC
        if code != 0 and use_nvenc and nvenc_tier != "standard":
            job.progress = 0.0
            job.message = "Retrying on standard NVIDIA NVENC…"
            cmd, codec_label = _build_ffmpeg_command(
                job.in_path,
                job.out_path,
                job.options,
                use_nvenc=True,
                nvenc_tier="standard",
            )
            code, stderr_text = _run_ffmpeg_with_progress(job, cmd, codec_label)

        # Fallback 2: NVENC failed -> retry on native multithreaded libx264
        if code != 0 and use_nvenc and not job.cancelled:
            job.progress = 0.0
            job.message = "NVENC unavailable for this stream · retrying on Cloud libx264…"
            cmd, codec_label = _build_ffmpeg_command(
                job.in_path,
                job.out_path,
                job.options,
                use_nvenc=False,
                nvenc_tier="none",
            )
            code, stderr_text = _run_ffmpeg_with_progress(job, cmd, codec_label)

        # Fallback 3: zscale filter missing -> retry without zscale
        if code != 0 and job.options.get("tonemapHdr") and not job.cancelled:
            job.progress = 0.0
            job.message = "Retrying SDR encode without zscale…"
            cmd, codec_label = _build_ffmpeg_command(
                job.in_path,
                job.out_path,
                job.options,
                use_nvenc=False,
                nvenc_tier="none",
                allow_zscale=False,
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
    for proc in (job.aux_proc, job.proc):
        if proc and proc.poll() is None:
            try:
                proc.terminate()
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
