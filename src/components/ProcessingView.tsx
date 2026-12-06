import { XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProgressUpdate } from '../lib/types';
import { BrandLogo } from './BrandLogo';

interface ProcessingViewProps {
  progress: ProgressUpdate;
  filename: string;
  isCloud?: boolean;
  onCancel: () => void;
}

export function ProcessingView({
  progress,
  filename,
  isCloud = false,
  onCancel,
}: ProcessingViewProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;

  return (
    <div className="mx-auto my-auto w-full max-w-xl">
      <div className="glass-panel relative overflow-hidden rounded-3xl border border-white/10 p-8 sm:p-10">
        <div className="shimmer-bar absolute inset-x-0 top-0 h-[2px]" />

        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-cyan-200 uppercase">
            <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-300" />
            {isCloud ? 'Cloud GPU' : 'Local'}
          </div>
          <span className="font-mono text-xs text-zinc-400">
            {mins}:{String(secs).padStart(2, '0')}
          </span>
        </div>

        <div className="mt-7 flex items-center gap-5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <div className="absolute -inset-2 rounded-2xl bg-cyan-400/20 blur-xl" />
            <BrandLogo looping className="relative h-14 w-14" />
          </div>

          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
              {progress.message}
            </h2>
            <p className="mt-1 truncate font-mono text-xs text-zinc-400">
              {progress.detail || filename}
            </p>
          </div>
        </div>

        <div className="mt-7">
          <div className="mb-2 flex items-center justify-end">
            <span className="font-mono text-sm font-semibold text-cyan-300">
              {progress.progress}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/60 p-0.5 ring-1 ring-white/10">
            <div
              className="shimmer-bar h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(5, Math.min(100, progress.progress))}%` }}
            />
          </div>
        </div>

        <div className="mt-7 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-400/50 hover:bg-red-500/10 hover:text-red-200"
          >
            <XCircle className="h-3.5 w-3.5" />
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
