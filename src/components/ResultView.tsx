import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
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
    <div className="grid w-full flex-1 items-start gap-8 lg:min-h-[calc(100vh-118px)] lg:grid-cols-12 lg:gap-12">
      {/* Left Column: Clean Frameless Cinema Preview */}
      <div className="space-y-3.5 lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-white">Preview</h3>
          <div className="inline-flex rounded-full bg-white/[0.05] p-1 text-xs ring-1 ring-white/[0.08]">
            <button
              type="button"
              onClick={() => setActivePreview('optimized')}
              className={`min-h-[32px] rounded-full px-4 py-1 font-medium transition-all duration-200 active:scale-[0.97] ${
                activePreview === 'optimized'
                  ? 'bg-cyan-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Optimized
            </button>
            <button
              type="button"
              onClick={() => setActivePreview('original')}
              className={`min-h-[32px] rounded-full px-4 py-1 font-medium transition-all duration-200 active:scale-[0.97] ${
                activePreview === 'original'
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Original
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-[24px] bg-black shadow-[0_24px_70px_-28px_rgba(0,0,0,0.9)] ring-1 ring-white/[0.08]">
          <video
            key={activePreview}
            src={activePreview === 'optimized' ? outputUrl : originalPreviewUrl}
            controls
            playsInline
            className="mx-auto max-h-[320px] w-full object-contain sm:max-h-[460px] lg:max-h-[calc(100vh-220px)]"
          />
        </div>
      </div>

      {/* Right Column: Clean Export Actions & Unified Spec List */}
      <div className="space-y-8 lg:col-span-5">
        <div className="space-y-5">
          <div className="flex items-center gap-3.5">
            <div className="check-pop flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-emerald-300">
                Done in {(result.elapsedMs / 1000).toFixed(1)}s
              </div>
              <h2 className="font-display truncate text-lg font-bold text-white">
                {result.filename}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="btn-sheen group flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-zinc-950 shadow-[0_14px_40px_-14px_rgba(34,211,238,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-cyan-300 active:translate-y-0 active:scale-[0.99]"
          >
            <Download className="h-4 w-4 transition-transform duration-300 group-hover:translate-y-0.5" />
            <span>Download Video</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onReconfigure}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 transition-all duration-200 hover:border-white/25 hover:bg-white/[0.04] hover:text-white active:scale-[0.98]"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Settings
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-sm font-medium text-zinc-300 transition-all duration-200 hover:border-white/25 hover:bg-white/[0.04] hover:text-white active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              New Video
            </button>
          </div>
        </div>

        {/* Single Clean Hairline Summary List (replaces 4 separate metric tiles) */}
        <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          <div className="flex items-baseline justify-between gap-4 py-3.5 text-sm">
            <span className="text-zinc-400">File size</span>
            <div className="text-right font-mono">
              <span className="font-semibold text-white">{formatBytes(result.blob.size)}</span>
              <span
                className={`ml-2 text-xs font-semibold ${
                  saved ? 'text-emerald-300' : 'text-cyan-300'
                }`}
              >
                {result.sizeDeltaPercent > 0 ? '+' : ''}
                {result.sizeDeltaPercent.toFixed(1)}%
              </span>
              <span className="ml-2 text-xs text-zinc-500">
                (was {formatBytes(result.originalMeta.size)})
              </span>
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-3.5 text-sm">
            <span className="text-zinc-400">Resolution &amp; FPS</span>
            <span className="font-mono font-semibold text-white">
              {result.outputMeta
                ? `${result.outputMeta.width}×${result.outputMeta.height}`
                : `${result.originalMeta.width}×${result.originalMeta.height}`}
              <span className="ml-2 text-cyan-300">
                {result.outputMeta?.fps
                  ? `${result.outputMeta.fps} fps`
                  : result.originalMeta.fps
                    ? `${result.originalMeta.fps} fps`
                    : ''}
              </span>
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-3.5 text-sm">
            <span className="text-zinc-400">Bitrate</span>
            <span className="font-mono text-white">
              <strong>{outBitrate > 0 ? formatMbps(outBitrate) : '—'}</strong>
              {origBitrate > 0 && (
                <span className="ml-2 text-xs text-zinc-500">(was {formatMbps(origBitrate)})</span>
              )}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-3.5 text-sm">
            <span className="text-zinc-400">Engine</span>
            <span className="text-white capitalize">
              <strong>{result.engineUsed}</strong>
              <span className="ml-2 font-mono text-xs text-zinc-500">
                {result.keptOriginalVideo ? 'Lossless copy' : result.codecUsed}
              </span>
            </span>
          </div>
        </div>

        {/* Clean Unboxed Upload Tips */}
        <div className="space-y-2.5">
          <h3 className="font-display text-sm font-semibold text-white">For best TikTok quality</h3>
          <ul className="space-y-2 text-sm text-zinc-400">
            <li>
              Upload via <span className="text-zinc-200">TikTok Web</span> on desktop.
            </li>
            <li>Skip TikTok in-app trimming, filters, and music edits.</li>
            <li>Check audio sync in the preview before posting.</li>
          </ul>
        </div>

        {/* Smooth Accordion Verification Details */}
        <div className="border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="flex w-full items-center justify-between py-4 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Verification details ({result.checks.length})
            </span>
            <ChevronDown
              className={`h-4 w-4 text-zinc-500 transition-transform duration-300 ${
                showDetails ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>

          <div className="accordion-content" data-open={showDetails}>
            <div className="accordion-inner">
              <div className="space-y-2.5 pb-4">
                {result.checks.map((check, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-xs">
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
                      <div className="text-zinc-400">{check.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
