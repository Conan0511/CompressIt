import { Cloud, Github, Upload } from 'lucide-react';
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
  const [scrolled, setScrolled] = useState(false);
  const [windowDragging, setWindowDragging] = useState(false);
  const dragDepthRef = useRef(0);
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
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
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

  const handleSelectFile = useCallback(
    async (selectedFile: File) => {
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
    },
    [settings.patchMode, settings.preset],
  );

  // Page-wide drag-and-drop so users can drop a video anywhere without needing a huge drop tile
  useEffect(() => {
    const canDrop = stage === 'select' || stage === 'configure' || stage === 'done';
    if (!canDrop || isProbing) {
      setWindowDragging(false);
      dragDepthRef.current = 0;
      return;
    }

    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setWindowDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setWindowDragging(false);
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setWindowDragging(false);
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) void handleSelectFile(dropped);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleSelectFile, isProbing, stage]);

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
    <div className="relative flex min-h-screen flex-col bg-[#07080c] text-zinc-100">
      {/* Opening Logo Compression & Fly-to-Corner Animation */}
      {showIntro && (
        <IntroSplash
          targetLogoRef={headerLogoRef}
          onFlyStart={handleFlyStart}
          onLanded={handleLanded}
          onComplete={handleIntroComplete}
        />
      )}

      {/* Living Atmospheric Backdrop — flows continuously behind the seamless header & viewport */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="ambient-orb-a absolute -top-56 left-[18%] h-[560px] w-[680px] rounded-full bg-cyan-500/[0.08] blur-[150px]" />
        <div className="ambient-orb-b absolute top-[12%] right-[8%] h-[480px] w-[560px] rounded-full bg-indigo-500/[0.07] blur-[150px]" />
        <div className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#07080c]/55 to-transparent" />
      </div>

      {/* Full-Viewport Drag-and-Drop Overlay (triggers whenever a file is dragged over the page) */}
      <div
        className={`pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#07080c]/80 backdrop-blur-md transition-all duration-300 ${
          windowDragging ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`relative flex flex-col items-center rounded-3xl border border-cyan-400/45 bg-cyan-950/25 px-12 py-10 text-center shadow-[0_0_80px_-20px_rgba(34,211,238,0.45)] transition-transform duration-300 ${
            windowDragging ? 'scale-100' : 'scale-95'
          }`}
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/15 text-cyan-300">
            <Upload className="h-6 w-6 animate-bounce" />
          </div>
          <p className="font-display text-2xl font-semibold text-white">Drop video to load</p>
          <p className="mt-1 text-sm text-zinc-400">MP4, MOV, MKV, or WebM</p>
        </div>
      </div>

      {/* Seamless Integrated Header — blends natively into the canvas, only softly frosts on scroll */}
      <header
        className={`sticky top-0 z-30 transition-all duration-300 ${
          scrolled
            ? 'bg-[#07080c]/75 backdrop-blur-xl'
            : 'bg-transparent'
        }`}
      >
        <div className="relative mx-auto flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12 lg:py-5">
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
              className="font-display text-[17px] font-bold tracking-tight text-white will-change-transform"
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

          {/* Subtle Inline Workflow Stepper (only when a video is loaded) */}
          {stage !== 'select' && (
            <nav
              aria-label="Workflow steps"
              className="hidden items-center gap-6 text-sm md:absolute md:left-1/2 md:flex md:-translate-x-1/2"
            >
              {[
                { num: 1, label: 'Video' },
                { num: 2, label: 'Optimize' },
                { num: 3, label: 'Export' },
              ].map((step) => {
                const active = stepIndex === step.num;
                const completed = stepIndex > step.num;
                return (
                  <div key={step.num} className="relative py-1">
                    <span
                      className={`transition-colors duration-200 ${
                        active
                          ? 'font-medium text-white'
                          : completed
                            ? 'text-emerald-300/85'
                            : 'text-zinc-500'
                      }`}
                    >
                      {step.label}
                    </span>
                    <span
                      className={`absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-cyan-400 transition-all duration-300 ${
                        active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                      }`}
                    />
                  </div>
                );
              })}
            </nav>
          )}

          {/* Clean Borderless Right Controls */}
          <div
            className="flex items-center gap-1 sm:gap-2"
            style={{
              opacity: uiRevealed ? 1 : 0,
              transform: uiRevealed ? 'translate3d(0px, 0px, 0px)' : 'translate3d(8px, 0px, 0px)',
              transition:
                'opacity 520ms cubic-bezier(0.16, 1, 0.3, 1) 240ms, transform 520ms cubic-bezier(0.16, 1, 0.3, 1) 240ms',
            }}
          >
            <button
              type="button"
              onClick={() => setCloudModalOpen(true)}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                cloudHealth?.ok
                  ? 'bg-emerald-400/12 text-emerald-200 hover:bg-emerald-400/18'
                  : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  cloudHealth?.ok ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
              <Cloud className="h-3.5 w-3.5" />
              <span>{cloudHealth?.ok ? cloudHealth.gpuName : 'Cloud GPU'}</span>
            </button>

            <a
              href="https://github.com/Conan0511/CompressIt"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition-all duration-200 hover:bg-white/[0.06] hover:text-white active:scale-[0.95]"
            >
              <Github className="h-4 w-4" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content — Flows directly beneath the transparent header */}
      <main
        className="mx-auto flex w-full flex-1 flex-col px-5 pt-2 pb-8 will-change-transform sm:px-8 sm:pt-3 sm:pb-10 lg:px-12 lg:pt-2 lg:pb-10"
        style={{
          opacity: uiRevealed ? 1 : 0,
          transform: uiRevealed
            ? 'translate3d(0px, 0px, 0px)'
            : 'translate3d(0px, 12px, 0px)',
          transition:
            'opacity 720ms cubic-bezier(0.16, 1, 0.3, 1) 60ms, transform 760ms cubic-bezier(0.16, 1, 0.3, 1) 60ms',
        }}
      >
        {/* Mobile Compact Stepper (shown when a video is loaded) */}
        {stage !== 'select' && (
          <div className="mb-5 flex items-center justify-center gap-4 text-xs font-medium md:hidden">
            {[
              { num: 1, label: 'Video' },
              { num: 2, label: 'Optimize' },
              { num: 3, label: 'Export' },
            ].map((step) => {
              const active = stepIndex === step.num;
              const completed = stepIndex > step.num;
              return (
                <span
                  key={step.num}
                  className={
                    active
                      ? 'border-b border-cyan-400 pb-0.5 text-white'
                      : completed
                        ? 'text-emerald-300'
                        : 'text-zinc-500'
                  }
                >
                  {step.label}
                </span>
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
              revealed={uiRevealed}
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
