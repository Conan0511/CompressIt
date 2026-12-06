import { Cloud, Github } from 'lucide-react';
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
  const [uiRevealed, setUiRevealed] = useState(false);
  const [headerLogoVisible, setHeaderLogoVisible] = useState(false);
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
    message: 'Starting…',
  });
  const [result, setResult] = useState<ProcessResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleFlyStart = useCallback(() => {
    setUiRevealed(true);
  }, []);

  const handleLanded = useCallback(() => {
    setHeaderLogoVisible(true);
  }, []);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    setUiRevealed(true);
    setHeaderLogoVisible(true);
  }, []);

  useEffect(() => {
    void detectHardwareCapabilities().then(setCapabilities);
  }, []);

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
        throw new Error('Could not read video dimensions. Please select a valid video file.');
      }
      setFile(selectedFile);
      setMeta(probed);
      setResult(null);

      if (probed.isHdr && settings.preset !== 'tiktok-ultra-max') {
        const hdrPreset = createSettingsForPreset('tiktok-antilag');
        if (!probed.hasAudio) hdrPreset.patchMode = 'oqm-reference';
        setSettings(hdrPreset);
      } else if (!probed.hasAudio && settings.patchMode === 'silent-tail') {
        setSettings((prev) => ({ ...prev, patchMode: 'oqm-reference' }));
      }

      setStage('configure');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this video file.');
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
      message: 'Preparing…',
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
        setError(err instanceof Error ? err.message : 'Optimization failed.');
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
    <div className="relative flex min-h-screen flex-col bg-[#06070a] text-zinc-100">
      {/* Opening Logo Compression & Fly-to-Corner Animation */}
      {showIntro && (
        <IntroSplash
          targetLogoRef={headerLogoRef}
          onFlyStart={handleFlyStart}
          onLanded={handleLanded}
          onComplete={handleIntroComplete}
        />
      )}

      {/* Subtle Atmospheric Studio Backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="studio-grid absolute inset-0 opacity-70" />
        <div className="absolute -top-40 left-1/3 h-[420px] w-[520px] -translate-x-1/2 rounded-full bg-cyan-500/[0.09] blur-[130px]" />
        <div className="absolute -top-32 right-1/3 h-[380px] w-[480px] translate-x-1/2 rounded-full bg-fuchsia-500/[0.07] blur-[130px]" />
      </div>

      {/* Minimal Floating Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.05] bg-[#06070a]/80 backdrop-blur-xl">
        <div className="relative mx-auto flex w-full items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          {/* Top-Left Brand Slot (exact landing target of IntroSplash) */}
          <button
            type="button"
            onClick={handleReset}
            className="group flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div
              ref={headerLogoRef}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center ${
                headerLogoVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <BrandLogo className="h-9 w-9 transition-transform duration-300 group-hover:scale-105" />
            </div>
            <span
              className="font-display text-base font-bold tracking-tight text-white will-change-transform"
              style={{
                opacity: uiRevealed ? 1 : 0,
                transform: uiRevealed ? 'translate3d(0px, 0px, 0px)' : 'translate3d(-8px, 0px, 0px)',
                transition:
                  'opacity 520ms cubic-bezier(0.16, 1, 0.3, 1) 240ms, transform 520ms cubic-bezier(0.16, 1, 0.3, 1) 240ms',
              }}
            >
              Quality<span className="text-cyan-400">Max</span>
            </span>
          </button>

          {/* Centered Minimal Stepper (shown once a video is loaded) */}
          {stage !== 'select' && (
            <nav
              aria-label="Workflow steps"
              className="hidden items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.025] p-1 text-xs md:absolute md:left-1/2 md:flex md:-translate-x-1/2"
            >
              {[
                { num: 1, label: 'Video' },
                { num: 2, label: 'Optimize' },
                { num: 3, label: 'Export' },
              ].map((step) => {
                const active = stepIndex === step.num;
                const completed = stepIndex > step.num;
                return (
                  <div
                    key={step.num}
                    className={`rounded-full px-3 py-1 transition-all ${
                      active
                        ? 'bg-white/[0.09] font-semibold text-white'
                        : completed
                          ? 'text-emerald-300/80'
                          : 'text-zinc-500'
                    }`}
                  >
                    {step.label}
                  </div>
                );
              })}
            </nav>
          )}

          {/* Minimal Right Controls: Cloud GPU + GitHub icon */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCloudModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                cloudHealth?.ok
                  ? 'border-fuchsia-400/40 bg-fuchsia-400/15 text-fuchsia-200 hover:bg-fuchsia-400/20'
                  : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>{cloudHealth?.ok ? cloudHealth.gpuName : 'Cloud GPU'}</span>
            </button>

            <a
              href="https://github.com/Conan0511/CompressIt"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:border-white/25 hover:text-white"
            >
              <Github className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content — Full-bleed responsive studio canvas with synchronized GPU unveil */}
      <main
        className="mx-auto flex w-full flex-1 flex-col px-4 py-5 will-change-transform sm:px-6 sm:py-6 lg:px-10 lg:py-8"
        style={{
          opacity: uiRevealed ? 1 : 0,
          transform: uiRevealed
            ? 'translate3d(0px, 0px, 0px) scale(1)'
            : 'translate3d(0px, 14px, 0px) scale(0.992)',
          transition:
            'opacity 760ms cubic-bezier(0.16, 1, 0.3, 1) 80ms, transform 820ms cubic-bezier(0.16, 1, 0.3, 1) 80ms',
        }}
      >
        {/* Mobile Compact Stepper (shown when a video is loaded) */}
        {stage !== 'select' && (
          <div className="mb-4 flex items-center justify-center gap-1.5 text-[11px] font-medium md:hidden">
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
                    className={`rounded-full px-2.5 py-0.5 ${
                      active
                        ? 'bg-white/10 font-semibold text-white'
                        : completed
                          ? 'text-emerald-300'
                          : 'text-zinc-500'
                    }`}
                  >
                    {step.label}
                  </span>
                  {idx < 2 && <span className="text-zinc-700">/</span>}
                </div>
              );
            })}
          </div>
        )}
        <div key={stage} className="stage-enter flex flex-1 flex-col">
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
              isCloud={
                executionTarget === 'cloud' && Boolean(cloudHealth?.ok) && Boolean(plan?.willReencode)
              }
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
        </div>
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
    </div>
  );
}
