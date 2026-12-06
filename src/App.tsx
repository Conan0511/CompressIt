import { Cloud, Cpu, Github, Lock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandLogo } from './components/BrandLogo';
import { CloudWorkerModal } from './components/CloudWorkerModal';
import { ConfigWorkspace } from './components/ConfigWorkspace';
import { DropZone } from './components/DropZone';
import { IntroSplash } from './components/IntroSplash';
import { ProcessingView } from './components/ProcessingView';
import { ResultView } from './components/ResultView';
import { checkCloudWorkerHealth, getSavedCloudWorkerUrl } from './lib/cloudEngine';
import { runCompressionPipeline } from './lib/pipeline';
import { buildPipelinePlan, createSettingsForPreset } from './lib/planner';
import { detectHardwareCapabilities, probeVideoFile } from './lib/probe';
import type {
  CloudWorkerHealth,
  CompressSettings,
  ExecutionTarget,
  HardwareCapabilities,
  ProcessResult,
  ProgressUpdate,
  VideoMetadata,
} from './lib/types';

type Stage = 'select' | 'configure' | 'processing' | 'done';

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [introFinished, setIntroFinished] = useState(false);
  const headerLogoRef = useRef<HTMLDivElement | null>(null);

  const [stage, setStage] = useState<Stage>('select');
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<VideoMetadata | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isProbing, setIsProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [capabilities, setCapabilities] = useState<HardwareCapabilities>({
    webCodecs: false,
    avcHardware: false,
    hevcHardware: false,
  });

  const [cloudUrl, setCloudUrl] = useState<string>(() => getSavedCloudWorkerUrl());
  const [cloudHealth, setCloudHealth] = useState<CloudWorkerHealth | null>(null);
  const [executionTarget, setExecutionTarget] = useState<ExecutionTarget>('local');
  const [cloudModalOpen, setCloudModalOpen] = useState(false);

  const [settings, setSettings] = useState<CompressSettings>(() =>
    createSettingsForPreset('tiktok-ultra-max'),
  );

  const [progress, setProgress] = useState<ProgressUpdate>({
    stage: 'encoding',
    progress: 0,
    message: 'Starting pipeline…',
  });
  const [result, setResult] = useState<ProcessResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    setIntroFinished(true);
  }, []);

  useEffect(() => {
    void detectHardwareCapabilities().then(setCapabilities);
  }, []);

  // Quietly verify saved Cloud Worker URL on load (if configured)
  useEffect(() => {
    if (!cloudUrl) return;
    let cancelled = false;
    void checkCloudWorkerHealth(cloudUrl).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setCloudHealth(res);
        setExecutionTarget('cloud');
      } else {
        setCloudHealth(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cloudUrl]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const plan = useMemo(() => {
    if (!meta) return null;
    return buildPipelinePlan(meta, settings, capabilities, executionTarget, cloudHealth);
  }, [meta, settings, capabilities, executionTarget, cloudHealth]);

  const handleSelectFile = async (selectedFile: File) => {
    setError(null);
    setIsProbing(true);
    try {
      const probed = await probeVideoFile(selectedFile, selectedFile.name);
      if (probed.width <= 0 || probed.height <= 0) {
        throw new Error(
          'Could not verify video dimensions. Please select a valid MP4, MOV, WebM, or MKV video.',
        );
      }
      setFile(selectedFile);
      setMeta(probed);
      setResult(null);

      // In Ultra Max, HDR tonemapping is handled automatically at CRF 16 without lag cap.
      // For non-Ultra presets, auto-switch HDR clips to Anti-Lag SDR.
      if (probed.isHdr && settings.preset !== 'tiktok-ultra-max') {
        const hdrPreset = createSettingsForPreset('tiktok-antilag');
        if (!probed.hasAudio) hdrPreset.patchMode = 'oqm-reference';
        setSettings(hdrPreset);
      } else if (!probed.hasAudio && settings.patchMode === 'silent-tail') {
        setSettings((prev) => ({ ...prev, patchMode: 'oqm-reference' }));
      }

      setStage('configure');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to inspect this video file.',
      );
    } finally {
      setIsProbing(false);
    }
  };

  const handleStart = async () => {
    if (!file || !meta) return;
    setError(null);
    setStage('processing');
    setProgress({
      stage: 'encoding',
      progress: 4,
      message: 'Initializing local pipeline…',
    });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const output = await runCompressionPipeline({
        file,
        meta,
        settings,
        capabilities,
        executionTarget,
        cloudHealth,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setResult(output);
      setStage('done');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Processing cancelled.');
      } else {
        setError(err instanceof Error ? err.message : 'Video optimization failed.');
      }
      setStage('configure');
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setFile(null);
    setMeta(null);
    setResult(null);
    setError(null);
    setStage('select');
  };

  const stepIndex =
    stage === 'select' ? 1 : stage === 'configure' ? 2 : stage === 'processing' ? 2 : 3;

  return (
    <div className="relative min-h-screen bg-[#06070a] text-zinc-100">
      {/* Opening Logo Compression & Fly-to-Corner Animation */}
      {showIntro && (
        <IntroSplash targetLogoRef={headerLogoRef} onComplete={handleIntroComplete} />
      )}

      {/* Atmospheric Studio Backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="studio-grid absolute inset-0 opacity-90" />
        <div className="absolute -top-36 left-1/4 h-[460px] w-[560px] -translate-x-1/2 rounded-full bg-cyan-500/[0.11] blur-[130px]" />
        <div className="absolute -top-28 right-1/4 h-[420px] w-[520px] translate-x-1/2 rounded-full bg-fuchsia-500/[0.09] blur-[130px]" />
        <div className="absolute bottom-0 left-1/2 h-[280px] w-[680px] -translate-x-1/2 rounded-full bg-sky-500/[0.05] blur-[120px]" />
      </div>

      {/* Floating Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#06070a]/75 backdrop-blur-xl">
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          {/* Top-Left Brand Slot (exact landing target of IntroSplash) */}
          <button
            type="button"
            onClick={handleReset}
            className="group flex items-center gap-3 text-left focus:outline-none"
          >
            <div
              ref={headerLogoRef}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center transition-opacity duration-150 ${
                showIntro ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <BrandLogo className="h-9 w-9 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <div
              className={`transition-all duration-500 ${
                introFinished ? 'translate-x-0 opacity-100' : '-translate-x-1 opacity-0'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight text-white">
                  CompressIt
                </span>
                <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] font-medium text-cyan-300 sm:inline-block">
                  STUDIO
                </span>
              </div>
            </div>
          </button>

          {/* Centered Precision Stepper Pill */}
          <nav
            aria-label="Workflow steps"
            className="hidden items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.025] p-1 text-xs md:absolute md:left-1/2 md:flex md:-translate-x-1/2"
          >
            {[
              { num: 1, code: '01', label: 'Video' },
              { num: 2, code: '02', label: 'Optimize' },
              { num: 3, code: '03', label: 'Export' },
            ].map((step) => {
              const active = stepIndex === step.num;
              const completed = stepIndex > step.num;
              return (
                <div
                  key={step.num}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition-all ${
                    active
                      ? 'bg-white/[0.09] font-semibold text-white shadow-sm ring-1 ring-white/10'
                      : completed
                        ? 'text-emerald-300/90'
                        : 'text-zinc-500'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] ${
                      active
                        ? 'text-cyan-300'
                        : completed
                          ? 'text-emerald-400'
                          : 'text-zinc-600'
                    }`}
                  >
                    {step.code}
                  </span>
                  <span>{step.label}</span>
                </div>
              );
            })}
          </nav>

          {/* Right Status Badges & GitHub */}
          <div className="flex items-center gap-2">
            <div
              title={
                capabilities.webCodecs
                  ? `Hardware WebCodecs available (${[
                      capabilities.avcHardware && 'H.264',
                      capabilities.hevcHardware && 'HEVC',
                    ]
                      .filter(Boolean)
                      .join(' / ')})`
                  : 'WebCodecs unavailable — using FFmpeg.wasm'
              }
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium lg:inline-flex ${
                capabilities.webCodecs
                  ? 'border-cyan-400/25 bg-cyan-400/[0.07] text-cyan-200'
                  : 'border-amber-400/25 bg-amber-400/[0.07] text-amber-200'
              }`}
            >
              <Cpu className="h-3 w-3" />
              {capabilities.webCodecs
                ? capabilities.hevcHardware
                  ? 'GPU · AVC/HEVC'
                  : 'GPU · AVC'
                : 'FFmpeg.wasm'}
            </div>

            <button
              type="button"
              onClick={() => setCloudModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[11px] font-medium transition ${
                cloudHealth?.ok
                  ? 'border-fuchsia-400/40 bg-fuchsia-400/15 text-fuchsia-200 shadow-[0_0_16px_-4px_rgba(232,121,249,0.5)] hover:bg-fuchsia-400/20'
                  : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:border-cyan-400/40 hover:text-cyan-200'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>
                {cloudHealth?.ok ? `Cloud · ${cloudHealth.gpuName}` : 'Cloud GPU'}
              </span>
            </button>

            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-2.5 py-1 text-[11px] font-medium text-emerald-300 sm:inline-flex">
              <Lock className="h-3 w-3" />
              Local
            </div>

            <a
              href="https://github.com/Conan0511/CompressIt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
            >
              <Github className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Content Container (smoothly unveils to full color as intro completes) */}
      <main
        className={`mx-auto max-w-6xl px-4 pt-10 pb-20 transition-all duration-700 sm:px-6 sm:pt-12 ${
          introFinished ? 'app-reveal' : 'opacity-20'
        }`}
      >
        {/* Mobile Compact Stepper */}
        <div className="mx-auto mb-7 flex max-w-xs items-center justify-between text-[11px] font-medium md:hidden">
          {[
            { num: 1, label: 'Video' },
            { num: 2, label: 'Optimize' },
            { num: 3, label: 'Export' },
          ].map((step, idx) => {
            const active = stepIndex === step.num;
            const completed = stepIndex > step.num;
            return (
              <div key={step.num} className="flex items-center gap-1.5">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                    active
                      ? 'bg-cyan-400 text-zinc-950'
                      : completed
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-900 text-zinc-500'
                  }`}
                >
                  {step.num}
                </span>
                <span className={active ? 'text-white' : 'text-zinc-500'}>{step.label}</span>
                {idx < 2 && <div className="mx-1 h-px w-5 bg-zinc-800" />}
              </div>
            );
          })}
        </div>

        {stage === 'select' && (
          <DropZone
            onSelectFile={handleSelectFile}
            isProbing={isProbing}
            error={error}
          />
        )}

        {stage === 'configure' && meta && plan && (
          <ConfigWorkspace
            meta={meta}
            previewUrl={previewUrl}
            settings={settings}
            plan={plan}
            error={error}
            executionTarget={executionTarget}
            cloudHealth={cloudHealth}
            onChangeExecutionTarget={(target) => {
              if (target === 'cloud' && !cloudHealth?.ok) {
                setCloudModalOpen(true);
              } else {
                setExecutionTarget(target);
              }
            }}
            onOpenCloudModal={() => setCloudModalOpen(true)}
            onChangeSettings={setSettings}
            onChangeVideo={handleReset}
            onStart={handleStart}
          />
        )}

        {stage === 'processing' && file && (
          <ProcessingView
            progress={progress}
            filename={file.name}
            isCloud={executionTarget === 'cloud' && Boolean(cloudHealth?.ok) && Boolean(plan?.willReencode)}
            onCancel={handleCancel}
          />
        )}

        {stage === 'done' && result && (
          <ResultView
            result={result}
            originalPreviewUrl={previewUrl}
            onReconfigure={() => setStage('configure')}
            onReset={handleReset}
          />
        )}
      </main>

      <CloudWorkerModal
        open={cloudModalOpen}
        initialUrl={cloudUrl}
        health={cloudHealth}
        onClose={() => setCloudModalOpen(false)}
        onConnected={(url, res) => {
          setCloudUrl(url);
          setCloudHealth(res);
          setExecutionTarget('cloud');
        }}
        onDisconnect={() => {
          setCloudUrl('');
          setCloudHealth(null);
          setExecutionTarget('local');
        }}
      />

      {/* Minimal Studio Footer */}
      <footer className="border-t border-white/[0.05] py-7 text-center text-xs text-zinc-500">
        <span className="font-display font-medium text-zinc-400">CompressIt</span> · 100%
        client-side via Mediabunny WebCodecs, FFmpeg.wasm &amp; MIT OQM MP4 patchers · Your videos
        never leave this device.
      </footer>
    </div>
  );
}
