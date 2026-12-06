import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Cloud,
  Monitor,
  RefreshCw,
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

  const qualityLabel = !plan.willReencode
    ? 'Lossless pass'
    : plan.primaryEngine === 'cloud'
      ? 'NVENC CQ 19'
      : plan.primaryEngine === 'ffmpeg'
        ? 'CRF 18'
        : formatMbps(plan.targetVideoBitrateBps ?? 14_000_000);

  const engineLabel = !plan.willReencode
    ? 'Instant lossless'
    : plan.primaryEngine === 'cloud'
      ? `Cloud · ${cloudHealth?.gpuName ?? 'GPU'}`
      : plan.primaryEngine === 'webcodecs'
        ? plan.willEnhance || (plan.willBoostFps && settings.fpsBoost === 'blend-60')
          ? 'GPU WebCodecs + WebGL'
          : 'GPU WebCodecs'
        : 'Local FFmpeg';

  return (
    <div className="grid w-full flex-1 items-start gap-8 lg:min-h-[calc(100vh-118px)] lg:grid-cols-12 lg:gap-12">
      {/* Left Column: Clean Frameless Source Video Monitor */}
      <div className="lg:sticky lg:top-24 lg:col-span-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="font-display truncate text-base font-semibold text-white">
              {meta.name}
            </h2>
            {meta.isHdr && (
              <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                HDR
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onChangeVideo}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-400 transition-all duration-200 hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Change
          </button>
        </div>

        <div className="overflow-hidden rounded-[24px] bg-black shadow-[0_24px_70px_-28px_rgba(0,0,0,0.9)] ring-1 ring-white/[0.08]">
          <video
            src={previewUrl}
            controls
            playsInline
            className="mx-auto max-h-[280px] w-full object-contain sm:max-h-[400px] lg:max-h-[calc(100vh-250px)]"
          />
        </div>

        {/* Single Clean Metadata Line (replaces 4 tiny boxed tiles) */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-400">
          <span className="text-zinc-200">
            {meta.width}×{meta.height}
          </span>
          <span className="text-zinc-600">·</span>
          <span className="text-cyan-300">{meta.fps ? `${meta.fps} fps` : '—'}</span>
          <span className="text-zinc-600">·</span>
          <span>{formatDuration(meta.duration)}</span>
          <span className="text-zinc-600">·</span>
          <span>
            {formatBytes(meta.size)}
            {srcBitrate > 0 ? ` (${formatMbps(srcBitrate)})` : ''}
          </span>
        </div>
      </div>

      {/* Right Column: Clean Editorial Controls */}
      <div className="space-y-7 lg:col-span-7">
        {error && (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Top Switchers Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={switchToUltra}
              className={`relative pb-1 text-sm font-semibold transition-colors duration-200 ${
                studioMode === 'ultra' ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              Ultra Max
              <span
                className={`absolute inset-x-0 -bottom-[17px] h-[2px] rounded-full bg-cyan-400 transition-all duration-300 ${
                  studioMode === 'ultra' ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('custom')}
              className={`relative pb-1 text-sm font-semibold transition-colors duration-200 ${
                studioMode === 'custom' ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              Custom
              <span
                className={`absolute inset-x-0 -bottom-[17px] h-[2px] rounded-full bg-cyan-400 transition-all duration-300 ${
                  studioMode === 'custom' ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full bg-white/[0.04] p-1 ring-1 ring-white/[0.08]">
              <button
                type="button"
                onClick={() => onChangeExecutionTarget('local')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                  executionTarget === 'local'
                    ? 'bg-white/12 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Monitor className="h-3.5 w-3.5 text-emerald-300" />
                Local
              </button>
              <button
                type="button"
                onClick={() => onChangeExecutionTarget('cloud')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                  executionTarget === 'cloud' && cloudHealth?.ok
                    ? 'bg-cyan-400/20 text-cyan-200'
                    : 'text-zinc-400 hover:text-cyan-200'
                }`}
              >
                <Cloud className="h-3.5 w-3.5 text-cyan-300" />
                {cloudHealth?.ok ? cloudHealth.gpuName : 'Cloud GPU'}
              </button>
            </div>
            {cloudHealth?.ok && (
              <button
                type="button"
                onClick={onOpenCloudModal}
                className="rounded-full px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
              >
                Edit
              </button>
            )}
          </div>
        </div>

        {studioMode === 'ultra' ? (
          /* Clean Editorial Ultra Max View — Zero Micro-Tiles */
          <div key="ultra" className="stage-enter space-y-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                TikTok Ultra Max
              </h3>
              <span className="text-sm text-zinc-400">{engineLabel}</span>
            </div>

            {/* Clean Hairline Spec Rows */}
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              <div className="flex items-center justify-between gap-4 py-4">
                <span className="text-sm text-zinc-400">Output resolution</span>
                <span className="font-mono text-sm font-semibold text-white">
                  {plan.targetWidth}×{plan.targetHeight}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <span className="text-sm text-zinc-400">Frame rate</span>
                <span className="font-mono text-sm font-semibold text-cyan-300">
                  {plan.willBoostFps
                    ? `${meta.fps ?? 'Source'} → 60 fps`
                    : meta.fps
                      ? `${meta.fps} fps`
                      : '60 fps'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <span className="text-sm text-zinc-400">Encoding target</span>
                <span className="font-mono text-sm font-semibold text-white">{qualityLabel}</span>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <span className="text-sm text-zinc-400">TikTok protection</span>
                <span className="text-sm font-semibold text-white">
                  {PATCH_MODE_INFO[settings.patchMode].label.replace(' Patch', '')}
                </span>
              </div>

              {/* HD Clarity Enhance Inline Row */}
              <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div>
                  <div className="text-sm font-medium text-white">HD Clarity Enhance</div>
                  <div className="mt-0.5 text-xs text-zinc-400">
                    {settings.enhanceQuality
                      ? plan.willUpscale
                        ? 'Upscales to 1080p with sharpening & contrast boost'
                        : 'Applies clean edge sharpening & micro-contrast'
                      : 'Off — keeps original pixels untouched'}
                  </div>
                </div>
                <div className="inline-flex rounded-full bg-white/[0.05] p-1 text-xs ring-1 ring-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => update('enhanceQuality', true)}
                    className={`rounded-full px-4 py-1.5 font-medium transition-all duration-200 active:scale-[0.97] ${
                      settings.enhanceQuality
                        ? 'bg-cyan-400 text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    On
                  </button>
                  <button
                    type="button"
                    onClick={() => update('enhanceQuality', false)}
                    className={`rounded-full px-4 py-1.5 font-medium transition-all duration-200 active:scale-[0.97] ${
                      !settings.enhanceQuality
                        ? 'bg-white/15 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Off
                  </button>
                </div>
              </div>

              {/* 60 FPS Toggle ONLY when source < 58 fps */}
              {isBelow60Fps && (
                <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <div className="text-sm font-medium text-white">60 FPS Interpolation</div>
                    <div className="mt-0.5 text-xs text-zinc-400">
                      Choose speed vs motion smoothness
                    </div>
                  </div>
                  <div className="inline-flex rounded-full bg-white/[0.05] p-1 text-xs ring-1 ring-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => update('fpsBoost', 'blend-60')}
                      className={`rounded-full px-4 py-1.5 font-medium transition-all duration-200 active:scale-[0.97] ${
                        settings.fpsBoost === 'blend-60'
                          ? 'bg-cyan-400 text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Fast Blend
                    </button>
                    <button
                      type="button"
                      onClick={() => update('fpsBoost', 'optical-flow-60')}
                      className={`rounded-full px-4 py-1.5 font-medium transition-all duration-200 active:scale-[0.97] ${
                        settings.fpsBoost === 'optical-flow-60'
                          ? 'bg-cyan-400 text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Optical Flow
                    </button>
                  </div>
                </div>
              )}
            </div>

            {plan.warnings.length > 0 && (
              <div className="space-y-2">
                {plan.warnings.map((w, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3.5 text-xs text-amber-200"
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
              className="btn-sheen group flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-white px-7 py-4 text-sm font-semibold text-zinc-950 shadow-[0_14px_40px_-14px_rgba(34,211,238,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-cyan-300 active:translate-y-0 active:scale-[0.99]"
            >
              <span>Optimize for TikTok</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </button>
          </div>
        ) : (
          /* Clean Custom Studio Controls */
          <div key="custom" className="stage-enter space-y-6">
            {/* Presets */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-white">Preset</h3>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                  <input
                    type="checkbox"
                    checked={settings.reencode}
                    onChange={(e) => update('reencode', e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-cyan-400"
                  />
                  Re-encode video
                </label>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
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
                      className={`rounded-2xl border px-4 py-3.5 text-left transition-all duration-200 active:scale-[0.99] ${
                        selected
                          ? 'border-cyan-400/65 bg-cyan-400/[0.08]'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-white">
                          {preset.name}
                        </span>
                        <span
                          className={`shrink-0 text-[11px] font-medium ${
                            selected ? 'text-cyan-300' : 'text-zinc-500'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-zinc-400">{preset.tagline}</p>
                    </button>
                  );
                })}
              </div>

              {settings.reencode && settings.bitrateMode === 'target-size' && (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                  <div className="flex items-center justify-between text-sm">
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
                    className="mt-2.5 w-full accent-cyan-400"
                  />
                </div>
              )}
            </section>

            {/* 60 FPS + Container Patch */}
            <div className="grid gap-6 xl:grid-cols-2">
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-white">60 FPS Boost</h3>
                  {meta.fps !== null && (
                    <span className="text-xs text-zinc-500">Source: {meta.fps} fps</span>
                  )}
                </div>
                <div className="grid gap-1.5">
                  {fpsBoostModes.map((mode) => {
                    const info = FPS_BOOST_INFO[mode];
                    const selected = settings.fpsBoost === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => update('fpsBoost', mode)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 active:scale-[0.99] ${
                          selected
                            ? 'border-cyan-400/65 bg-cyan-400/[0.08]'
                            : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <span className="text-sm font-medium text-white">{info.label}</span>
                        <span className="text-xs text-zinc-400">{info.speed}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-white">Container Patch</h3>
                <div className="grid gap-1.5">
                  {patchModes.map((mode) => {
                    const info = PATCH_MODE_INFO[mode];
                    const selected = settings.patchMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => update('patchMode', mode)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 active:scale-[0.99] ${
                          selected
                            ? 'border-cyan-400/65 bg-cyan-400/[0.08]'
                            : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <span className="text-sm font-medium text-white">{info.label}</span>
                        <span className="text-xs text-zinc-400">{info.badge}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Smooth Animated Advanced Accordion */}
            <section className="border-y border-white/[0.08]">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between py-4 text-left"
              >
                <span className="font-display text-sm font-semibold text-white">
                  Advanced settings
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-zinc-400 transition-transform duration-300 ${
                    showAdvanced ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>

              <div className="accordion-content" data-open={showAdvanced}>
                <div className="accordion-inner">
                  <div className="space-y-4 pb-5">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div>
                        <label className="mb-1.5 block text-xs text-zinc-400">Max Res</label>
                        <select
                          value={settings.resolutionCap}
                          onChange={(e) => update('resolutionCap', e.target.value as ResolutionCap)}
                          className="w-full rounded-xl border border-white/10 bg-[#0d0f16] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                        >
                          <option value="1080">1080p</option>
                          <option value="2160">4K</option>
                          <option value="720">720p</option>
                          <option value="source">Source</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs text-zinc-400">FPS Cap</label>
                        <select
                          value={settings.fpsCap}
                          onChange={(e) => update('fpsCap', e.target.value as FpsCap)}
                          className="w-full rounded-xl border border-white/10 bg-[#0d0f16] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                        >
                          <option value="source">Source</option>
                          <option value="60">60 FPS</option>
                          <option value="30">30 FPS</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs text-zinc-400">Codec</label>
                        <select
                          value={settings.codec}
                          onChange={(e) => update('codec', e.target.value as VideoCodecChoice)}
                          className="w-full rounded-xl border border-white/10 bg-[#0d0f16] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                        >
                          <option value="auto">Auto</option>
                          <option value="avc">H.264</option>
                          <option value="hevc">HEVC</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs text-zinc-400">Audio</label>
                        <select
                          value={settings.audioBitrateKbps}
                          onChange={(e) =>
                            update('audioBitrateKbps', Number(e.target.value) as AudioBitrateChoice)
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0d0f16] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                        >
                          <option value={128}>128k AAC</option>
                          <option value={192}>192k AAC</option>
                          <option value={256}>256k AAC</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['ultra-crf', 'CQ 19 / CRF 18'],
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
                            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                              settings.bitrateMode === id
                                ? 'bg-cyan-400 text-zinc-950'
                                : 'bg-white/[0.05] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {settings.bitrateMode === 'manual' && (
                        <div className="flex min-w-[180px] flex-1 items-center gap-3">
                          <input
                            type="range"
                            min={1}
                            max={24}
                            step={0.5}
                            value={settings.manualBitrateMbps}
                            onChange={(e) => update('manualBitrateMbps', Number(e.target.value))}
                            className="w-full accent-cyan-400"
                          />
                          <span className="shrink-0 font-mono text-xs text-cyan-300">
                            {settings.manualBitrateMbps.toFixed(1)}M
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-2.5 pt-1 text-xs text-zinc-300">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.enhanceQuality}
                          onChange={(e) => update('enhanceQuality', e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-cyan-400"
                        />
                        HD Clarity Enhance
                      </label>

                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.skipIfAlreadyOptimal}
                          onChange={(e) => update('skipIfAlreadyOptimal', e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-cyan-400"
                        />
                        Skip if optimal
                      </label>

                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.keepSmallerOriginal}
                          onChange={(e) => update('keepSmallerOriginal', e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-cyan-400"
                        />
                        Keep smaller
                      </label>

                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.forceHdrTonemap}
                          onChange={(e) => update('forceHdrTonemap', e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-cyan-400"
                        />
                        HDR → SDR
                      </label>

                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.preferFfmpeg}
                          onChange={(e) => update('preferFfmpeg', e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-cyan-400"
                        />
                        Force FFmpeg
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Bottom Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap items-center gap-4 text-sm text-zinc-400">
                <span>
                  Output{' '}
                  <strong className="font-mono text-white">
                    {plan.targetWidth}×{plan.targetHeight}
                  </strong>
                </span>
                <span>
                  Est.{' '}
                  <strong className="font-mono text-white">
                    ~{formatBytes(plan.estimatedOutputBytes)}
                  </strong>{' '}
                  <span className={estDeltaPct <= 0 ? 'text-emerald-300' : 'text-cyan-300'}>
                    ({estDeltaPct <= 0 ? `${estDeltaPct}%` : `+${estDeltaPct}%`})
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={onStart}
                className="btn-sheen group inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-semibold text-zinc-950 shadow-[0_14px_40px_-14px_rgba(34,211,238,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-cyan-300 active:translate-y-0 active:scale-[0.98]"
              >
                <span>Start Export</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
