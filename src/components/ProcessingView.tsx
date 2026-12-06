import { X } from 'lucide-react';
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
    <div className="mx-auto my-auto w-full max-w-xl py-12">
      <div className="space-y-8">
        <div className="flex items-center justify-between text-sm text-zinc-400">
          <div className="inline-flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
            </span>
            <span className="font-medium text-zinc-200">
              {isCloud ? 'Cloud GPU Processing' : 'Processing locally'}
            </span>
          </div>
          <span className="font-mono text-zinc-400">
            {mins}:{String(secs).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-5">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <div className="absolute -inset-2 rounded-2xl bg-cyan-400/20 blur-xl" />
            <BrandLogo looping className="relative h-14 w-14" />
          </div>

          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              {progress.message}
            </h2>
            <p className="mt-1 truncate text-sm text-zinc-400">
              {progress.detail || filename}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-2.5 flex items-baseline justify-between">
            <span className="text-xs text-zinc-500">Progress</span>
            <span className="font-mono text-lg font-semibold text-cyan-300">
              {progress.progress}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="shimmer-bar h-full rounded-full transition-[width] duration-300 ease-out"
              style={{ width: `${Math.max(4, Math.min(100, progress.progress))}%` }}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-zinc-400 transition-all duration-200 hover:bg-red-500/10 hover:text-red-200 active:scale-[0.97]"
          >
            <X className="h-4 w-4" />
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
