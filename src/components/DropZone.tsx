import { ArrowUpRight, MoveHorizontal, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

interface DropZoneProps {
  onSelectFile: (file: File) => void;
  isProbing: boolean;
  error: string | null;
}

/** Interactive 9:16 Before/After clarity preview using a CC0 Public Domain Shinjuku night photo */
function QualityMonitorPreview() {
  const [splitPct, setSplitPct] = useState(50);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const updateFromClientX = (clientX: number) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(10, Math.min(90, pct)));
  };

  return (
    <div className="glass-panel relative flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.09] p-4 sm:p-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/60 to-fuchsia-400/60" />

      {/* Top Monitor Bar */}
      <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          <span className="font-mono text-[11px] font-medium tracking-wider text-zinc-300 uppercase">
            Live Output Preview
          </span>
        </div>
        <span className="font-mono text-[11px] text-zinc-500">Drag to compare</span>
      </div>

      {/* Interactive Comparison Stage — fills full column height on desktop, smooth touch drag on mobile */}
      <div
        ref={frameRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1 || e.pointerType === 'mouse' || e.pointerType === 'touch') {
            if (e.pointerType !== 'mouse' || e.buttons === 1) {
              updateFromClientX(e.clientX);
            } else {
              updateFromClientX(e.clientX);
            }
          }
        }}
        className="relative aspect-[9/13] w-full flex-1 cursor-ew-resize touch-none overflow-hidden rounded-2xl border border-white/10 bg-[#05060b] select-none sm:min-h-[380px] lg:aspect-auto lg:min-h-[520px]"
      >
        {/* RIGHT LAYER: Sharp CompressIt 1080p60 HD Clarity (CC0 Public Domain Photo) */}
        <img
          src="/preview-hd.jpg"
          alt="Shinjuku night street in 1080p HD clarity"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        {/* LEFT LAYER: Clipped Soft 540p 30fps Standard Upload */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <img
            src="/preview-low.jpg"
            alt="Shinjuku night street after heavy compression"
            draggable={false}
            className="h-full w-full object-cover"
          />
        </div>

        {/* Corner Labels */}
        <div className="pointer-events-none absolute top-3 left-3 rounded-full border border-white/10 bg-black/65 px-2.5 py-1 font-mono text-[10px] text-zinc-300 backdrop-blur-md">
          540p · 30fps
        </div>
        <div className="pointer-events-none absolute top-3 right-3 rounded-full border border-cyan-400/40 bg-black/70 px-2.5 py-1 font-mono text-[10px] font-semibold text-cyan-200 backdrop-blur-md">
          1080p · 60fps
        </div>

        {/* Vertical Split Line & Handle */}
        <div
          className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-gradient-to-b from-cyan-300 via-white to-fuchsia-400 shadow-[0_0_16px_rgba(34,211,238,0.8)]"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-zinc-950/90 text-white shadow-xl backdrop-blur-md">
            <MoveHorizontal className="h-4 w-4 text-cyan-300" />
          </div>
        </div>

        {/* Bottom Spec Overlay */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between rounded-xl border border-white/10 bg-black/65 px-3 py-2 font-mono text-[10px] backdrop-blur-md">
          <span className="text-zinc-400">TikTok Default</span>
          <span className="font-semibold text-cyan-300">Ultra Max · HD Clarity</span>
        </div>
      </div>

      {/* Bottom Compact Spec Strip */}
      <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] sm:mt-4">
        <div className="rounded-xl border border-white/[0.06] bg-black/35 px-2 py-2 text-center">
          <div className="text-white">1080×1920</div>
          <div className="text-[10px] text-zinc-500">Auto scale</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-black/35 px-2 py-2 text-center">
          <div className="text-cyan-300">60 FPS</div>
          <div className="text-[10px] text-zinc-500">Boost ready</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-black/35 px-2 py-2 text-center">
          <div className="text-fuchsia-300">Silent-Tail</div>
          <div className="text-[10px] text-zinc-500">MP4 patch</div>
        </div>
      </div>
    </div>
  );
}

export function DropZone({ onSelectFile, isProbing, error }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onSelectFile(files[0]);
  };

  return (
    <div className="grid w-full flex-1 items-stretch gap-5 lg:min-h-[calc(100vh-128px)] lg:grid-cols-12 lg:gap-7">
      {/* Left Column: Hero + Full-Height Studio Dropzone */}
      <div className="flex flex-col justify-between gap-5 lg:col-span-7 lg:gap-6">
        <div className="space-y-2 text-center lg:text-left">
          <h1 className="font-display text-3xl leading-[1.06] font-bold tracking-tight text-white sm:text-5xl xl:text-6xl">
            Best quality for{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 bg-clip-text text-transparent">
              TikTok.
            </span>
          </h1>
          <p className="text-xs text-zinc-400 sm:text-sm lg:text-base">
            1080p60 · HD clarity · HDR safe · Free
          </p>
        </div>

        {/* Full-Height Studio Dropzone */}
        <div className="relative flex flex-1 flex-col">
          <div
            className={`pointer-events-none absolute -inset-[1px] rounded-[28px] bg-gradient-to-r from-cyan-400/45 via-sky-500/15 to-fuchsia-500/45 blur-sm transition-opacity duration-300 ${
              dragging ? 'opacity-100' : 'opacity-25'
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
            className={`glass-panel group relative flex min-h-[260px] flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[26px] border px-6 py-10 text-center transition-all duration-300 sm:min-h-[360px] sm:px-10 sm:py-14 ${
              dragging
                ? 'scale-[1.006] border-cyan-400/80 bg-cyan-500/[0.08]'
                : 'border-white/[0.09] hover:border-cyan-400/45'
            } ${isProbing ? 'pointer-events-none opacity-75' : ''}`}
          >
            {/* Corner Compression Brackets */}
            <span className="pointer-events-none absolute top-4 left-4 h-5 w-5 rounded-tl-md border-t-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:top-5 group-hover:left-5 group-hover:border-cyan-300 sm:top-5 sm:left-5" />
            <span className="pointer-events-none absolute top-4 right-4 h-5 w-5 rounded-tr-md border-t-2 border-r-2 border-fuchsia-400/40 transition-all duration-300 group-hover:top-5 group-hover:right-5 group-hover:border-fuchsia-300 sm:top-5 sm:right-5" />
            <span className="pointer-events-none absolute bottom-4 left-4 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:bottom-5 group-hover:left-5 group-hover:border-cyan-300 sm:bottom-5 sm:left-5" />
            <span className="pointer-events-none absolute right-4 bottom-4 h-5 w-5 rounded-br-md border-r-2 border-b-2 border-fuchsia-400/40 transition-all duration-300 group-hover:right-5 group-hover:bottom-5 group-hover:border-fuchsia-300 sm:right-5 sm:bottom-5" />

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

            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] text-cyan-300 shadow-[0_0_48px_-10px_rgba(34,211,238,0.45)] transition-transform duration-300 group-hover:scale-105 sm:h-20 sm:w-20">
              {isProbing ? (
                <div className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent sm:h-8 sm:w-8" />
              ) : (
                <Upload className="h-7 w-7 sm:h-8 sm:w-8" />
              )}
            </div>

            <p className="font-display text-xl font-semibold tracking-tight text-white sm:text-3xl">
              {isProbing ? 'Reading video…' : 'Drop a video here'}
            </p>
            <p className="mt-1.5 font-mono text-xs text-zinc-500">MP4 · MOV · MKV · WebM</p>

            <div className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-white/10 transition duration-200 group-hover:bg-cyan-300 sm:mt-8 sm:px-7 sm:py-3">
              <span>Select Video</span>
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}
      </div>

      {/* Right Column: Full-Height Interactive Comparison Monitor */}
      <div className="lg:col-span-5">
        <QualityMonitorPreview />
      </div>
    </div>
  );
}
