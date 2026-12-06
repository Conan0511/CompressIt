import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cloud,
  Crown,
  FileVideo,
  Monitor,
  RefreshCw,
  SlidersHorizontal,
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
    <div className="mx-auto w-full max-w-4xl space-y-5">
      {/* Compact Source File Bar */}
      <div className="glass-panel rounded-2xl border border-white/[0.08] px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-cyan-300">
              <FileVideo className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display truncate text-sm font-semibold text-white">
                  {meta.name}
                </h2>
                {meta.isHdr && (
                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                    HDR
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                {meta.width}×{meta.height}
                {meta.fps ? ` · ${meta.fps} fps` : ''}
                {` · ${formatDuration(meta.duration)} · ${formatBytes(meta.size)}`}
                {srcBitrate > 0 ? ` · ${formatMbps(srcBitrate)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              {showPreview ? 'Hide' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={onChangeVideo}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
              Change
            </button>
          </div>
        </div>

        {showPreview && (
          <div className="mt-3.5 overflow-hidden rounded-xl border border-white/[0.08] bg-black">
            <video
              src={previewUrl}
              controls
              playsInline
              className="mx-auto max-h-72 w-full object-contain"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Clean Top Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
          <button
            type="button"
            onClick={switchToUltra}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              studioMode === 'ultra'
                ? 'bg-white/10 text-white ring-1 ring-white/15'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Crown className="h-3.5 w-3.5 text-cyan-300" />
            Ultra Max
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('custom')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              studioMode === 'custom'
                ? 'bg-white/10 text-white ring-1 ring-white/15'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-300" />
            Custom
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => onChangeExecutionTarget('local')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                executionTarget === 'local'
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Monitor className="h-3.5 w-3.5 text-emerald-300" />
              Local
            </button>
            <button
              type="button"
              onClick={() => onChangeExecutionTarget('cloud')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                executionTarget === 'cloud' && cloudHealth?.ok
                  ? 'bg-fuchsia-500/20 text-fuchsia-100 ring-1 ring-fuchsia-400/40'
                  : 'text-zinc-400 hover:text-cyan-200'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 text-fuchsia-300" />
              {cloudHealth?.ok ? cloudHealth.gpuName : 'Cloud GPU'}
            </button>
          </div>
          {cloudHealth?.ok && (
            <button
              type="button"
              onClick={onOpenCloudModal}
              className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-white"
            >
              Edit
            </button>
          )}
        </div>
      </div>

      {studioMode === 'ultra' ? (
        /* Clean, Minimal One-Click Ultra Max Card */
        <div className="glass-panel relative overflow-hidden rounded-3xl border border-white/10 p-6 sm:p-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/75 to-fuchsia-400/75" />

          <div className="space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                TikTok Ultra Max
              </h3>
              <span className="font-mono text-xs text-zinc-400">
                {!plan.willReencode
                  ? 'Lossless pass'
                  : plan.primaryEngine === 'cloud'
                    ? `Cloud · ${cloudHealth?.gpuName ?? 'GPU'}`
                    : plan.primaryEngine === 'webcodecs'
                      ? 'GPU WebCodecs'
                      : 'Local FFmpeg'}
              </span>
            </div>

            {/* 4 Essential Spec Tiles */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-500">Resolution</div>
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {plan.targetWidth}×{plan.targetHeight}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-500">Frame Rate</div>
                <div className="mt-1 font-mono text-sm font-bold text-cyan-300">
                  {plan.willBoostFps
                    ? `${meta.fps ?? 'Src'} → 60 fps`
                    : meta.fps
                      ? `${meta.fps} fps`
                      : '60 fps'}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-500">Quality</div>
                <div className="mt-1 font-mono text-sm font-bold text-white">
                  {!plan.willReencode
                    ? 'Lossless'
                    : plan.primaryEngine === 'ffmpeg' || plan.primaryEngine === 'cloud'
                      ? 'CRF 16'
                      : formatMbps(plan.targetVideoBitrateBps ?? 16_000_000)}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5">
                <div className="text-[11px] text-zinc-500">Patch</div>
                <div className="mt-1 font-display text-sm font-bold text-fuchsia-300">
                  {PATCH_MODE_INFO[settings.patchMode].label.replace(' Patch', '')}
                </div>
              </div>
            </div>

            {/* Clean HD Clarity Enhance Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-white">HD Clarity Enhance</div>
                <div className="text-[11px] text-zinc-400">
                  {settings.enhanceQuality
                    ? plan.willUpscale
                      ? 'Upscale to 1080p · Sharpen · Denoise · Vibrance'
                      : 'Sharpen edges · Denoise grain · Vibrance pop'
                    : 'Off · Keeps original pixels untouched'}
                </div>
              </div>
              <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => update('enhanceQuality', true)}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    settings.enhanceQuality
                      ? 'bg-cyan-400/20 text-cyan-200'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  On
                </button>
                <button
                  type="button"
                  onClick={() => update('enhanceQuality', false)}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    !settings.enhanceQuality
                      ? 'bg-white/10 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Off (Lossless)
                </button>
              </div>
            </div>

            {/* Compact 60 FPS Toggle ONLY when source < 58 fps */}
            {isBelow60Fps && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3">
                <span className="text-xs font-medium text-zinc-300">
                  60 FPS interpolation
                </span>
                <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => update('fpsBoost', 'blend-60')}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      settings.fpsBoost === 'blend-60'
                        ? 'bg-cyan-400/20 text-cyan-200'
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
                        ? 'bg-cyan-400/20 text-cyan-200'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Optical Flow
                  </button>
                </div>
              </div>
            )}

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
              className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 px-6 py-4 text-sm font-bold text-zinc-950 shadow-[0_12px_36px_-10px_rgba(34,211,238,0.55)] transition hover:brightness-110 active:scale-[0.99]"
            >
              Optimize for TikTok
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Clean Custom Studio Grid */
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {/* Presets */}
            <section className="glass-panel rounded-3xl border border-white/[0.08] p-5">
              <div className="mb-3.5 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">Preset</h3>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                  <input
                    type="checkbox"
                    checked={settings.reencode}
                    onChange={(e) => update('reencode', e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-cyan-400"
                  />
                  Compress video
                </label>
              </div>

              <div className="grid gap-2">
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
                      className={`rounded-2xl border px-3.5 py-3 text-left transition-all ${
                        selected
                          ? 'border-cyan-400/70 bg-cyan-400/[0.09]'
                          : 'border-white/[0.07] bg-black/30 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-white">
                          {preset.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold ${
                            selected
                              ? 'bg-cyan-400/20 text-cyan-200'
                              : 'bg-white/[0.06] text-zinc-400'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{preset.tagline}</p>
                    </button>
                  );
                })}
              </div>

              {settings.reencode && settings.bitrateMode === 'target-size' && (
                <div className="mt-3.5 rounded-2xl border border-white/[0.08] bg-black/40 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">Target Size</span>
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
                    className="mt-2 w-full accent-cyan-400"
                  />
                </div>
              )}
            </section>

            {/* 60 FPS Boost */}
            <section className="glass-panel rounded-3xl border border-white/[0.08] p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-white">60 FPS Boost</h3>
                {meta.fps !== null && (
                  <span className="font-mono text-[11px] text-zinc-400">
                    Source: {meta.fps} fps
                  </span>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {fpsBoostModes.map((mode) => {
                  const info = FPS_BOOST_INFO[mode];
                  const selected = settings.fpsBoost === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update('fpsBoost', mode)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        selected
                          ? 'border-sky-400/70 bg-sky-400/[0.09]'
                          : 'border-white/[0.07] bg-black/30 hover:border-white/15'
                      }`}
                    >
                      <div className="text-xs font-semibold text-white">{info.label}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-zinc-500">{info.speed}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Container Patch */}
            <section className="glass-panel rounded-3xl border border-white/[0.08] p-5">
              <h3 className="font-display mb-3 text-sm font-semibold text-white">
                TikTok Container Patch
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {patchModes.map((mode) => {
                  const info = PATCH_MODE_INFO[mode];
                  const selected = settings.patchMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => update('patchMode', mode)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        selected
                          ? 'border-fuchsia-400/70 bg-fuchsia-400/[0.09]'
                          : 'border-white/[0.07] bg-black/30 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{info.label}</span>
                        <span className="font-mono text-[9px] text-zinc-400">{info.badge}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Fine-Tune */}
            <section className="glass-panel rounded-3xl border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between p-5 text-left"
              >
                <span className="font-display text-sm font-semibold text-white">Advanced</span>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4 text-zinc-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-zinc-400" />
                )}
              </button>

              {showAdvanced && (
                <div className="space-y-4 border-t border-white/[0.07] p-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Max Resolution</label>
                      <select
                        value={settings.resolutionCap}
                        onChange={(e) => update('resolutionCap', e.target.value as ResolutionCap)}
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="1080">1080p</option>
                        <option value="2160">4K (2160p)</option>
                        <option value="720">720p</option>
                        <option value="source">Source</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">FPS Cap</label>
                      <select
                        value={settings.fpsCap}
                        onChange={(e) => update('fpsCap', e.target.value as FpsCap)}
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="source">Source</option>
                        <option value="60">60 FPS</option>
                        <option value="30">30 FPS</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Codec</label>
                      <select
                        value={settings.codec}
                        onChange={(e) => update('codec', e.target.value as VideoCodecChoice)}
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="auto">Auto (HEVC / H.264)</option>
                        <option value="avc">H.264</option>
                        <option value="hevc">H.265 / HEVC</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Audio</label>
                      <select
                        value={settings.audioBitrateKbps}
                        onChange={(e) =>
                          update('audioBitrateKbps', Number(e.target.value) as AudioBitrateChoice)
                        }
                        className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value={128}>128 kbps AAC</option>
                        <option value={192}>192 kbps AAC</option>
                        <option value={256}>256 kbps AAC</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-black/40 p-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['ultra-crf', 'CRF 16'],
                          ['smart', 'Smart 3.8M'],
                          ['vbv-7m', '7M VBV'],
                          ['manual', 'Manual'],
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

                    {settings.bitrateMode === 'manual' && (
                      <div>
                        <div className="flex justify-between text-xs">
                          <span className="text-zinc-400">Bitrate</span>
                          <span className="font-mono text-cyan-300">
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
                          className="mt-1.5 w-full accent-cyan-400"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={settings.skipIfAlreadyOptimal}
                        onChange={(e) => update('skipIfAlreadyOptimal', e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      Skip if already optimal
                    </label>

                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={settings.keepSmallerOriginal}
                        onChange={(e) => update('keepSmallerOriginal', e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      Keep original if smaller
                    </label>

                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={settings.enhanceQuality}
                        onChange={(e) => update('enhanceQuality', e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      HD Clarity Enhance
                    </label>

                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={settings.forceHdrTonemap}
                        onChange={(e) => update('forceHdrTonemap', e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      HDR → SDR tonemap
                    </label>

                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.07] bg-black/30 px-3 py-2.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={settings.preferFfmpeg}
                        onChange={(e) => update('preferFfmpeg', e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-cyan-400"
                      />
                      Use FFmpeg.wasm
                    </label>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Compact Sticky Summary */}
          <aside className="lg:col-span-5">
            <div className="glass-panel sticky top-20 space-y-4 rounded-3xl border border-white/[0.09] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">Summary</h3>
                <span className="font-mono text-[11px] text-zinc-400">
                  {plan.willReencode
                    ? plan.primaryEngine === 'cloud'
                      ? 'Cloud GPU'
                      : plan.primaryEngine === 'webcodecs'
                        ? 'GPU WebCodecs'
                        : 'FFmpeg.wasm'
                    : 'Lossless'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-white/[0.06] bg-black/35 p-3">
                  <div className="text-[11px] text-zinc-500">Resolution</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {plan.targetWidth}×{plan.targetHeight}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/[0.06] bg-black/35 p-3">
                  <div className="text-[11px] text-zinc-500">Bitrate</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {plan.willReencode && plan.targetVideoBitrateBps
                      ? settings.bitrateMode === 'ultra-crf' &&
                        (plan.primaryEngine === 'ffmpeg' || plan.primaryEngine === 'cloud')
                        ? 'CRF 16'
                        : formatMbps(plan.targetVideoBitrateBps)
                      : 'Original'}
                  </div>
                </div>

                <div className="col-span-2 flex items-center justify-between rounded-2xl border border-white/[0.06] bg-black/35 p-3">
                  <div>
                    <div className="text-[11px] text-zinc-500">Est. Size</div>
                    <div className="mt-0.5 font-mono text-base font-bold text-white">
                      ~{formatBytes(plan.estimatedOutputBytes)}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-sm font-semibold ${
                      estDeltaPct <= 0 ? 'text-emerald-300' : 'text-cyan-200'
                    }`}
                  >
                    {estDeltaPct <= 0 ? `${estDeltaPct}%` : `+${estDeltaPct}%`}
                  </span>
                </div>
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
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-[0_12px_32px_-10px_rgba(34,211,238,0.55)] transition hover:brightness-110 active:scale-[0.99]"
              >
                Start Export
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
