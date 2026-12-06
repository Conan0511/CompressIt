import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatBytes, formatMbps, resolveSourceBitrateBps } from '../lib/planner';
import type { ProcessResult } from '../lib/types';

interface ResultViewProps {
  result: ProcessResult;
  originalPreviewUrl: string;
  onReconfigure: () => void;
  onReset: () => void;
}

export function ResultView({
  result,
  originalPreviewUrl,
  onReconfigure,
  onReset,
}: ResultViewProps) {
  const [outputUrl, setOutputUrl] = useState<string>('');
  const [activePreview, setActivePreview] = useState<'optimized' | 'original'>('optimized');
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(result.blob);
    setOutputUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result.blob]);

  const handleDownload = () => {
    if (!outputUrl) return;
    const a = document.createElement('a');
    a.href = outputUrl;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const origBitrate = resolveSourceBitrateBps(result.originalMeta);
  const outBitrate = result.outputMeta ? resolveSourceBitrateBps(result.outputMeta) : 0;
  const saved = result.sizeDeltaBytes <= 0;

  return (
    <div className="grid w-full flex-1 items-start gap-5 lg:min-h-[calc(100vh-128px)] lg:grid-cols-12 lg:gap-7">
      {/* Left Column: Large Cinema Comparison Monitor */}
      <div className="glass-panel flex flex-col space-y-3.5 rounded-3xl border border-white/[0.08] p-4 sm:p-5 lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <h3 className="font-display text-sm font-semibold text-white">Playback Preview</h3>
          </div>
          <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActivePreview('optimized')}
              className={`min-h-[32px] rounded-full px-3.5 py-1 font-medium transition sm:px-4 ${
                activePreview === 'optimized'
                  ? 'bg-cyan-400/20 text-cyan-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Optimized
            </button>
            <button
              type="button"
              onClick={() => setActivePreview('original')}
              className={`min-h-[32px] rounded-full px-3.5 py-1 font-medium transition sm:px-4 ${
                activePreview === 'original'
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Original
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black">
          <video
            key={activePreview}
            src={activePreview === 'optimized' ? outputUrl : originalPreviewUrl}
            controls
            playsInline
            className="mx-auto max-h-[300px] w-full object-contain sm:max-h-[440px] lg:max-h-[calc(100vh-230px)]"
          />
        </div>
      </div>

      {/* Right Column: Download, Metrics, Tips & Details */}
      <div className="space-y-5 lg:col-span-5">
        {/* Export Action Card */}
        <div className="glass-panel relative overflow-hidden rounded-3xl border border-emerald-400/25 p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/75 to-transparent" />

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-400/15 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-medium text-emerald-300">
                Ready · {(result.elapsedMs / 1000).toFixed(1)}s
              </div>
              <h2 className="font-display truncate text-base font-bold text-white">
                {result.filename}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-cyan-300 via-sky-300 to-emerald-300 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.99]"
          >
            <Download className="h-4 w-4" />
            Download Video
          </button>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onReconfigure}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/25"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Settings
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Video
            </button>
          </div>
        </div>

        {/* 2x2 Crisp Metric Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="glass-panel rounded-2xl border border-white/[0.07] p-4">
            <div className="text-[11px] text-zinc-500">Size</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-base font-bold text-white">
                {formatBytes(result.blob.size)}
              </span>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  saved ? 'text-emerald-300' : 'text-cyan-200'
                }`}
              >
                {result.sizeDeltaPercent > 0 ? '+' : ''}
                {result.sizeDeltaPercent.toFixed(1)}%
              </span>
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
              was {formatBytes(result.originalMeta.size)}
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-white/[0.07] p-4">
            <div className="text-[11px] text-zinc-500">Resolution</div>
            <div className="mt-1 font-mono text-base font-bold text-white">
              {result.outputMeta
                ? `${result.outputMeta.width}×${result.outputMeta.height}`
                : `${result.originalMeta.width}×${result.originalMeta.height}`}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-cyan-300">
              {result.outputMeta?.fps
                ? `${result.outputMeta.fps} fps`
                : result.originalMeta.fps
                  ? `${result.originalMeta.fps} fps`
                  : '—'}
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-white/[0.07] p-4">
            <div className="text-[11px] text-zinc-500">Bitrate</div>
            <div className="mt-1 font-mono text-base font-bold text-white">
              {outBitrate > 0 ? formatMbps(outBitrate) : '—'}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
              was {origBitrate > 0 ? formatMbps(origBitrate) : '—'}
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-white/[0.07] p-4">
            <div className="text-[11px] text-zinc-500">Engine</div>
            <div className="font-display mt-1 text-base font-bold capitalize text-white">
              {result.engineUsed}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
              {result.keptOriginalVideo ? 'Lossless copy' : result.codecUsed}
            </div>
          </div>
        </div>

        {/* Concise Upload Tips */}
        <div className="glass-panel rounded-3xl border border-white/[0.08] p-5">
          <h3 className="font-display text-sm font-semibold text-white">Upload Tips</h3>
          <ul className="mt-3 space-y-2 text-xs text-zinc-300">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
              <span>
                Upload via <strong className="text-white">TikTok Web</strong> (desktop mode).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
              <span>Skip TikTok in-app trimming, filters, and music.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
              <span>Check audio sync in the preview before posting.</span>
            </li>
          </ul>
        </div>

        {/* Collapsible Technical Verification Details */}
        <div className="glass-panel rounded-3xl border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-4 text-left"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Verification details ({result.checks.length})
            </span>
            {showDetails ? (
              <ChevronUp className="h-4 w-4 text-zinc-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-500" />
            )}
          </button>

          {showDetails && (
            <div className="space-y-2 border-t border-white/[0.07] p-4">
              {result.checks.map((check, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-xl bg-white/[0.025] p-2.5 text-xs"
                >
                  {check.warn ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <CheckCircle2
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        check.ok ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    />
                  )}
                  <div>
                    <div className="font-medium text-zinc-200">{check.name}</div>
                    <div className="text-[11px] text-zinc-400">{check.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
