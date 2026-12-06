import { useRef, useState } from 'react';
import { ArrowUpRight, Cpu, Crown, Gauge, ShieldCheck, Upload } from 'lucide-react';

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
    <div className="mx-auto max-w-4xl space-y-12">
      {/* Editorial Hero */}
      <div className="space-y-5 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          100% Local Processing · Zero Uploads · Unlimited Renders
        </div>

        <h1 className="font-display mx-auto max-w-3xl text-4xl leading-[1.08] font-bold tracking-tight text-white sm:text-6xl">
          Razor-sharp{' '}
          <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 bg-clip-text text-transparent">
            1080p60
          </span>{' '}
          exports built for TikTok.
        </h1>

        <p className="mx-auto max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          Drop any clip for one-click <strong className="font-medium text-zinc-200">Ultra Max</strong>{' '}
          quality — lossless video passthrough, automatic 60 FPS boosting, HDR-to-SDR tonemapping,
          and Silent-Tail MP4 patching right in your browser.
        </p>
      </div>

      {/* Precision Studio Dropzone with Corner Brackets */}
      <div className="relative">
        {/* Ambient border halo */}
        <div
          className={`pointer-events-none absolute -inset-[1px] rounded-[26px] bg-gradient-to-r from-cyan-400/50 via-sky-500/20 to-fuchsia-500/50 blur-sm transition-opacity duration-300 ${
            dragging ? 'opacity-100' : 'opacity-30 group-hover:opacity-70'
          }`}
        />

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
          className={`glass-panel group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border px-6 py-14 text-center transition-all duration-300 sm:px-12 sm:py-16 ${
            dragging
              ? 'scale-[1.01] border-cyan-400/80 bg-cyan-500/[0.08]'
              : 'border-white/[0.09] hover:border-cyan-400/45'
          } ${isProbing ? 'pointer-events-none opacity-75' : ''}`}
        >
          {/* Decorative Precision Compression Corner Brackets */}
          <span className="pointer-events-none absolute top-4 left-4 h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:top-5 group-hover:left-5 group-hover:border-cyan-300" />
          <span className="pointer-events-none absolute top-4 right-4 h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-fuchsia-400/40 transition-all duration-300 group-hover:top-5 group-hover:right-5 group-hover:border-fuchsia-300" />
          <span className="pointer-events-none absolute bottom-4 left-4 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:bottom-5 group-hover:left-5 group-hover:border-cyan-300" />
          <span className="pointer-events-none absolute right-4 bottom-4 h-4 w-4 rounded-br-md border-r-2 border-b-2 border-fuchsia-400/40 transition-all duration-300 group-hover:right-5 group-hover:bottom-5 group-hover:border-fuchsia-300" />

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

          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] text-cyan-300 shadow-[0_0_40px_-8px_rgba(34,211,238,0.45)] transition-transform duration-300 group-hover:scale-105">
            {isProbing ? (
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent" />
            ) : (
              <Upload className="h-7 w-7" />
            )}
          </div>

          <p className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {isProbing
              ? 'Analyzing video tracks, FPS & color space…'
              : 'Drop your video here'}
          </p>
          <p className="mt-2 text-sm text-zinc-400">
            MP4, MOV, MKV, or WebM · Instant local track inspection
          </p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-zinc-950 shadow-lg shadow-white/10 transition duration-200 group-hover:bg-cyan-300">
            <span>Browse Video File</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </div>

          {/* Technical Capability Chips */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-zinc-400">
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1">
              1-CLICK ULTRA MAX
            </span>
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1">
              ANY VIDEO → 60 FPS
            </span>
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1">
              HABLE HDR → SDR
            </span>
            <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1">
              SILENT-TAIL MP4
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Sleek 3-Column Bento Highlights */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl border border-white/[0.07] p-5 transition hover:border-white/15">
          <div className="mb-3.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
            <Crown className="h-4 w-4" />
          </div>
          <h3 className="font-display text-sm font-semibold text-white">One-Click Ultra Max</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            No bitrate throttling. Clean 1080p60 SDR clips pass through 100% losslessly; 4K and HDR
            exports render at near-lossless CRF 16.
          </p>
        </div>

        <div className="glass-panel rounded-2xl border border-white/[0.07] p-5 transition hover:border-white/15">
          <div className="mb-3.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-fuchsia-400/25 bg-fuchsia-400/10 text-fuchsia-300">
            <Gauge className="h-4 w-4" />
          </div>
          <h3 className="font-display text-sm font-semibold text-white">Any Video → 60 FPS</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Automatically detects 24/30 fps clips and upgrades them to silky 60.00 fps with Optical
            Flow, Frame Blend, or GPU doubling.
          </p>
        </div>

        <div className="glass-panel rounded-2xl border border-white/[0.07] p-5 transition hover:border-white/15">
          <div className="mb-3.5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <h3 className="font-display text-sm font-semibold text-white">
            Verified &amp; 100% Private
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Runs locally via GPU WebCodecs and FFmpeg.wasm with byte-checked lossless MP4 container
            patching. Zero accounts or daily limits.
          </p>
        </div>
      </div>

      {/* Subtle Tech Trust Strip */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-zinc-400" />
          Hardware WebCodecs + FFmpeg.wasm Fallback
        </span>
        <span>·</span>
        <span>Zero Watermarks</span>
        <span>·</span>
        <span>MIT Open-Source Container Patchers</span>
      </div>
    </div>
  );
}
