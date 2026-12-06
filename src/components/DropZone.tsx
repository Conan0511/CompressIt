import { ArrowUpRight, MoveHorizontal, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

interface DropZoneProps {
  onSelectFile: (file: File) => void;
  isProbing: boolean;
  error: string | null;
}

/** Pure-SVG/CSS 9:16 studio preview scene showing soft 540p/30fps vs sharp 1080p60 HD Clarity */
function QualityMonitorPreview() {
  const [splitPct, setSplitPct] = useState(52);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const updateFromClientX = (clientX: number) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(12, Math.min(88, pct)));
  };

  return (
    <div className="glass-panel relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-white/[0.09] p-5 sm:p-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/60 to-fuchsia-400/60" />

      {/* Top Monitor Bar */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          <span className="font-mono text-[11px] font-medium tracking-wider text-zinc-300 uppercase">
            Live Output Preview
          </span>
        </div>
        <span className="font-mono text-[11px] text-zinc-500">Drag to compare</span>
      </div>

      {/* Interactive 9:16 Comparison Stage */}
      <div
        ref={frameRef}
        onPointerMove={(e) => {
          if (e.buttons === 1 || e.pointerType === 'mouse') {
            updateFromClientX(e.clientX);
          }
        }}
        onPointerDown={(e) => updateFromClientX(e.clientX)}
        className="relative mx-auto aspect-[9/14] w-full max-w-[330px] cursor-ew-resize overflow-hidden rounded-2xl border border-white/10 bg-[#05060b] select-none sm:max-w-[360px]"
      >
        {/* RIGHT LAYER: Sharp CompressIt 1080p60 HD Clarity */}
        <div className="absolute inset-0">
          <SceneArtwork crisp />
        </div>

        {/* LEFT LAYER: Clipped Soft 540p 30fps Standard Upload */}
        <div
          className="absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <SceneArtwork crisp={false} />
        </div>

        {/* Corner Labels */}
        <div className="pointer-events-none absolute top-3 left-3 rounded-full border border-white/10 bg-black/65 px-2.5 py-1 font-mono text-[10px] text-zinc-400 backdrop-blur-md">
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
          <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-zinc-950/90 text-white shadow-xl backdrop-blur-md">
            <MoveHorizontal className="h-4 w-4 text-cyan-300" />
          </div>
        </div>

        {/* Subtle Bottom Spec Overlay */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between rounded-xl border border-white/10 bg-black/65 px-3 py-2 font-mono text-[10px] backdrop-blur-md">
          <span className="text-zinc-400">TikTok Default</span>
          <span className="font-semibold text-cyan-300">Ultra Max · HD Clarity</span>
        </div>
      </div>

      {/* Bottom Compact Spec Strip */}
      <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-[11px]">
        <div className="rounded-xl border border-white/[0.06] bg-black/35 px-3 py-2 text-center">
          <div className="text-white">1080×1920</div>
          <div className="text-[10px] text-zinc-500">Auto scale</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-black/35 px-3 py-2 text-center">
          <div className="text-cyan-300">60 FPS</div>
          <div className="text-[10px] text-zinc-500">Boost ready</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-black/35 px-3 py-2 text-center">
          <div className="text-fuchsia-300">Silent-Tail</div>
          <div className="text-[10px] text-zinc-500">MP4 patch</div>
        </div>
      </div>
    </div>
  );
}

function SceneArtwork({ crisp }: { crisp: boolean }) {
  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        filter: crisp
          ? 'contrast(1.08) saturate(1.16)'
          : 'blur(2.4px) contrast(0.84) saturate(0.72) brightness(0.9)',
      }}
    >
      {/* Rich Neon Night-City / Motion Graphic Studio Frame */}
      <svg
        viewBox="0 0 360 560"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={crisp ? 'sky-crisp' : 'sky-soft'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#071326" />
            <stop offset="48%" stopColor="#16123b" />
            <stop offset="100%" stopColor="#260c2d" />
          </linearGradient>
          <radialGradient id={crisp ? 'sun-crisp' : 'sun-soft'} cx="50%" cy="42%" r="42%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#e879f9" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={crisp ? 'beam-crisp' : 'beam-soft'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="50%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#f0abfc" />
          </linearGradient>
        </defs>

        <rect width="360" height="560" fill={`url(#${crisp ? 'sky-crisp' : 'sky-soft'})`} />
        <circle cx="180" cy="230" r="145" fill={`url(#${crisp ? 'sun-crisp' : 'sun-soft'})`} />

        {/* Perspective Horizon Grid */}
        <g stroke="#38bdf8" strokeOpacity="0.22" strokeWidth="1">
          <line x1="0" y1="360" x2="360" y2="360" />
          <line x1="0" y1="395" x2="360" y2="395" />
          <line x1="0" y1="440" x2="360" y2="440" />
          <line x1="0" y1="495" x2="360" y2="495" />
          <line x1="180" y1="320" x2="-40" y2="560" />
          <line x1="180" y1="320" x2="70" y2="560" />
          <line x1="180" y1="320" x2="180" y2="560" />
          <line x1="180" y1="320" x2="290" y2="560" />
          <line x1="180" y1="320" x2="400" y2="560" />
        </g>

        {/* Crisp Geometric Architecture / Edit Subject */}
        <g stroke={`url(#${crisp ? 'beam-crisp' : 'beam-soft'})`} fill="none">
          <polygon points="180,104 282,230 180,356 78,230" strokeWidth="2.5" strokeOpacity="0.9" />
          <polygon points="180,136 254,230 180,324 106,230" strokeWidth="1.5" strokeOpacity="0.65" />
          <circle cx="180" cy="230" r="52" strokeWidth="2.2" />
          <circle cx="180" cy="230" r="92" strokeWidth="1" strokeDasharray="6 6" strokeOpacity="0.55" />
        </g>

        {/* Center High-Contrast Detail Core */}
        <polygon points="168,208 206,230 168,252" fill="#e0f2fe" fillOpacity="0.95" />

        {/* Fine Precision Stars / Particles (tests edge clarity immediately) */}
        <g fill="#cffafe" fillOpacity="0.85">
          <circle cx="54" cy="118" r="1.8" />
          <circle cx="96" cy="84" r="1.4" />
          <circle cx="294" cy="108" r="2" />
          <circle cx="312" cy="166" r="1.5" />
          <circle cx="62" cy="296" r="1.6" />
          <circle cx="298" cy="306" r="1.8" />
          <rect x="44" y="340" width="56" height="2" rx="1" fill="#22d3ee" />
          <rect x="258" y="340" width="58" height="2" rx="1" fill="#e879f9" />
        </g>
      </svg>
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
    <div className="grid w-full items-stretch gap-7 lg:grid-cols-12 lg:gap-8">
      {/* Left Column: Hero + Large Studio Dropzone */}
      <div className="flex flex-col justify-between gap-7 lg:col-span-7">
        <div className="space-y-3">
          <h1 className="font-display text-4xl leading-[1.06] font-bold tracking-tight text-white sm:text-5xl xl:text-6xl">
            Best quality for{' '}
            <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-fuchsia-400 bg-clip-text text-transparent">
              TikTok.
            </span>
          </h1>
          <p className="text-sm text-zinc-400 sm:text-base">
            1080p60 · HD clarity · HDR safe · Free
          </p>
        </div>

        {/* Commanding Full-Height Studio Dropzone */}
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
            className={`glass-panel group relative flex min-h-[360px] flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[26px] border px-8 py-14 text-center transition-all duration-300 sm:min-h-[420px] ${
              dragging
                ? 'scale-[1.008] border-cyan-400/80 bg-cyan-500/[0.08]'
                : 'border-white/[0.09] hover:border-cyan-400/45'
            } ${isProbing ? 'pointer-events-none opacity-75' : ''}`}
          >
            {/* Corner Compression Brackets */}
            <span className="pointer-events-none absolute top-5 left-5 h-5 w-5 rounded-tl-md border-t-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:top-6 group-hover:left-6 group-hover:border-cyan-300" />
            <span className="pointer-events-none absolute top-5 right-5 h-5 w-5 rounded-tr-md border-t-2 border-r-2 border-fuchsia-400/40 transition-all duration-300 group-hover:top-6 group-hover:right-6 group-hover:border-fuchsia-300" />
            <span className="pointer-events-none absolute bottom-5 left-5 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-cyan-400/40 transition-all duration-300 group-hover:bottom-6 group-hover:left-6 group-hover:border-cyan-300" />
            <span className="pointer-events-none absolute right-5 bottom-5 h-5 w-5 rounded-br-md border-r-2 border-b-2 border-fuchsia-400/40 transition-all duration-300 group-hover:right-6 group-hover:bottom-6 group-hover:border-fuchsia-300" />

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

            <div className="mb-6 flex h-18 w-18 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] text-cyan-300 shadow-[0_0_48px_-10px_rgba(34,211,238,0.45)] transition-transform duration-300 group-hover:scale-105">
              {isProbing ? (
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent" />
              ) : (
                <Upload className="h-8 w-8" />
              )}
            </div>

            <p className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {isProbing ? 'Reading video…' : 'Drop a video here'}
            </p>
            <p className="mt-2 font-mono text-xs text-zinc-500">MP4 · MOV · MKV · WebM</p>

            <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-zinc-950 shadow-lg shadow-white/10 transition duration-200 group-hover:bg-cyan-300">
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

      {/* Right Column: Interactive 9:16 Quality Monitor */}
      <div className="lg:col-span-5">
        <QualityMonitorPreview />
      </div>
    </div>
  );
}
