import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cloud,
  Cpu,
  Crown,
  FileVideo,
  Gauge,
  Layers,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import {
  FPS_BOOST_INFO,
  PATCH_MODE_INFO,
  PRESET_DEFINITIONS,
  createSettingsForPreset,
  formatBytes,
  formatDuration,
  formatMbps,
  resolveSourceBitrateBps,
} from '../lib/planner';
import type {
  AudioBitrateChoice,
  CloudWorkerHealth,
  CompressSettings,
  ContainerPatchMode,
  ExecutionTarget,
  FpsBoostMode,
  FpsCap,
  PipelinePlan,
  ResolutionCap,
  VideoCodecChoice,
  VideoMetadata,
} from '../lib/types';

interface ConfigWorkspaceProps {
  meta: VideoMetadata;
  previewUrl: string;
  settings: CompressSettings;
  plan: PipelinePlan;
  error: string | null;
  executionTarget: ExecutionTarget;
  cloudHealth: CloudWorkerHealth | null;
  onChangeExecutionTarget: (target: ExecutionTarget) => void;
  onOpenCloudModal: () => void;
  onChangeSettings: (next: CompressSettings) => void;
  onChangeVideo: () => void;
  onStart: () => void;
}

const ENGINE_BADGE: Record<string, string> = {
  webcodecs: 'border-cyan-400/35 bg-cyan-400/10 text-cyan-200',
  ffmpeg: 'border-amber-400/35 bg-amber-400/10 text-amber-200',
  cloud: 'border-violet-400/40 bg-violet-400/15 text-violet-200',
  'mp4-patch': 'border-fuchsia-400/35 bg-fuchsia-400/10 text-fuchsia-200',
  skip: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200',
};

const ENGINE_LABEL: Record<string, string> = {
  webcodecs: 'WebCodecs GPU',
  ffmpeg: 'FFmpeg.wasm',
  cloud: 'Cloud GPU',
  'mp4-patch': 'Lossless MP4 Box',
  skip: 'Passthrough',
};

export function ConfigWorkspace({
  meta,
  previewUrl,
  settings,
  plan,
  error,
  executionTarget,
  cloudHealth,
  onChangeExecutionTarget,
  onOpenCloudModal,
  onChangeSettings,
  onChangeVideo,
  onStart,
}: ConfigWorkspaceProps) {
  const [studioMode, setStudioMode] = useState<'ultra' | 'custom'>(
    settings.preset === 'tiktok-ultra-max' ? 'ultra' : 'custom',
  );
  const [showAdvanced, setShowAdvanced] = useState(settings.preset === 'custom');
  const [showPreview, setShowPreview] = useState(false);

  const srcBitrate = resolveSourceBitrateBps(meta);
  const fpsBoostModes: FpsBoostMode[] = ['off', 'blend-60', 'optical-flow-60', 'dup-60'];
  const patchModes: ContainerPatchMode[] = [
    'silent-tail',
    'oqm-reference',
    'fps-itsscale',
    'mpegts-720p60',
    'none',
  ];
  const isBelow60Fps = meta.fps !== null && meta.fps < 58;

  const update = <K extends keyof CompressSettings>(key: K, value: CompressSettings[K]) => {
    onChangeSettings({
      ...settings,
      [key]: value,
    });
  };

  const switchToUltra = () => {
    setStudioMode('ultra');
    const ultra = createSettingsForPreset('tiktok-ultra-max');
    if (!meta.hasAudio) ultra.patchMode = 'oqm-reference';
    onChangeSettings(ultra);
  };

  const estDeltaPct =
    meta.size > 0 ? Math.round(((plan.estimatedOutputBytes - meta.size) / meta.size) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Source Video Inspector Bar */}
      <div className="glass-panel rounded-3xl border border-white/[0.08] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-cyan-300">
              <FileVideo className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display truncate text-base font-bold text-white">
                  {meta.name}
                </h2>
                {meta.isHdr && (
                  <span className="rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                    HDR ·{' '}
                    {meta.colorTransfer?.toUpperCase() ??
                      meta.colorPrimaries?.toUpperCase() ??
                      'WIDE'}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                <span className="rounded-md bg-white/[0.04] px-2 py-0.5 text-zinc-200">
                  {meta.width} × {meta.height}
                </span>
                <span className="rounded-md bg-white/[0.04] px-2 py-0.5 text-cyan-200">
                  {meta.fps ? `${meta.fps} fps` : 'FPS unknown'}
                </span>
                <span className="rounded-md bg-white/[0.04] px-2 py-0.5">
                  {formatDuration(meta.duration)}
                </span>
                <span className="rounded-md bg-white/[0.04] px-2 py-0.5">
                  {formatBytes(meta.size)}
                </span>
                {srcBitrate > 0 && (
                  <span className="rounded-md bg-white/[0.04] px-2 py-0.5">
                    {formatMbps(srcBitrate)}
                  </span>
                )}
                {meta.videoCodec && (
                  <span className="rounded-md bg-white/[0.04] px-2 py-0.5 uppercase">
                    {meta.videoCodec}
                  </span>
                )}
                <span className="rounded-md bg-white/[0.04] px-2 py-0.5">
                  {meta.hasAudio
                    ? `${(meta.audioCodec ?? 'audio').toUpperCase()}${meta.audioChannels ? ` ${meta.audioChannels}ch` : ''}`
                    : 'No audio'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
            >
              {showPreview ? 'Hide preview' : 'Preview source'}
            </button>
            <button
              type="button"
              onClick={onChangeVideo}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Change video
            </button>
          </div>
        </div>

        {showPreview && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
            <video
              src={previewUrl}
              controls
              playsInline
              className="mx-auto max-h-80 w-full object-contain"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Mode Switcher + Local / Cloud GPU Target */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={switchToUltra}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              studioMode === 'ultra'
                ? 'bg-gradient-to-r from-cyan-400/20 to-fuchsia-500/20 text-white shadow-sm ring-1 ring-cyan-400/45'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Crown className="h-3.5 w-3.5 text-cyan-300" />
            One-Click Ultra Max
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('custom')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              studioMode === 'custom'
                ? 'bg-white/10 text-white ring-1 ring-white/20'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-300" />
            Custom Studio (All Controls)
          </button>
        </div>

        {/* Local vs Free Cloud GPU Execution Target Switcher */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => onChangeExecutionTarget('local')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                executionTarget === 'local'
                  ? 'bg-white/10 text-white ring-1 ring-white/20'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Monitor className="h-3.5 w-3.5 text-emerald-300" />
              Local Device
            </button>
            <button
              type="button"
              onClick={() => onChangeExecutionTarget('cloud')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                executionTarget === 'cloud' && cloudHealth?.ok
                  ? 'bg-gradient-to-r from-violet-500/25 to-fuchsia-500/25 text-white ring-1 ring-fuchsia-400/50'
                  : 'text-zinc-400 hover:text-cyan-200'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 text-fuchsia-300" />
              {cloudHealth?.ok ? `Cloud · ${cloudHealth.gpuName}` : 'Cloud GPU (Free)'}
            </button>
          </div>
          {cloudHealth?.ok && (
            <button
              type="button"
              onClick={onOpenCloudModal}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-white"
            >
              Configure
            </button>
          )}
        </div>
      </div>

      {studioMode === 'ultra' ? (
        /* Clean, Uncluttered One-Click Ultra Max View */
        <div className="glass-panel relative mx-auto max-w-3xl overflow-hidden rounded-3xl border border-cyan-400/25 p-6 sm:p-8">
          {/* Luminous Specular Top Rim */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/80 to-fuchsia-400/80" />

          <div className="space-y-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-widest text-cyan-200 uppercase">
                <Crown className="h-3.5 w-3.5" />
                Best of the Best · No Lag Cap
              </div>
              <h3 className="font-display mt-3.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                TikTok Ultra Max Ready
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                {!plan.willReencode
                  ? `Your video is already crisp ${meta.width}×${meta.height}${meta.fps ? ` @ ${meta.fps} fps` : ''} SDR — Ultra Max will keep every video pixel 100% untouched (no bitrate limit) and apply lossless ${PATCH_MODE_INFO[settings.patchMode].label}.`
                  : plan.willBoostFps
                    ? `Ultra Max will upgrade your ${meta.fps ?? 'source'} fps clip to smooth 60.00 fps at near-lossless CRF 16 (no lag cap), 256 kbps AAC stereo, and apply ${PATCH_MODE_INFO[settings.patchMode].label}.`
                    : `Ultra Max will output crisp ${plan.targetWidth}×${plan.targetHeight}${meta.fps ? ` @ ${meta.fps} fps` : ''} at unconstrained ultra bitrate (CRF 16 / 16+ Mbps), 256 kbps AAC stereo, and apply ${PATCH_MODE_INFO[settings.patchMode].label}.`}
              </p>
            </div>

            {/* 4 Clear Output Spec Tiles */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-400">Resolution</div>
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {plan.targetWidth}×{plan.targetHeight}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500">
                  {plan.willDownscale ? '4K → 1080p Lanczos' : 'Native kept'}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-400">Frame Rate</div>
                <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                  {plan.willBoostFps
                    ? `${meta.fps ?? 'Src'} → 60`
                    : meta.fps
                      ? `${meta.fps} fps`
                      : '60 fps'}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500">
                  {plan.willBoostFps
                    ? settings.fpsBoost === 'optical-flow-60'
                      ? 'Optical Flow'
                      : 'Frame Blend'
                    : 'Preserved'}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-400">Quality Ceiling</div>
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {!plan.willReencode
                    ? '100% Lossless'
                    : plan.primaryEngine === 'ffmpeg'
                      ? 'CRF 16'
                      : formatMbps(plan.targetVideoBitrateBps ?? 16_000_000)}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500">
                  {plan.willTonemapHdr ? 'HDR → BT.709 SDR' : 'Zero lag throttle'}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-400">TikTok Patch</div>
                <div className="mt-1 font-display text-sm font-bold text-fuchsia-300">
                  {PATCH_MODE_INFO[settings.patchMode].label.replace(' Patch', '')}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500">Lossless MP4 box</div>
              </div>
            </div>

            {/* Inline 60 FPS Speed Choice ONLY when source < 58 fps */}
            {isBelow60Fps && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/25 bg-sky-400/[0.08] px-4 py-3">
                <div className="text-xs">
                  <span className="font-semibold text-sky-200">
                    {meta.fps} fps → 60 FPS engine:
                  </span>{' '}
                  <span className="text-zinc-300">
                    Optical Flow gives the smoothest motion; Frame Blend renders much faster.
                  </span>
                </div>
                <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => update('fpsBoost', 'blend-60')}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      settings.fpsBoost === 'blend-60'
                        ? 'bg-sky-400/25 text-sky-200'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Frame Blend (Fast)
                  </button>
                  <button
                    type="button"
                    onClick={() => update('fpsBoost', 'optical-flow-60')}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      settings.fpsBoost === 'optical-flow-60'
                        ? 'bg-sky-400/25 text-sky-200'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Optical Flow (Slower)
                  </button>
                </div>
              </div>
            )}

            {/* Compact Automatic Pipeline */}
            <div className="space-y-2.5">
              <div className="font-mono text-[10px] font-semibold tracking-widest text-zinc-500 uppercase">
                Automatic Pipeline
              </div>
              {plan.steps.map((step, i) => (
                <div
                  key={step.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.07] font-mono text-[10px] font-semibold text-zinc-300">
                      {i + 1}
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-zinc-100">{step.label}</div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                        {step.detail}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${ENGINE_BADGE[step.engine]}`}
                  >
                    {ENGINE_LABEL[step.engine]}
                  </span>
                </div>
              ))}
            </div>

            {plan.warnings.length > 0 && (
              <div className="space-y-2">
                {plan.warnings.map((w, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-xs text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onStart}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 px-6 py-4 text-sm font-bold text-zinc-950 shadow-[0_12px_36px_-10px_rgba(34,211,238,0.65)] transition hover:brightness-110 active:scale-[0.99]"
            >
              <Crown className="h-4 w-4" />
              Export Best Quality for TikTok
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Full Two-Column Custom Studio Grid */
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Presets, 60 FPS Booster, Patcher, Advanced Settings */}
          <div className="space-y-6 lg:col-span-7">
            {/* 1. Optimization Presets */}
            <section className="glass-panel rounded-3xl border border-white/[0.08] p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-cyan-300" />
                  <h3 className="font-display text-sm font-semibold text-white">
                    1. Optimization Mode
                  </h3>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={settings.reencode}
                    onChange={(e) => update('reencode', e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-zinc-600 accent-cyan-400"
                  />
                  Enable video compression
                </label>
              </div>

              <div className="grid gap-2.5">
                {PRESET_DEFINITIONS.map((preset) => {
                  const selected = settings.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const next = createSettingsForPreset(preset.id);
                        if (preset.id !== 'tiktok-ultra-max') {
                          next.fpsBoost = settings.fpsBoost;
                        }
                        onChangeSettings(next);
                        if (preset.id === 'custom') setShowAdvanced(true);
                      }}
                      className={`rounded-2xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-cyan-400/70 bg-cyan-400/[0.09] shadow-[0_0_28px_-14px_rgba(34,211,238,0.6)]'
                          : 'border-white/[0.07] bg-black/30 hover:border-white/15 hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-white">
                          {preset.name}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
                            selected
                              ? 'bg-cyan-400/20 text-cyan-200'
                              : 'bg-white/[0.06] text-zinc-400'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-zinc-300">{preset.tagline}</p>
                      {selected && (
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                          {preset.description}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {settings.reencode && settings.bitrateMode === 'target-size' && (
                <div className="mt-4 rounded-2xl border border-white/[0.08] bg-black/40 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-300">Target File Size</span>
                    <span className="font-mono font-semibold text-cyan-300">
                      {settings.targetSizeMb} MB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={100}
                    step={1}
                    value={settings.targetSizeMb}
                    onChange={(e) => update('targetSizeMb', Number(e.target.value))}
                    className="mt-2.5 w-full accent-cyan-400"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-500">
                    <span>2 MB</span>
                    <span>8 MB (Discord)</span>
                    <span>25 MB</span>
                    <span>100 MB</span>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Convert Any Video to 60 FPS */}
            <section className="glass-panel rounded-3xl border border-white/[0.08] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-sky-300" />
                  <h3 className="font-display text-sm font-semibold text-white">
                    2. Convert Any Video to 60 FPS
                  </h3>
                </div>
                {meta.fps !== null && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                      isBelow60Fps
                        ? 'border-sky-400/35 bg-sky-400/10 text-sky-200'
                        : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                    }`}
                  >
                    {isBelow60Fps
                      ? `Source is ${meta.fps} fps · Ready to boost`
                      : `Already ${meta.fps} fps`}
                  </span>
                )}
              </div>
              <p className="mb-4 text-xs text-zinc-400">
                Turn 24 fps or 30 fps footage into native 60.00 fps locally before TikTok patching.
              </p>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {fpsBoostModes.map((mode) => {
                  const info = FPS_BOOST_INFO[mode];
                  const selected = settings.fpsBoost === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update('fpsBoost', mode)}
                      className={`rounded-2xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-sky-400/70 bg-sky-400/[0.09]'
                          : 'border-white/[0.07] bg-black/30 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{info.label}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold ${
                            selected
                              ? 'bg-sky-400/20 text-sky-200'
                              : 'bg-white/[0.06] text-zinc-400'
                          }`}
                        >
                          {info.badge}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-zinc-500">{info.speed}</div>
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                        {info.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. TikTok Container Patching */}
            <section className="glass-panel rounded-3xl border border-white/[0.08] p-5">
              <div className="mb-3 flex items-center gap-2">
                <Layers className="h-4 w-4 text-fuchsia-300" />
                <h3 className="font-display text-sm font-semibold text-white">
                  3. TikTok Container / Upload Method Patch
                </h3>
              </div>
              <p className="mb-4 text-xs text-zinc-400">
                Applied after optimization without re-encoding your video frames. Pick a container
                patch for TikTok Web uploads, or choose Clean MP4 for general use.
              </p>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {patchModes.map((mode) => {
                  const info = PATCH_MODE_INFO[mode];
                  const selected = settings.patchMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update('patchMode', mode)}
                      className={`rounded-2xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-fuchsia-400/70 bg-fuchsia-400/[0.09]'
                          : 'border-white/[0.07] bg-black/30 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{info.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold ${
                            selected
                              ? 'bg-fuchsia-400/20 text-fuchsia-200'
                              : 'bg-white/[0.06] text-zinc-400'
                          }`}
                        >
                          {info.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                        {info.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Transparent Advanced Controls */}
            <section className="glass-panel rounded-3xl border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between p-5 text-left"
              >
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-zinc-400" />
                  <span className="font-display text-sm font-semibold text-white">
                    4. Fine-Tune Encoding Parameters
                  </span>
                </div>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4 text-zinc-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-zinc-400" />
                )}
              </button>

              {showAdvanced && (
                <div className="space-y-4 border-t border-white/[0.07] p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                        Max Resolution (Short Edge)
                      </label>
                      <select
                        value={settings.resolutionCap}
                        onChange={(e) => update('resolutionCap', e.target.value as ResolutionCap)}
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="1080">1080p (TikTok sweet spot)</option>
                        <option value="2160">4K / 2160p</option>
                        <option value="720">720p (Compact)</option>
                        <option value="source">Keep Source Resolution</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                        Frame Rate Cap
                      </label>
                      <select
                        value={settings.fpsCap}
                        onChange={(e) => update('fpsCap', e.target.value as FpsCap)}
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="source">Preserve Source FPS (60/120+)</option>
                        <option value="60">Cap at 60 FPS</option>
                        <option value="30">Cap at 30 FPS</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                        Video Codec
                      </label>
                      <select
                        value={settings.codec}
                        onChange={(e) => update('codec', e.target.value as VideoCodecChoice)}
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="auto">Auto (HEVC if GPU supports, else H.264)</option>
                        <option value="avc">H.264 / AVC (Maximum Compatibility)</option>
                        <option value="hevc">H.265 / HEVC (Higher Efficiency)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                        AAC Stereo Audio Bitrate
                      </label>
                      <select
                        value={settings.audioBitrateKbps}
                        onChange={(e) =>
                          update('audioBitrateKbps', Number(e.target.value) as AudioBitrateChoice)
                        }
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value={128}>128 kbps (Compact / Anti-Lag)</option>
                        <option value={192}>192 kbps (High Quality)</option>
                        <option value={256}>256 kbps (Studio)</option>
                      </select>
                    </div>
                  </div>

                  {/* Bitrate Mode */}
                  <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-black/40 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-300">Bitrate Strategy</span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['ultra-crf', 'Ultra CRF 16'],
                            ['smart', 'Smart 82% Cap'],
                            ['vbv-7m', '7 Mbps VBV'],
                            ['manual', 'Manual Mbps'],
                            ['target-size', 'Target MB'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => update('bitrateMode', id)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                              settings.bitrateMode === id
                                ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-400/50'
                                : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {settings.bitrateMode === 'manual' && (
                      <div className="pt-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-zinc-400">Target Video Bitrate</span>
                          <span className="font-mono font-semibold text-cyan-300">
                            {settings.manualBitrateMbps.toFixed(1)} Mbps
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={24}
                          step={0.5}
                          value={settings.manualBitrateMbps}
                          onChange={(e) => update('manualBitrateMbps', Number(e.target.value))}
                          className="mt-2 w-full accent-cyan-400"
                        />
                      </div>
                    )}
                  </div>

                  {/* Smart Behavior Toggles */}
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-black/30 p-3 text-xs">
                      <input
                        type="checkbox"
                        checked={settings.skipIfAlreadyOptimal}
                        onChange={(e) => update('skipIfAlreadyOptimal', e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      <span>
                        <strong className="block text-zinc-200">Skip if already optimal</strong>
                        <span className="text-zinc-400">
                          Avoid re-encoding MP4s already below the target bitrate &amp; resolution.
                        </span>
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-black/30 p-3 text-xs">
                      <input
                        type="checkbox"
                        checked={settings.keepSmallerOriginal}
                        onChange={(e) => update('keepSmallerOriginal', e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      <span>
                        <strong className="block text-zinc-200">Size guard (never bloat)</strong>
                        <span className="text-zinc-400">
                          Discard the encode and keep the original MP4 if the output ends up larger.
                        </span>
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-black/30 p-3 text-xs">
                      <input
                        type="checkbox"
                        checked={settings.forceHdrTonemap}
                        onChange={(e) => update('forceHdrTonemap', e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      <span>
                        <strong className="block text-zinc-200">HDR → BT.709 Hable Tonemap</strong>
                        <span className="text-zinc-400">
                          Convert HDR/BT.2020 clips to 8-bit SDR yuv420p via FFmpeg.wasm.
                        </span>
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-white/[0.07] bg-black/30 p-3 text-xs">
                      <input
                        type="checkbox"
                        checked={settings.preferFfmpeg}
                        onChange={(e) => update('preferFfmpeg', e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      <span>
                        <strong className="block text-zinc-200">Force FFmpeg.wasm engine</strong>
                        <span className="text-zinc-400">
                          Use software libx264 directly instead of hardware WebCodecs.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right Sticky Column: Transparent Live Execution Plan */}
          <aside className="lg:col-span-5">
            <div className="glass-panel sticky top-20 space-y-4 rounded-3xl border border-white/[0.09] p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-cyan-300" />
                  <h3 className="font-display text-sm font-semibold text-white">
                    Live Pipeline Plan
                  </h3>
                </div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
                  {plan.willReencode
                    ? plan.primaryEngine === 'cloud'
                      ? 'Cloud GPU'
                      : plan.primaryEngine === 'webcodecs'
                        ? 'GPU WebCodecs'
                        : 'FFmpeg.wasm'
                    : 'Lossless Pass'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-white/[0.06] bg-black/35 p-3">
                  <div className="text-[11px] text-zinc-400">Target Resolution</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {plan.targetWidth}×{plan.targetHeight}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">
                    {plan.willDownscale ? 'Auto-downscaled' : 'Source kept'}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.06] bg-black/35 p-3">
                  <div className="text-[11px] text-zinc-400">Target Bitrate</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {plan.willReencode && plan.targetVideoBitrateBps
                      ? settings.bitrateMode === 'ultra-crf' && plan.primaryEngine === 'ffmpeg'
                        ? 'CRF 16 (No Cap)'
                        : formatMbps(plan.targetVideoBitrateBps)
                      : 'Original (copy)'}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                    Codec: {plan.resolvedCodec.toUpperCase()}
                  </div>
                </div>

                <div className="col-span-2 flex items-center justify-between rounded-2xl border border-white/[0.06] bg-black/35 p-3">
                  <div>
                    <div className="text-[11px] text-zinc-400">Estimated Output Size</div>
                    <div className="mt-0.5 font-mono text-base font-bold text-white">
                      ~{formatBytes(plan.estimatedOutputBytes)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-400">vs. Source</div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-semibold ${
                        estDeltaPct <= 0 ? 'text-emerald-300' : 'text-cyan-200'
                      }`}
                    >
                      {estDeltaPct <= 0 ? `${estDeltaPct}%` : `+${estDeltaPct}%`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[10px] font-semibold tracking-widest text-zinc-500 uppercase">
                  Execution Steps
                </div>
                {plan.steps.map((step, i) => (
                  <div
                    key={step.id}
                    className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        {i + 1}. {step.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-medium ${ENGINE_BADGE[step.engine]}`}
                      >
                        {ENGINE_LABEL[step.engine]}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{step.detail}</p>
                  </div>
                ))}
              </div>

              {plan.warnings.length > 0 && (
                <div className="space-y-2">
                  {plan.warnings.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={onStart}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-[0_12px_32px_-10px_rgba(34,211,238,0.6)] transition hover:brightness-110 active:scale-[0.99]"
              >
                <Cpu className="h-4 w-4" />
                Start Local Optimization
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="text-center text-[11px] text-zinc-500">
                Runs 100% inside your browser tab · Keep this tab open until complete.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
