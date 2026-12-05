import { Cpu, Github, Lock, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfigWorkspace } from './components/ConfigWorkspace';
import { DropZone } from './components/DropZone';
import { ProcessingView } from './components/ProcessingView';
import { ResultView } from './components/ResultView';
import { runCompressionPipeline } from './lib/pipeline';
import { buildPipelinePlan, createSettingsForPreset } from './lib/planner';
import { detectHardwareCapabilities, probeVideoFile } from './lib/probe';
import type {
  CompressSettings,
  HardwareCapabilities,
  ProcessResult,
  ProgressUpdate,
  VideoMetadata,
} from './lib/types';

type Stage = 'select' | 'configure' | 'processing' | 'done';

export default function App() {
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

  useEffect(() => {
    void detectHardwareCapabilities().then(setCapabilities);
  }, []);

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
    return buildPipelinePlan(meta, settings, capabilities);
  }, [meta, settings, capabilities]);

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
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Subtle Top Gradient Accent */}
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.14),transparent_65%)]" />

      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-fuchsia-500 text-zinc-950 shadow-md shadow-cyan-500/20">
              <Zap className="h-4 w-4 fill-current" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-white">CompressIt</span>
              <span className="ml-2 hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400 sm:inline-block">
                TikTok Studio Suite
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2.5">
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
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium md:inline-flex ${
                capabilities.webCodecs
                  ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Cpu className="h-3 w-3" />
              {capabilities.webCodecs
                ? `GPU WebCodecs (${capabilities.hevcHardware ? 'H.264 + HEVC' : 'H.264'})`
                : 'FFmpeg.wasm Engine'}
            </div>

            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 sm:inline-flex">
              <Lock className="h-3 w-3" />
              Local Only
            </div>

            <a
              href="https://github.com/Conan0511/CompressIt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <Github className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          </div>
        </div>
      </header>

      {/* Stepper */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="mx-auto mb-8 flex max-w-md items-center justify-between text-xs font-medium">
          {[
            { num: 1, label: 'Video' },
            { num: 2, label: 'Optimize & Patch' },
            { num: 3, label: 'Download' },
          ].map((step, idx) => {
            const active = stepIndex === step.num;
            const completed = stepIndex > step.num;
            return (
              <div key={step.num} className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                    active
                      ? 'bg-cyan-400 text-zinc-950'
                      : completed
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'bg-zinc-900 text-zinc-500 ring-1 ring-zinc-800'
                  }`}
                >
                  {step.num}
                </span>
                <span
                  className={
                    active
                      ? 'text-white'
                      : completed
                        ? 'text-zinc-300'
                        : 'text-zinc-500'
                  }
                >
                  {step.label}
                </span>
                {idx < 2 && <div className="mx-1 h-px w-6 bg-zinc-800 sm:w-10" />}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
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
            onChangeSettings={setSettings}
            onChangeVideo={handleReset}
            onStart={handleStart}
          />
        )}

        {stage === 'processing' && file && (
          <ProcessingView
            progress={progress}
            filename={file.name}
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

      {/* Footer */}
      <footer className="border-t border-zinc-900 py-6 text-center text-xs text-zinc-500">
        CompressIt · Built with Mediabunny (WebCodecs), FFmpeg.wasm &amp; MIT-licensed OQM MP4
        container patchers · Zero server uploads.
      </footer>
    </div>
  );
}
