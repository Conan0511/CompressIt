import { useRef, useState } from 'react';
import { Cpu, Film, ShieldCheck, Sparkles, Upload } from 'lucide-react';

interface DropZoneProps {
  onSelectFile: (file: File) => void;
  isProbing: boolean;
  error: string | null;
}

export function DropZone({ onSelectFile, isProbing, error }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onSelectFile(files[0]);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      {/* Hero */}
      <div className="space-y-4 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-medium tracking-wide text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" />
          100% Client-Side · Zero Uploads · Unlimited Uses
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Optimize videos for{' '}
          <span className="bg-gradient-to-r from-cyan-400 via-sky-300 to-fuchsia-400 bg-clip-text text-transparent">
            TikTok &amp; Web
          </span>{' '}
          at full clarity.
        </h1>
        <p className="mx-auto max-w-2xl text-base text-zinc-400">
          Hardware-accelerated WebCodecs compression with FFmpeg.wasm fallback, automatic HDR → BT.709
          tonemapping, and lossless MP4 container patching — with every encoding parameter visible
          upfront.
        </p>
      </div>

      {/* Drop Area */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !isProbing && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isProbing) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!isProbing) handleFiles(e.dataTransfer.files);
        }}
        className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition-all duration-200 ${
          dragging
            ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_40px_-10px_rgba(34,211,238,0.4)]'
            : 'border-zinc-800 bg-zinc-900/60 hover:border-cyan-500/60 hover:bg-zinc-900'
        } ${isProbing ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mp4,.mov,.mkv,.webm"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-700/80 bg-zinc-950 text-cyan-400 shadow-inner transition-transform duration-200 group-hover:scale-105">
          {isProbing ? (
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
          ) : (
            <Upload className="h-7 w-7" />
          )}
        </div>

        <p className="text-lg font-semibold text-white">
          {isProbing
            ? 'Inspecting video tracks, codecs, and color space…'
            : 'Drop a video here or click to browse'}
        </p>
        <p className="mt-2 text-sm text-zinc-400">
          Supports MP4, MOV, WebM, and MKV · Processed directly on your device
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
          <span className="rounded-md border border-zinc-800 bg-zinc-950/80 px-2.5 py-1">
            Auto 1080p / 4K Cap
          </span>
          <span className="rounded-md border border-zinc-800 bg-zinc-950/80 px-2.5 py-1">
            Any Video → 60 FPS Boost
          </span>
          <span className="rounded-md border border-zinc-800 bg-zinc-950/80 px-2.5 py-1">
            Hable HDR → SDR
          </span>
          <span className="rounded-md border border-zinc-800 bg-zinc-950/80 px-2.5 py-1">
            Silent-Tail &amp; OQM Patch
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Feature Pillars */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <Cpu className="mb-3 h-5 w-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-white">Dual-Engine Pipeline</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Uses GPU-accelerated WebCodecs (Mediabunny) first for speed, with automatic FFmpeg.wasm
            software fallback and a size guard that never bloats small MP4s.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <Film className="mb-3 h-5 w-5 text-fuchsia-400" />
          <h3 className="text-sm font-semibold text-white">TikTok Anti-Lag &amp; HDR Fix</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Automatically flags HDR/BT.2020 clips and offers 7 Mbps VBV-capped H.264 with Hable
            BT.709 tonemapping so uploads never look washed out or stutter.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
          <ShieldCheck className="mb-3 h-5 w-5 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">Transparent &amp; Private</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Inspect exact target bitrate, codec, and container patch steps before running. Zero
            server uploads, zero quotas, and byte-verified lossless MP4 patches.
          </p>
        </div>
      </div>
    </div>
  );
}
