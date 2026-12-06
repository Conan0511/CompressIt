import { ArrowRight, MoveHorizontal, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface DropZoneProps {
  onSelectFile: (file: File) => void;
  isProbing: boolean;
  error: string | null;
  revealed?: boolean;
}

const HIGHLIGHTS = [
  {
    title: '1080p Clarity',
    detail: 'Upscales and sharpens soft footage cleanly',
  },
  {
    title: '60 FPS Motion',
    detail: 'Upgrades 24/30fps clips into smooth playback',
  },
  {
    title: 'Bitrate Safe',
    detail: 'Silent-Tail MP4 patch keeps TikTok uploads crisp',
  },
];

/** Frameless interactive Before/After showcase with smooth opening auto-sweep */
function QualityShowcase({ revealed }: { revealed: boolean }) {
  const [splitPct, setSplitPct] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);

  // Smoothly sweep the divider once after reveal so the user sees the quality boost come alive
  useEffect(() => {
    if (!revealed || userInteracted) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    let startTime = 0;
    const delayTimer = window.setTimeout(() => {
      const durationMs = 3400;
      const tick = (now: number) => {
        if (!startTime) startTime = now;
        const t = Math.min(1, (now - startTime) / durationMs);
        // Smooth full sine wave: 50 -> 72 -> 28 -> 50
        const eased = Math.sin(t * Math.PI * 2) * (1 - t * 0.15);
        setSplitPct(50 + eased * 22);
        if (t < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          setSplitPct(50);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, 650);

    return () => {
      window.clearTimeout(delayTimer);
      window.cancelAnimationFrame(rafId);
    };
  }, [revealed, userInteracted]);

  const updateFromClientX = (clientX: number) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(8, Math.min(92, pct)));
  };

  return (
    <div
      ref={frameRef}
      onPointerDown={(e) => {
        setUserInteracted(true);
        setIsDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && !isDragging) {
          // Subtle hover-tracking makes desktop comparison effortless
          setUserInteracted(true);
          updateFromClientX(e.clientX);
        } else if (isDragging) {
          updateFromClientX(e.clientX);
        }
      }}
      onPointerUp={() => setIsDragging(false)}
      onPointerCancel={() => setIsDragging(false)}
      className="group relative aspect-[4/5] w-full cursor-ew-resize touch-none overflow-hidden rounded-[28px] bg-[#0a0c12] shadow-[0_32px_90px_-32px_rgba(0,0,0,0.9)] ring-1 ring-white/[0.08] select-none sm:aspect-[16/11] lg:aspect-auto lg:h-[calc(100vh-118px)] lg:min-h-[540px]"
    >
      {/* RIGHT LAYER: Crisp 1080p60 HD Clarity (CC0 Public Domain Shinjuku Photo) */}
      <img
        src="/preview-hd.jpg"
        alt="Shinjuku street in 1080p HD clarity"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.015]"
      />

      {/* LEFT LAYER: Soft heavily compressed preview */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
      >
        <img
          src="/preview-low.jpg"
          alt="Shinjuku street with heavy standard compression"
          draggable={false}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.015]"
        />
      </div>

      {/* Subtle top/bottom edge vignette so labels stay effortlessly legible */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/45 to-transparent" />

      {/* Minimal, readable corner labels (zero cluttered spec tiles) */}
      <span className="pointer-events-none absolute top-5 left-5 text-xs font-medium tracking-wide text-white/80 drop-shadow">
        Before
      </span>
      <span className="pointer-events-none absolute top-5 right-5 text-xs font-semibold tracking-wide text-cyan-200 drop-shadow">
        QualityMax · 1080p60
      </span>

      {/* Interactive Split Line & Animated Handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-white/85 shadow-[0_0_20px_rgba(34,211,238,0.65)]"
        style={{ left: `${splitPct}%` }}
      >
        <div
          className={`absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/35 bg-[#07080c]/85 text-white shadow-2xl backdrop-blur-md transition-transform duration-200 ${
            isDragging ? 'scale-110 border-cyan-300' : 'handle-pulse group-hover:scale-105'
          }`}
        >
          <MoveHorizontal className="h-4 w-4 text-cyan-300" />
        </div>
      </div>

      {/* Quiet bottom hint that fades out once user interacts */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-5 flex justify-center transition-opacity duration-500 ${
          userInteracted ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <span className="rounded-full bg-black/45 px-3.5 py-1.5 text-xs text-white/80 backdrop-blur-md">
          Drag or hover to compare
        </span>
      </div>
    </div>
  );
}

export function DropZone({
  onSelectFile,
  isProbing,
  error,
  revealed = true,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onSelectFile(files[0]);
  };

  return (
    <div
      className={`grid w-full flex-1 items-center gap-10 lg:min-h-[calc(100vh-118px)] lg:grid-cols-12 lg:gap-12 ${
        revealed ? 'reveal-ready' : ''
      }`}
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

      {/* Left Column: Clean Editorial Hero + Compact Upload CTA (no giant drop tile) */}
      <div className="flex flex-col justify-center py-4 lg:col-span-5 lg:py-0">
        <h1 className="reveal-item delay-1 font-display text-4xl leading-[1.04] font-bold tracking-tight text-white sm:text-5xl xl:text-[64px]">
          Best quality
          <br />
          <span className="text-cyan-400">for TikTok.</span>
        </h1>

        <p className="reveal-item delay-2 mt-5 max-w-md text-base leading-relaxed text-zinc-400 sm:text-lg">
          Sharper 1080p clarity, smooth 60fps motion, and lossless MP4 framing — right in your
          browser.
        </p>

        {/* Compact Primary Action Row — replaces the oversized drop box */}
        <div className="reveal-item delay-3 mt-8 flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={isProbing}
            onClick={() => inputRef.current?.click()}
            className="btn-sheen group inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-3 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-zinc-950 shadow-[0_14px_40px_-14px_rgba(34,211,238,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-cyan-300 active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-70"
          >
            {isProbing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-900 border-t-transparent" />
                <span>Reading video…</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5" />
                <span>Upload video</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </>
            )}
          </button>

          <span className="text-sm text-zinc-500">or drop a file anywhere</span>
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Clean Hairline Spec Rows — high readability, zero boxed AI tiles */}
        <div className="reveal-item delay-4 mt-12 divide-y divide-white/[0.08] border-t border-white/[0.08]">
          {HIGHLIGHTS.map((item) => (
            <div
              key={item.title}
              className="group flex flex-col gap-0.5 py-4 transition-colors duration-200 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
            >
              <span className="font-display text-sm font-semibold text-zinc-100 transition-colors duration-200 group-hover:text-cyan-300">
                {item.title}
              </span>
              <span className="text-sm text-zinc-400">{item.detail}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Column: Full-Height Frameless Before/After Photo Showcase */}
      <div className="reveal-media lg:col-span-7">
        <QualityShowcase revealed={revealed} />
      </div>
    </div>
  );
}
