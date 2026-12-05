import { Cpu, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProgressUpdate } from '../lib/types';

interface ProcessingViewProps {
  progress: ProgressUpdate;
  filename: string;
  onCancel: () => void;
}

export function ProcessingView({ progress, filename, onCancel }: ProcessingViewProps) {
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
    <div className="mx-auto max-w-2xl">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <Cpu className="h-3.5 w-3.5 animate-pulse" />
            PROCESSING LOCALLY
          </div>
          <span className="font-mono text-xs text-zinc-400">
            Elapsed {mins}:{String(secs).padStart(2, '0')}
          </span>
        </div>

        <h2 className="mt-5 text-xl font-bold text-white">{progress.message}</h2>
        <p className="mt-1 truncate text-xs text-zinc-400">
          {filename}
          {progress.detail ? ` · ${progress.detail}` : ''}
        </p>

        {/* Progress Bar */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="capitalize text-zinc-400">Stage: {progress.stage}</span>
            <span className="font-mono font-semibold text-cyan-300">{progress.progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-950 ring-1 ring-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-400 transition-all duration-300"
              style={{ width: `${Math.max(4, Math.min(100, progress.progress))}%` }}
            />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4 border-t border-zinc-800 pt-5">
          <p className="text-xs text-zinc-500">
            Keep this tab open — all frames stay on your device.
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-red-500/50 hover:text-red-300"
          >
            <XCircle className="h-3.5 w-3.5" />
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
