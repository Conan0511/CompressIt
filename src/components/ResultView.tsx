import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  RotateCcw,
  SlidersHorizontal,
  Upload,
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
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Success Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Render Complete · {(result.elapsedMs / 1000).toFixed(1)}s
            </div>
            <h2 className="text-lg font-bold text-white">{result.filename}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110"
          >
            <Download className="h-4 w-4" />
            Download Video
          </button>
          <button
            type="button"
            onClick={onReconfigure}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Adjust Settings
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Video
          </button>
        </div>
      </div>

      {/* Before vs After Metrics */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="text-xs text-zinc-400">File Size</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-lg font-bold text-white">{formatBytes(result.blob.size)}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                saved ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {result.sizeDeltaPercent > 0 ? '+' : ''}
              {result.sizeDeltaPercent.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            Was {formatBytes(result.originalMeta.size)}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="text-xs text-zinc-400">Resolution &amp; FPS</div>
          <div className="mt-1 text-lg font-bold text-white">
            {result.outputMeta
              ? `${result.outputMeta.width}×${result.outputMeta.height}`
              : `${result.originalMeta.width}×${result.originalMeta.height}`}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            {result.outputMeta?.fps
              ? `${result.outputMeta.fps} fps`
              : result.originalMeta.fps
                ? `${result.originalMeta.fps} fps (source)`
                : 'FPS preserved'}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="text-xs text-zinc-400">Bitrate</div>
          <div className="mt-1 text-lg font-bold text-white">
            {outBitrate > 0 ? formatMbps(outBitrate) : '—'}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            Was {origBitrate > 0 ? formatMbps(origBitrate) : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="text-xs text-zinc-400">Engine &amp; Codec</div>
          <div className="mt-1 text-lg font-bold capitalize text-white">{result.engineUsed}</div>
          <div className="mt-1 truncate text-[11px] text-zinc-500">
            {result.keptOriginalVideo ? 'Lossless video copy' : result.codecUsed}
          </div>
        </div>
      </div>

      {/* Preview + Checks / Checklist */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Video Comparison Player */}
        <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Local Playback Check</h3>
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActivePreview('optimized')}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  activePreview === 'optimized'
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Optimized
              </button>
              <button
                type="button"
                onClick={() => setActivePreview('original')}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  activePreview === 'original'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Original
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
            <video
              key={activePreview}
              src={activePreview === 'optimized' ? outputUrl : originalPreviewUrl}
              controls
              playsInline
              className="mx-auto max-h-96 w-full object-contain"
            />
          </div>

          {result.patchNotes.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs text-zinc-300">
              {result.patchNotes.map((note, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>{note}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Verification Checks & TikTok Upload Reminder */}
        <div className="space-y-4 lg:col-span-5">
          {/* Integrity Checks */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">Verification Checks</h3>
            {result.patchApplied.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {result.patchApplied.map((p) => (
                  <span
                    key={p}
                    className="rounded-md border border-fuchsia-500/30 bg-fuchsia-500/10 px-2 py-0.5 font-mono text-[11px] text-fuchsia-200"
                  >
                    {p}
                  </span>
                ))}
              </div>
            )}

            <ul className="mt-3 space-y-2">
              {result.checks.map((check, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-2.5 text-xs"
                >
                  {check.warn ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  ) : (
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        check.ok ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    />
                  )}
                  <div>
                    <div className="font-medium text-zinc-100">{check.name}</div>
                    <div className="text-[11px] text-zinc-400">{check.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* TikTok Upload Checklist */}
          <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/5 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Upload className="h-3.5 w-3.5" />
              Before Uploading to TikTok
            </div>
            <ul className="mt-3 space-y-2 text-xs text-zinc-300">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>
                  Upload via <strong className="text-white">TikTok Web / TikTok Studio</strong>{' '}
                  (desktop mode enabled) so the mobile app doesn&apos;t re-encode your file before
                  upload.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>
                  Do <strong className="text-white">not</strong> trim, crop, add filters, or attach
                  in-app music inside TikTok — that triggers a fresh server transcode.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                <span>
                  Verify audio sync and loop behavior in the local preview player above first.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
