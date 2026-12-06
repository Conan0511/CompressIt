# QualityMax

**Free TikTok 1080p60 HD video enhancer, 60 FPS booster, and optimizer** powered by **GPU WebCodecs** ([Mediabunny](https://github.com/Vanilagy/mediabunny)), **FFmpeg.wasm**, optional **Free Cloud GPU (Google Colab T4 / Modal.com)**, automatic **HDR → BT.709 tonemapping**, and lossless **Silent-Tail MP4 container patching**.

Runs 100% locally in your browser by default — or connect a free Google Colab NVIDIA T4 GPU for fast NVENC + HD Clarity Enhance renders.

---

## Features

### 1. TikTok Smart Optimize *(Hardware WebCodecs + FFmpeg.wasm Fallback)*
- Automatically probes input resolution, frame rate, bitrate, codecs, audio channels, and HDR/color-space metadata locally.
- Auto-downscales inputs above `1080 × 1920` (preserving aspect ratio and even dimensions) when the 1080p cap is enabled.
- Uses **GPU WebCodecs (`Mediabunny`)** single-pass VBR (`82%` of source bitrate, floored at `250 kbps`, capped by pixel-area ladder — `≤ 3.8 Mbps` for `1080×1920`, `2s` keyframe interval, `faststart`) with automatic fallback to **FFmpeg.wasm** (`libx264 superfast -crf 24 yuv420p`, `192k 48kHz` AAC).
- **Smart Skip & Size Guard**: Skips redundant re-encoding when an MP4 is already optimal, and discards the encode if the output ever grows larger than a compatible MP4 source.

### 2. Convert Any Video to 60 FPS
- **Smooth 60 FPS (Frame Blend)**: Uses FFmpeg.wasm `minterpolate=fps=60:mi_mode=blend` to convert 24/25/30fps or VFR clips into smooth `60.00 fps` with zero cut-warping artifacts.
- **True Optical Flow 60 FPS**: Motion-compensated bidirectional OBMC interpolation (`minterpolate=fps=60:mi_mode=mci:mc_mode=obmc:me_mode=bidir:vsbmc=1:scd=fdiff`) with scene-cut detection for ultra-smooth short edits.
- **Instant 60 FPS (Frame Doubler)**: GPU-accelerated WebCodecs `60.00 fps` conversion with crisp frames and zero motion blur.
- Automatically detects if a source is already `≥ 58 fps` so it won't waste time re-interpolating native 60fps footage.

### 3. TikTok Anti-Lag SDR *(7 Mbps VBV + HDR → BT.709 Hable Tonemap)*
- Automatically flags **HDR (PQ/HLG) / BT.2020** clips.
- Runs **FFmpeg.wasm** with a strict **7 Mbps VBV ceiling** (`-b:v 7M -maxrate 7M -bufsize 7M`), Hable HDR → BT.709 SDR tonemapping, and 8-bit `yuv420p` output to prevent playback stutter and washed-out colors on TikTok.

### 3. Lossless MP4 Container / Upload Method Patching
- **Silent-Tail Patch** *(recommended)*: Keeps compressed video packets untouched, appends a tiny silent AAC tail and duplicates the AAC-LC stereo track (auto-normalizes audio only if needed without touching video).
- **OQM Reference Patch**: Losslessly rewrites `moov` (`faststart`, zeroed timestamps, unknown movie duration, video `elst +1`, decoy audio track, clean metadata, trailing pad) with byte-level verification checks.
- **FPS Patch (`-itsscale 2`)**: Lossless FFmpeg stream copy with 2× container timestamp scaling.
- **720p60 MPEG-TS Remux**: Copies video with AAC audio into MPEG-TS wrapped with a `.mp4` extension.
- **Clean MP4 (`+faststart`)**: Standard web-ready MP4 with no container tricks (ideal for Discord/WhatsApp via **Compact Share** target-MB mode).

### 4. Free Cloud GPU Mode *(Google Colab T4 or Modal.com \$30/mo Free Tier)*
- **Google Colab Free T4 GPU (Zero Credit Card)**: [![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/Conan0511/CompressIt/blob/main/colab/CompressIt_GPU_Worker.ipynb) — opens `colab/CompressIt_GPU_Worker.ipynb`, launches `worker/server.py` with NVIDIA NVENC + native FFmpeg, and prints a free `https://...trycloudflare.com` URL to paste into **CompressIt → Cloud GPU**.
- **Modal.com Free Starter Plan (\$30/mo Free Credits, Always-On 24/7)**: Deploy the exact same worker with `modal deploy worker/modal_app.py` and paste the permanent HTTPS URL (or set `VITE_CLOUD_WORKER_URL`).
- Temporary files are automatically deleted immediately after download, and lossless MP4 container patching (`Silent-Tail` / `OQM Reference`) still executes instantaneously in your browser.

---

## Quick Start

```bash
npm install
npm run dev
```

`postinstall` automatically copies `@ffmpeg/core` ESM assets (`ffmpeg-core.js`, `ffmpeg-core.wasm`) into `public/ffmpeg/` so FFmpeg.wasm runs reliably offline/locally without CDN failures.

### Build & Test

```bash
npm test
npm run build
npm run preview
```

---

## Tech Stack & Attribution

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons
- **Media Engines**: [`mediabunny`](https://github.com/Vanilagy/mediabunny) (WebCodecs), [`@ffmpeg/ffmpeg`](https://github.com/ffmpegwasm/ffmpeg.wasm) (FFmpeg.wasm)
- **MP4 Container Patchers**: Adapted under the MIT License from [Open Quality Method (`naveen-gunawardana/open-quality-method`)](https://github.com/naveen-gunawardana/open-quality-method) and [tiktok-lossless-upload (`buwryme/tiktok-lossless-upload`)](https://github.com/buwryme/tiktok-lossless-upload). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
