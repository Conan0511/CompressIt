import type {
  CloudWorkerHealth,
  CompressSettings,
  ContainerPatchMode,
  ExecutionTarget,
  FpsBoostMode,
  HardwareCapabilities,
  OptimizationPresetId,
  PipelinePlan,
  PlanStep,
  ResolutionCap,
  VideoMetadata,
} from './types';

export interface PresetDefinition {
  id: OptimizationPresetId;
  name: string;
  badge: string;
  tagline: string;
  description: string;
  defaults: Omit<CompressSettings, 'preset'>;
}

export const PRESET_DEFINITIONS: PresetDefinition[] = [
  {
    id: 'tiktok-ultra-max',
    name: 'TikTok Ultra Max (Best of the Best)',
    badge: '1-CLICK · NO COMPROMISE',
    tagline: 'Zero Lag Cap · Lossless 60+ FPS Copy · Auto Smooth 60 FPS · CRF 16 / 16 Mbps',
    description:
      'Maximum possible visual clarity and 60 FPS smoothness for TikTok without worrying about file size or lag caps. Clean 1080p 60+ FPS SDR MP4s are patched 100% losslessly; 24/30fps clips auto-boost to smooth 60 FPS; 4K/HDR clips get ultra-high-bitrate CRF 16 / 16 Mbps processing + Silent-Tail.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: true,
      keepSmallerOriginal: false,
      resolutionCap: '1080',
      fpsCap: 'source',
      fpsBoost: 'blend-60',
      codec: 'avc',
      manualBitrateMbps: 16,
      targetSizeMb: 60,
      bitrateMode: 'ultra-crf',
      audioBitrateKbps: 256,
      enhanceQuality: true,
      forceHdrTonemap: false,
      preferFfmpeg: false,
      patchMode: 'silent-tail',
    },
  },
  {
    id: 'tiktok-super-hd',
    name: 'TikTok Super HD (1080p60)',
    badge: 'RECOMMENDED · SHARPEST',
    tagline: '1080p · 60 FPS Preserved · Lossless ≤ 8.5 Mbps (Auto 4K→1080p) · Silent-Tail',
    description:
      'Built for crisp, high-motion 1080p60 TikTok uploads. Keeps already-clean 1080p60 MP4s (≤ 8.5 Mbps) completely untouched with zero generational loss, cleanly downscales 4K/oversized exports to 1080p60 at 8.5 Mbps with 256k AAC, and applies the lossless Silent-Tail patch.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: true,
      keepSmallerOriginal: true,
      resolutionCap: '1080',
      fpsCap: 'source',
      fpsBoost: 'off',
      codec: 'avc',
      manualBitrateMbps: 8.5,
      targetSizeMb: 28,
      bitrateMode: 'manual',
      audioBitrateKbps: 256,
      enhanceQuality: false,
      forceHdrTonemap: false,
      preferFfmpeg: false,
      patchMode: 'silent-tail',
    },
  },
  {
    id: 'tiktok-smart',
    name: 'TikTok Smart Optimize',
    badge: 'SMALLER SIZE',
    tagline: 'Hardware WebCodecs · ≤ 3.8 Mbps at 1080p · Lossless Silent-Tail Patch',
    description:
      'Matches CompressBase "Optimize for TikTok": auto-caps >1080p, targets 82% of source bitrate with pixel-area caps (≤ 3.8 Mbps at 1080p) via GPU WebCodecs (FFmpeg.wasm fallback), skips redundant encodes, and applies lossless container patching.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: true,
      keepSmallerOriginal: true,
      resolutionCap: '1080',
      fpsCap: 'source',
      fpsBoost: 'off',
      codec: 'auto',
      manualBitrateMbps: 3.8,
      targetSizeMb: 18,
      bitrateMode: 'smart',
      audioBitrateKbps: 192,
      enhanceQuality: false,
      forceHdrTonemap: false,
      preferFfmpeg: false,
      patchMode: 'silent-tail',
    },
  },
  {
    id: 'tiktok-antilag',
    name: 'TikTok Anti-Lag SDR',
    badge: 'HDR SAFE · 7 MBPS',
    tagline: '7 Mbps VBV H.264 · Automatic HDR → BT.709 Tonemap · 8-bit yuv420p',
    description:
      'Eliminates playback stutter and washed-out HDR colors on TikTok. Runs FFmpeg.wasm with a strict 7 Mbps VBV ceiling, Hable HDR-to-BT.709 tonemapping, 8-bit yuv420p output, and container patching.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: false,
      keepSmallerOriginal: false,
      resolutionCap: '1080',
      fpsCap: 'source',
      fpsBoost: 'off',
      codec: 'avc',
      manualBitrateMbps: 7,
      targetSizeMb: 20,
      bitrateMode: 'vbv-7m',
      audioBitrateKbps: 128,
      enhanceQuality: false,
      forceHdrTonemap: true,
      preferFfmpeg: true,
      patchMode: 'silent-tail',
    },
  },
  {
    id: 'tiktok-4k',
    name: 'TikTok 4K / High Bitrate',
    badge: 'MAX DETAIL',
    tagline: 'Up to 2160p · Up to 14 Mbps VBR · Preserves 60–120 FPS',
    description:
      'Preserves ultra-high detail and high frame-rate edits up to 4K via hardware WebCodecs with higher bitrate headroom and lossless container patching.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: true,
      keepSmallerOriginal: true,
      resolutionCap: '2160',
      fpsCap: 'source',
      fpsBoost: 'off',
      codec: 'auto',
      manualBitrateMbps: 12,
      targetSizeMb: 45,
      bitrateMode: 'manual',
      audioBitrateKbps: 256,
      enhanceQuality: false,
      forceHdrTonemap: false,
      preferFfmpeg: false,
      patchMode: 'silent-tail',
    },
  },
  {
    id: 'general-compact',
    name: 'Compact Share',
    badge: 'SMALL SIZE',
    tagline: 'Target File Size (MB) · Clean +faststart MP4 · Discord / Web Ready',
    description:
      'Shrinks large videos to a target megabyte budget for Discord, WhatsApp, or web sharing without TikTok container tricks.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: true,
      keepSmallerOriginal: true,
      resolutionCap: '1080',
      fpsCap: '60',
      fpsBoost: 'off',
      codec: 'avc',
      manualBitrateMbps: 2.5,
      targetSizeMb: 10,
      bitrateMode: 'target-size',
      audioBitrateKbps: 128,
      enhanceQuality: false,
      forceHdrTonemap: false,
      preferFfmpeg: false,
      patchMode: 'none',
    },
  },
  {
    id: 'custom',
    name: 'Custom Pipeline',
    badge: 'FULL CONTROL',
    tagline: 'Dial in every resolution, codec, bitrate, engine, and patch toggle',
    description:
      'Configure every encoding parameter and container patch manually, or disable re-encoding entirely for instant lossless container patching.',
    defaults: {
      reencode: true,
      skipIfAlreadyOptimal: false,
      keepSmallerOriginal: true,
      resolutionCap: '1080',
      fpsCap: 'source',
      fpsBoost: 'off',
      codec: 'avc',
      manualBitrateMbps: 5,
      targetSizeMb: 15,
      bitrateMode: 'manual',
      audioBitrateKbps: 192,
      enhanceQuality: false,
      forceHdrTonemap: false,
      preferFfmpeg: false,
      patchMode: 'silent-tail',
    },
  },
];

export const FPS_BOOST_INFO: Record<
  FpsBoostMode,
  { label: string; badge: string; speed: string; summary: string }
> = {
  off: {
    label: 'Keep Source FPS',
    badge: 'ORIGINAL',
    speed: 'Instant',
    summary: 'Preserves your original frame rate without synthesizing or duplicating frames.',
  },
  'blend-60': {
    label: 'Smooth 60 FPS (Frame Blend)',
    badge: 'RECOMMENDED',
    speed: 'Blazing · GPU WebGL',
    summary:
      'GPU-accelerated frame blending turns 24/30fps clips into smooth 60.00 fps with zero warping on fast cuts.',
  },
  'optical-flow-60': {
    label: 'True Optical Flow 60 FPS',
    badge: 'ULTRA SMOOTH',
    speed: 'Slow · CPU Heavy',
    summary:
      'Synthesizes motion-compensated intermediate frames (OBMC bidirectional optical flow + scene-cut detection). Best for short edits (≤ 20s).',
  },
  'dup-60': {
    label: 'Instant 60 FPS (Frame Doubler)',
    badge: 'FASTEST · GPU',
    speed: 'Blazing · WebCodecs',
    summary:
      'Converts any 24/30fps video into a native 60.00 fps stream on your GPU with crisp frames and zero motion blur.',
  },
};

export const PATCH_MODE_INFO: Record<
  ContainerPatchMode,
  { label: string; badge: string; summary: string }
> = {
  'silent-tail': {
    label: 'Silent-Tail Patch',
    badge: 'RECOMMENDED',
    summary:
      'Losslessly preserves video packets, duplicates the AAC-LC stereo track with a tiny silent tail, and writes clean MP4 boxes (MIT OQM/tiktok-lossless-upload).',
  },
  'oqm-reference': {
    label: 'OQM Reference Patch',
    badge: 'LOSSLESS',
    summary:
      'Losslessly rewrites moov with faststart, zeroed timestamps, unknown movie duration, video elst +1, decoy audio track, clean metadata, and trailing pad.',
  },
  'fps-itsscale': {
    label: 'FPS Patch (-itsscale 2)',
    badge: 'HIGH FPS',
    summary:
      'Stream-copies video and audio via FFmpeg.wasm with -itsscale 2 container timestamp scaling (no video re-encode).',
  },
  'mpegts-720p60': {
    label: '720p60 MPEG-TS Remux',
    badge: 'LEGACY',
    summary:
      'Copies the video stream and encodes AAC audio into an MPEG-TS container saved with a .mp4 extension.',
  },
  none: {
    label: 'None (Clean MP4)',
    badge: 'STANDARD',
    summary: 'Outputs a standard +faststart MP4 without any container patch tricks.',
  },
};

export function createSettingsForPreset(preset: OptimizationPresetId): CompressSettings {
  const found = PRESET_DEFINITIONS.find((p) => p.id === preset) ?? PRESET_DEFINITIONS[0];
  return {
    preset: found.id,
    ...found.defaults,
  };
}

/**
 * Pixel-area bitrate cap matching the smart TikTok optimization ladder:
 * - <= 500k px: 1.25 Mbps
 * - <= 1.3M px (720p): 2.3 Mbps
 * - <= 2.3M px (1080x1920): 3.8 Mbps
 * - <= 4.2M px (1440p): 6.0 Mbps
 * - > 4.2M px (4K): 9.0 Mbps
 */
export function computePixelAreaBitrateCap(width: number, height: number): number {
  const area = width * height;
  if (area <= 500_000) return 1_250_000;
  if (area <= 1_300_000) return 2_300_000;
  if (area <= 2_300_000) return 3_800_000;
  if (area <= 4_200_000) return 6_000_000;
  return 9_000_000;
}

export function roundEven(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2);
}

/**
 * Limits the shorter edge to maxShortEdge (and longer edge proportionally) without upscaling.
 */
export function computeTargetDimensions(
  width: number,
  height: number,
  cap: ResolutionCap,
  allowUpscaleTo1080 = false,
): { width: number; height: number; downscaled: boolean; upscaled: boolean } {
  if (width <= 0 || height <= 0) {
    return { width: 1080, height: 1920, downscaled: false, upscaled: false };
  }
  if (cap === 'source') {
    return { width: roundEven(width), height: roundEven(height), downscaled: false, upscaled: false };
  }

  const maxShort = Number(cap);
  const maxLong = Math.round((maxShort * 16) / 9);
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);

  if (allowUpscaleTo1080 && shortSide < 1080 && maxShort >= 1080) {
    const upScale = 1080 / shortSide;
    return {
      width: roundEven(width * upScale),
      height: roundEven(height * upScale),
      downscaled: false,
      upscaled: true,
    };
  }

  if (shortSide <= maxShort && longSide <= maxLong) {
    return { width: roundEven(width), height: roundEven(height), downscaled: false, upscaled: false };
  }

  const scale = Math.min(maxShort / shortSide, maxLong / longSide);
  return {
    width: roundEven(width * scale),
    height: roundEven(height * scale),
    downscaled: true,
    upscaled: false,
  };
}

export function resolveSourceBitrateBps(meta: VideoMetadata): number {
  const containerBitrate =
    meta.containerBitrate && meta.containerBitrate > 0
      ? meta.containerBitrate
      : meta.duration > 0
        ? Math.round((meta.size * 8) / meta.duration)
        : 0;
  const videoBitrate = meta.videoBitrate ?? 0;
  if (videoBitrate > 0 && (containerBitrate === 0 || videoBitrate <= containerBitrate * 1.2)) {
    return videoBitrate;
  }
  return containerBitrate;
}

export function computeTargetVideoBitrateBps(
  meta: VideoMetadata,
  settings: CompressSettings,
  targetWidth: number,
  targetHeight: number,
): number {
  const MIN_BITRATE = 250_000;

  if (settings.bitrateMode === 'ultra-crf') {
    // No lag cap: target 16 Mbps for 1080p (or preserve high source bitrate up to 24 Mbps)
    const srcBitrate = resolveSourceBitrateBps(meta);
    return Math.max(16_000_000, Math.min(24_000_000, srcBitrate || 16_000_000));
  }

  if (settings.bitrateMode === 'vbv-7m') {
    return 7_000_000;
  }

  if (settings.bitrateMode === 'manual') {
    return Math.max(MIN_BITRATE, Math.round(settings.manualBitrateMbps * 1_000_000));
  }

  if (settings.bitrateMode === 'target-size') {
    const duration = Math.max(meta.duration, 1);
    const totalBudgetBps = (settings.targetSizeMb * 1024 * 1024 * 8 * 0.94) / duration;
    const audioBps = meta.hasAudio ? settings.audioBitrateKbps * 1000 : 0;
    return Math.max(MIN_BITRATE, Math.round(totalBudgetBps - audioBps));
  }

  // 'smart' TikTok bitrate: 82% of source bitrate, floored at 250 kbps, capped by pixel-area ladder
  const cap = computePixelAreaBitrateCap(targetWidth, targetHeight);
  const srcBitrate = resolveSourceBitrateBps(meta);
  if (srcBitrate > 0) {
    return Math.min(cap, Math.max(MIN_BITRATE, Math.round(srcBitrate * 0.82)));
  }
  return cap;
}

export function isMp4File(name: string, mimeType: string): boolean {
  return /\.mp4$/i.test(name) || mimeType === 'video/mp4';
}

export function buildPipelinePlan(
  meta: VideoMetadata,
  settings: CompressSettings,
  caps: HardwareCapabilities,
  executionTarget: ExecutionTarget = 'local',
  cloudHealth: CloudWorkerHealth | null = null,
): PipelinePlan {
  const willEnhance = Boolean(settings.enhanceQuality);
  const dims = computeTargetDimensions(meta.width, meta.height, settings.resolutionCap, willEnhance);
  const alreadyHighFps = meta.fps !== null && meta.fps >= 58;
  const willBoostFps = settings.fpsBoost !== 'off' && !alreadyHighFps;
  const effectiveReencode = settings.reencode || willBoostFps || willEnhance;
  const useCloud = executionTarget === 'cloud' && Boolean(cloudHealth?.ok);

  const targetVideoBitrateBps = effectiveReencode
    ? computeTargetVideoBitrateBps(meta, settings, dims.width, dims.height)
    : null;

  const isMp4 = isMp4File(meta.name, meta.mimeType);
  const srcBitrate = resolveSourceBitrateBps(meta);
  const isUltraMax = settings.preset === 'tiktok-ultra-max';
  const willTonemapHdr =
    effectiveReencode &&
    (settings.forceHdrTonemap ||
      (meta.isHdr && (settings.preset === 'tiktok-antilag' || isUltraMax)));

  const warnings: string[] = [];

  if (settings.fpsBoost !== 'off' && alreadyHighFps && !isUltraMax) {
    warnings.push(
      `Source is already ${meta.fps} fps — 60 FPS upsampling will be skipped automatically.`,
    );
  }

  if (willBoostFps && settings.fpsBoost === 'optical-flow-60' && meta.duration > 20 && !useCloud) {
    warnings.push(
      `True Optical Flow runs on CPU inside FFmpeg.wasm and can take several minutes on a ${Math.round(meta.duration)}s clip. Switch to Cloud GPU (free Colab T4) or "Smooth 60 FPS (Frame Blend)" for faster renders.`,
    );
  }

  if (useCloud && cloudHealth && meta.size > cloudHealth.maxUploadMb * 1024 * 1024) {
    warnings.push(
      `Video size (${formatBytes(meta.size)}) exceeds the Cloud Worker upload limit (${cloudHealth.maxUploadMb} MB). Switch to Local mode or trim the file.`,
    );
  }

  if (meta.isHdr && !willTonemapHdr) {
    warnings.push(
      'HDR / wide-gamut color detected. Switch to TikTok Anti-Lag SDR or enable HDR → BT.709 Tonemap to prevent washed-out colors on TikTok.',
    );
  }

  if (!meta.hasAudio && settings.patchMode === 'silent-tail') {
    warnings.push(
      'Silent-Tail patch requires an audio track. Switch container patch to OQM Reference or Clean MP4 for video-only clips.',
    );
  }

  if (effectiveReencode && !caps.webCodecs && !settings.preferFfmpeg && !willBoostFps) {
    warnings.push(
      'Hardware WebCodecs is unavailable in this browser. QualityMax will automatically use FFmpeg.wasm software encoding.',
    );
  }

  // Smart skip check (fixes CompressBase blindly re-encoding already-small MP4s!)
  let willReencode = effectiveReencode;
  let skipReason: string | null = null;

  if (!effectiveReencode) {
    willReencode = false;
    skipReason = 'Re-encode disabled — preserving original video packets losslessly.';
  } else if (
    isUltraMax &&
    isMp4 &&
    !dims.downscaled &&
    !dims.upscaled &&
    !willEnhance &&
    !willTonemapHdr &&
    !willBoostFps &&
    /avc|h264|hev|hvc|h265/i.test(meta.videoCodec ?? '')
  ) {
    // Ultra Max (with HD Enhance OFF): keep already-crisp 1080p60+ SDR MP4 100% losslessly!
    willReencode = false;
    skipReason = `Already crisp ${meta.width}×${meta.height}${meta.fps ? ` @ ${meta.fps} fps` : ''} SDR MP4 (${formatMbps(srcBitrate)}) — copying video 100% losslessly with zero re-encoding or bitrate cap.`;
  } else if (
    settings.skipIfAlreadyOptimal &&
    isMp4 &&
    !dims.downscaled &&
    !dims.upscaled &&
    !willEnhance &&
    !willTonemapHdr &&
    !willBoostFps &&
    settings.fpsCap === 'source' &&
    targetVideoBitrateBps !== null &&
    srcBitrate > 0 &&
    srcBitrate <= targetVideoBitrateBps * 1.05
  ) {
    const codecOk =
      settings.codec === 'auto' ||
      (settings.codec === 'avc' && /avc|h264/i.test(meta.videoCodec ?? '')) ||
      (settings.codec === 'hevc' && /hev|hvc|h265/i.test(meta.videoCodec ?? ''));
    if (codecOk) {
      willReencode = false;
      skipReason = `Source MP4 (${formatMbps(srcBitrate)}) is already at or below the target ceiling (${formatMbps(targetVideoBitrateBps)}) and within resolution bounds — skipping redundant re-encode.`;
    }
  }

  // Decide engine & codec
  let primaryEngine: 'webcodecs' | 'ffmpeg' | 'cloud' | 'none' = 'none';
  let resolvedCodec: 'avc' | 'hevc' | 'copy' = 'copy';

  if (willReencode) {
    if (useCloud) {
      primaryEngine = 'cloud';
      resolvedCodec = 'avc';
    } else {
      const needsFfmpegForFpsBoost =
        willBoostFps && settings.fpsBoost === 'optical-flow-60';
      const needsFfmpeg =
        settings.preferFfmpeg ||
        willTonemapHdr ||
        needsFfmpegForFpsBoost ||
        settings.bitrateMode === 'vbv-7m' ||
        !caps.webCodecs;

      if (needsFfmpeg) {
        primaryEngine = 'ffmpeg';
        resolvedCodec = 'avc';
      } else {
        primaryEngine = 'webcodecs';
        if (settings.codec === 'hevc' && caps.hevcHardware) {
          resolvedCodec = 'hevc';
        } else if (settings.codec === 'auto' && caps.hevcHardware && settings.preset !== 'general-compact') {
          resolvedCodec = 'hevc';
        } else {
          resolvedCodec = 'avc';
        }
      }
    }
  }

  // Estimate output size
  let estimatedOutputBytes = meta.size;
  if (willReencode && targetVideoBitrateBps && meta.duration > 0) {
    const audioBps = meta.hasAudio ? settings.audioBitrateKbps * 1000 : 0;
    estimatedOutputBytes = Math.round(((targetVideoBitrateBps + audioBps) * meta.duration) / 8);
    if (
      settings.keepSmallerOriginal &&
      isMp4 &&
      !dims.downscaled &&
      !willTonemapHdr &&
      !willBoostFps
    ) {
      estimatedOutputBytes = Math.min(estimatedOutputBytes, meta.size);
    }
  }
  if (settings.patchMode === 'oqm-reference') {
    estimatedOutputBytes += 190_000;
  } else if (settings.patchMode === 'silent-tail') {
    estimatedOutputBytes += 24_000;
  }

  // Build transparent step-by-step plan
  const steps: PlanStep[] = [];

  if (dims.downscaled && willReencode) {
    steps.push({
      id: 'downscale',
      label: `Downscale ${meta.width}×${meta.height} → ${dims.width}×${dims.height}`,
      detail: `Caps shorter edge to ${settings.resolutionCap}px while preserving aspect ratio.`,
      engine: primaryEngine === 'none' ? 'webcodecs' : primaryEngine,
    });
  }

  if (willBoostFps) {
    const boostInfo = FPS_BOOST_INFO[settings.fpsBoost];
    const useCloudRife =
      primaryEngine === 'cloud' &&
      settings.fpsBoost === 'optical-flow-60' &&
      Boolean(cloudHealth?.rife);
    steps.push({
      id: 'fps-boost',
      label: useCloudRife
        ? `Convert ${meta.fps ? `${meta.fps} fps` : 'Source'} → 60 FPS (RIFE AI GPU)`
        : `Convert ${meta.fps ? `${meta.fps} fps` : 'Source'} → 60 FPS (${boostInfo.label})`,
      detail: useCloudRife
        ? 'PyTorch CUDA RIFE v4 neural frame interpolation with scene-cut protection on Cloud GPU.'
        : boostInfo.summary,
      engine:
        primaryEngine === 'cloud'
          ? 'cloud'
          : (settings.fpsBoost === 'dup-60' || settings.fpsBoost === 'blend-60') &&
              primaryEngine === 'webcodecs'
            ? 'webcodecs'
            : 'ffmpeg',
    });
  }

  if (willReencode) {
    if (primaryEngine === 'cloud') {
      const nvencLabel =
        cloudHealth?.nvencTier === 'hq' || cloudHealth?.nvencTier === 'hq-compat'
          ? 'NVIDIA NVENC HQ'
          : 'NVIDIA NVENC';
      const gpuLabel = cloudHealth?.nvenc
        ? `${cloudHealth.gpuName} · ${nvencLabel}`
        : cloudHealth?.gpuName || 'Cloud FFmpeg';
      const modeDesc =
        settings.bitrateMode === 'ultra-crf'
          ? 'Near-lossless CQ 17 / CRF 16 (no lag cap)'
          : settings.bitrateMode === 'vbv-7m'
            ? '7 Mbps VBV ceiling'
            : `~${formatMbps(targetVideoBitrateBps ?? 0)}`;
      steps.push({
        id: 'encode',
        label: `Cloud GPU Encode (${gpuLabel})`,
        detail: `${modeDesc}, 8-bit yuv420p, AAC ${settings.audioBitrateKbps} kbps. Temp files auto-delete right after download.`,
        engine: 'cloud',
      });
    } else if (primaryEngine === 'webcodecs') {
      steps.push({
        id: 'encode',
        label: `Hardware WebCodecs (${resolvedCodec.toUpperCase()} VBR)`,
        detail: `Single-pass GPU encode at ~${formatMbps(targetVideoBitrateBps ?? 0)}, 2s keyframe interval, MP4 faststart (FFmpeg.wasm fallback ready).`,
        engine: 'webcodecs',
      });
    } else {
      const modeDesc =
        settings.bitrateMode === 'ultra-crf'
          ? 'Near-lossless CRF 16 (unconstrained peak bitrate, no lag cap)'
          : settings.bitrateMode === 'vbv-7m'
            ? '7 Mbps VBV ceiling (-maxrate 7M -bufsize 7M)'
            : `libx264 ~${formatMbps(targetVideoBitrateBps ?? 0)}`;
      steps.push({
        id: 'encode',
        label:
          settings.bitrateMode === 'ultra-crf'
            ? willTonemapHdr
              ? 'FFmpeg.wasm Ultra Max CRF 16 + Hable HDR Tonemap'
              : 'FFmpeg.wasm Ultra Max CRF 16 H.264'
            : willTonemapHdr
              ? 'FFmpeg.wasm Anti-Lag SDR + Hable HDR Tonemap'
              : willBoostFps
                ? 'FFmpeg.wasm 60 FPS H.264 Encode'
                : 'FFmpeg.wasm H.264 Compatibility Encode',
        detail: `${modeDesc}, 8-bit yuv420p, AAC ${settings.audioBitrateKbps} kbps.`,
        engine: 'ffmpeg',
      });
    }
  } else {
    steps.push({
      id: 'skip-encode',
      label: 'Skip Video Re-Encode (Lossless Pass)',
      detail: skipReason ?? 'Original compressed video packets are preserved byte-for-byte.',
      engine: 'skip',
    });
  }

  if (settings.patchMode !== 'none') {
    const patchInfo = PATCH_MODE_INFO[settings.patchMode];
    steps.push({
      id: 'patch',
      label: patchInfo.label,
      detail: patchInfo.summary,
      engine:
        settings.patchMode === 'fps-itsscale' || settings.patchMode === 'mpegts-720p60'
          ? 'ffmpeg'
          : 'mp4-patch',
    });
  }

  return {
    willReencode,
    skipReason,
    primaryEngine,
    resolvedCodec,
    targetWidth: dims.width,
    targetHeight: dims.height,
    willDownscale: dims.downscaled,
    willUpscale: dims.upscaled,
    willEnhance,
    willBoostFps,
    willTonemapHdr,
    targetVideoBitrateBps,
    estimatedOutputBytes,
    warnings,
    steps,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatMbps(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '—';
  if (bps < 1_000_000) return `${Math.round(bps / 1000)} kbps`;
  return `${(bps / 1_000_000).toFixed(2)} Mbps`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
