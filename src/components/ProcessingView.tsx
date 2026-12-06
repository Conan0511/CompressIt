import { Check, X } from 'lucide-react';
import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import type { ProgressUpdate } from '../lib/types';

interface ProcessingViewProps {
  progress: ProgressUpdate;
  filename: string;
  isCloud?: boolean;
  onCancel: () => void;
}

interface BurstStar {
  id: number;
  bx: string;
  by: string;
  color: string;
  size: number;
}

const IDLE_LINES = [
  'Polishing every pixel ✨',
  'Making motion silky smooth~',
  'Sharpening the fine details',
  'Keeping your colors crisp',
  'Getting it TikTok ready!',
];

const TAP_LINES = [
  'Hehe, that tickles! ✨',
  'Turbo sparkle mode!',
  'Extra crispiness added!',
  'Maxi is on it! ★',
  'Boop! Speeding up~',
];

const BURST_VECTORS = [
  { bx: '-62px', by: '-44px', color: '#22d3ee', size: 14 },
  { bx: '64px', by: '-48px', color: '#e879f9', size: 15 },
  { bx: '-76px', by: '4px', color: '#38bdf8', size: 11 },
  { bx: '78px', by: '8px', color: '#f472b6', size: 12 },
  { bx: '-26px', by: '-74px', color: '#a5f3fc', size: 12 },
  { bx: '28px', by: '-72px', color: '#f0abfc', size: 13 },
];

const RISING_SPARKLES = [
  { left: '47%', delay: '0s', drift: '-14px', color: '#22d3ee', size: 12 },
  { left: '52%', delay: '0.55s', drift: '16px', color: '#e879f9', size: 14 },
  { left: '49%', delay: '1.15s', drift: '-8px', color: '#67e8f9', size: 10 },
  { left: '54%', delay: '1.7s', drift: '12px', color: '#f0abfc', size: 11 },
  { left: '50%', delay: '2.1s', drift: '4px', color: '#ffffff', size: 9 },
];

/** Filmstrip ribbon rendered twice in lockstep: dull/blurry on the left, crisp HD on the right */
function FilmstripTrack({ enhanced }: { enhanced: boolean }) {
  const frames = useMemo(() => Array.from({ length: 16 }, (_, i) => i), []);

  return (
    <div className="film-conveyor flex w-[200%] items-center gap-3 px-1.5">
      {frames.map((idx) => (
        <div
          key={idx}
          className={`relative flex h-20 w-28 shrink-0 flex-col justify-between overflow-hidden rounded-xl border px-2 py-1.5 sm:h-24 sm:w-32 ${
            enhanced
              ? 'border-cyan-400/40 bg-gradient-to-br from-cyan-500/20 via-sky-500/15 to-fuchsia-500/20 shadow-[0_0_24px_-8px_rgba(34,211,238,0.55)]'
              : 'border-white/[0.06] bg-white/[0.025] opacity-50'
          }`}
        >
          {/* Top film sprocket holes */}
          <div className="flex justify-between px-0.5">
            {[0, 1, 2, 3].map((h) => (
              <span
                key={h}
                className={`h-1 w-2.5 rounded-full ${
                  enhanced ? 'bg-cyan-300/45' : 'bg-white/10'
                }`}
              />
            ))}
          </div>

          {/* Inner frame content: blurry gray blobs before beam -> crisp glowing frame after beam */}
          <div
            className={`relative mx-0.5 my-1 flex flex-1 items-center justify-center overflow-hidden rounded-md ${
              enhanced
                ? 'bg-[#090d16]/85 ring-1 ring-cyan-300/30'
                : 'bg-zinc-900/80 blur-[1.5px]'
            }`}
          >
            {enhanced ? (
              <>
                <div
                  className="absolute inset-0 opacity-60"
                  style={{
                    background:
                      idx % 2 === 0
                        ? 'radial-gradient(circle at 28% 35%, rgba(34,211,238,0.45), transparent 65%), radial-gradient(circle at 78% 70%, rgba(232,121,249,0.4), transparent 60%)'
                        : 'radial-gradient(circle at 70% 30%, rgba(56,189,248,0.45), transparent 65%), radial-gradient(circle at 25% 75%, rgba(232,121,249,0.35), transparent 60%)',
                  }}
                />
                <svg viewBox="0 0 24 24" className="relative h-4 w-4 text-cyan-200" fill="currentColor">
                  <path d="M8.5 6.5L17.5 12L8.5 17.5V6.5Z" />
                </svg>
                <span className="absolute top-1 right-1 text-[8px] font-bold tracking-wider text-cyan-200">
                  HD
                </span>
              </>
            ) : (
              <div className="flex w-full items-center justify-center gap-1.5 px-2">
                <span className="h-3 w-3 rounded-full bg-zinc-700/80" />
                <span className="h-2 flex-1 rounded bg-zinc-700/70" />
              </div>
            )}
          </div>

          {/* Bottom film sprocket holes */}
          <div className="flex justify-between px-0.5">
            {[0, 1, 2, 3].map((h) => (
              <span
                key={h}
                className={`h-1 w-2.5 rounded-full ${
                  enhanced ? 'bg-fuchsia-300/40' : 'bg-white/10'
                }`}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Cute bespoke "Maxi" mascot inspired by the QualityMax logo */
function MaxiMascot({ happy, jumpKey }: { happy: boolean; jumpKey: number }) {
  return (
    <div key={jumpKey} className={jumpKey > 0 ? 'mascot-jump' : ''}>
      <svg
        viewBox="0 0 180 170"
        className="h-40 w-44 drop-shadow-[0_18px_36px_rgba(34,211,238,0.28)] sm:h-44 sm:w-48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="maxi-shell" x1="36" y1="38" x2="144" y2="144" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#818cf8" />
          </linearGradient>
          <linearGradient id="maxi-screen" x1="48" y1="54" x2="132" y2="132" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#131929" />
            <stop offset="100%" stopColor="#090b12" />
          </linearGradient>
          <linearGradient id="maxi-spark" x1="82" y1="6" x2="104" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f0abfc" />
            <stop offset="100%" stopColor="#e879f9" />
          </linearGradient>
          <linearGradient id="wand-tip" x1="142" y1="62" x2="174" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f0abfc" />
            <stop offset="55%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>

        {/* Bouncing Fuchsia Star Antenna */}
        <g className="mascot-antenna">
          <path
            d="M90 42V26"
            stroke="#67e8f9"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M90 6L93.8 16.2L104 20L93.8 23.8L90 34L86.2 23.8L76 20L86.2 16.2L90 6Z"
            fill="url(#maxi-spark)"
          />
        </g>

        {/* Cute Left Little Arm */}
        <path
          d="M40 98C28 96 22 104 25 112C28 119 37 118 44 112"
          fill="#22d3ee"
          stroke="#67e8f9"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Right Little Arm holding Magic Clarity Wand */}
        <g className="mascot-wand">
          <path
            d="M138 98C149 95 156 101 153 110C150 116 142 115 136 111"
            fill="#22d3ee"
            stroke="#67e8f9"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Wand stick */}
          <path
            d="M148 103L162 81"
            stroke="#e4e4e7"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* Glowing Wand Star */}
          <path
            d="M164 66L166.8 74.2L175 77L166.8 79.8L164 88L161.2 79.8L153 77L161.2 74.2L164 66Z"
            fill="url(#wand-tip)"
          />
        </g>

        {/* Cute Stubby Feet */}
        <rect x="64" y="138" width="16" height="11" rx="5.5" fill="#38bdf8" />
        <rect x="100" y="138" width="16" height="11" rx="5.5" fill="#38bdf8" />

        {/* Main Rounded Frame Body (inspired by QualityMax logo) */}
        <rect
          x="38"
          y="42"
          width="104"
          height="100"
          rx="30"
          fill="url(#maxi-shell)"
        />
        {/* Soft glossy highlight on top edge */}
        <path
          d="M58 50H122"
          stroke="white"
          strokeOpacity="0.45"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Dark Inner Face Screen */}
        <rect
          x="48"
          y="54"
          width="84"
          height="76"
          rx="22"
          fill="url(#maxi-screen)"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
        />

        {/* Rosy Cheeks */}
        <ellipse cx="64" cy="102" rx="7.5" ry="4.2" fill="#f472b6" fillOpacity="0.42" />
        <ellipse cx="116" cy="102" rx="7.5" ry="4.2" fill="#f472b6" fillOpacity="0.42" />

        {/* Expressive Eyes: Happy ^ ^ when tapped/nearly done, Blinking glossy eyes otherwise */}
        {happy ? (
          <g stroke="#e0f2fe" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M64 90C67 83 75 83 78 90" />
            <path d="M102 90C105 83 113 83 116 90" />
          </g>
        ) : (
          <g className="mascot-blink">
            <circle cx="71" cy="88" r="7.5" fill="#e0f2fe" />
            <circle cx="73.2" cy="85.8" r="2.6" fill="#090b12" />
            <circle cx="68.8" cy="85.2" r="2" fill="#ffffff" />

            <circle cx="109" cy="88" r="7.5" fill="#e0f2fe" />
            <circle cx="111.2" cy="85.8" r="2.6" fill="#090b12" />
            <circle cx="106.8" cy="85.2" r="2" fill="#ffffff" />
          </g>
        )}

        {/* Cute Smile */}
        {happy ? (
          <path
            d="M82 100C85 108 95 108 98 100Z"
            fill="#f472b6"
            stroke="#fbcfe8"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M82 101C85 105.5 88.5 105.5 90 102C91.5 105.5 95 105.5 98 101"
            stroke="#e0f2fe"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
}

export function ProcessingView({
  progress,
  filename,
  isCloud = false,
  onCancel,
}: ProcessingViewProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [tapCount, setTapCount] = useState(0);
  const [jumpKey, setJumpKey] = useState(0);
  const [isGiggling, setIsGiggling] = useState(false);
  const [speech, setSpeech] = useState(IDLE_LINES[0]);
  const [speechKey, setSpeechKey] = useState(0);
  const [bursts, setBursts] = useState<BurstStar[]>([]);

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, []);

  // Rotate Maxi's cute encouragement messages periodically while processing
  useEffect(() => {
    let idx = 0;
    const id = window.setInterval(() => {
      idx = (idx + 1) % IDLE_LINES.length;
      setSpeech(IDLE_LINES[idx]);
      setSpeechKey((k) => k + 1);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  // Clear temporary giggle state after tap jump
  useEffect(() => {
    if (!isGiggling) return;
    const timer = window.setTimeout(() => setIsGiggling(false), 950);
    return () => window.clearTimeout(timer);
  }, [isGiggling, jumpKey]);

  const handlePokeMaxi = () => {
    const nextTap = tapCount + 1;
    setTapCount(nextTap);
    setJumpKey((k) => k + 1);
    setIsGiggling(true);
    setSpeech(TAP_LINES[(nextTap - 1) % TAP_LINES.length]);
    setSpeechKey((k) => k + 1);

    const now = Date.now();
    const nextBursts = BURST_VECTORS.map((v, i) => ({
      id: now + i,
      ...v,
    }));
    setBursts(nextBursts);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id < now));
    }, 720);
  };

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const clampedPct = Math.max(4, Math.min(100, progress.progress));

  const stageStep =
    progress.stage === 'verifying' || progress.stage === 'done'
      ? 3
      : progress.stage === 'patching'
        ? 2
        : 1;

  const isHappy = isGiggling || progress.progress >= 88;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center py-4 sm:py-8">
      {/* Cute Full-Width Interactive Studio Stage */}
      <div className="relative flex flex-col items-center">
        {/* Soft radial studio stage glow behind Maxi */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 -z-10 h-64 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/12 blur-[90px]" />

        {/* Interactive Stage Canvas */}
        <div
          role="button"
          tabIndex={0}
          onClick={handlePokeMaxi}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handlePokeMaxi();
            }
          }}
          aria-label="Tap Maxi the mascot for a fun animation"
          className="group relative flex h-64 w-full cursor-pointer items-center justify-center overflow-hidden select-none focus:outline-none sm:h-72 lg:h-80"
        >
          {/* Seamless Filmstrip Conveyor (softly faded at left & right edges) */}
          <div
            className="pointer-events-none absolute inset-x-0 top-[56%] -translate-y-1/2"
            style={{
              maskImage:
                'linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)',
            }}
          >
            {/* Left Half: Soft / Unenhanced incoming frames */}
            <div
              className="w-full overflow-hidden"
              style={{ clipPath: 'inset(0 50% 0 0)' }}
            >
              <FilmstripTrack enhanced={false} />
            </div>

            {/* Right Half: Crisp glowing 1080p60 enhanced frames */}
            <div
              className="absolute inset-0 w-full overflow-hidden"
              style={{ clipPath: 'inset(0 0 0 50%)' }}
            >
              <FilmstripTrack enhanced />
            </div>
          </div>

          {/* Center Magic Clarity Scanner Beam */}
          <div className="beam-breathe pointer-events-none absolute inset-y-4 left-1/2 w-24 -translate-x-1/2 bg-gradient-to-b from-cyan-400/0 via-cyan-300/22 to-fuchsia-400/0 blur-xl" />
          <div className="pointer-events-none absolute top-12 bottom-6 left-1/2 w-[1.5px] -translate-x-1/2 bg-gradient-to-b from-transparent via-cyan-300/80 to-transparent" />

          {/* Floating Rising Sparkles from the Clarity Beam */}
          {RISING_SPARKLES.map((s, idx) => (
            <svg
              key={idx}
              viewBox="0 0 24 24"
              className="sparkle-rise pointer-events-none absolute top-[54%]"
              style={
                {
                  left: s.left,
                  width: s.size,
                  height: s.size,
                  animationDelay: s.delay,
                  '--drift-x': s.drift,
                } as CSSProperties
              }
              fill={s.color}
            >
              <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
            </svg>
          ))}

          {/* Speech Bubble above Maxi */}
          <div
            key={speechKey}
            className="bubble-pop pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/12 bg-[#0e111a]/90 px-4 py-1.5 text-xs font-medium text-cyan-100 shadow-lg backdrop-blur-md sm:top-3 sm:text-sm"
          >
            {speech}
          </div>

          {/* Maxi Mascot floating right over the filmstrip */}
          <div className="relative z-10 flex flex-col items-center pt-5">
            <div className="mascot-float transition-transform duration-300 group-hover:scale-105">
              <MaxiMascot happy={isHappy} jumpKey={jumpKey} />
            </div>
            {/* Soft breathing floor shadow */}
            <div className="mascot-shadow -mt-3 h-3 w-24 rounded-full bg-cyan-400/35 blur-md" />

            {/* Tap Burst Star Particles */}
            {bursts.map((b) => (
              <svg
                key={b.id}
                viewBox="0 0 24 24"
                className="burst-pop pointer-events-none absolute top-1/2 left-1/2 -mt-2 -ml-2"
                style={
                  {
                    width: b.size,
                    height: b.size,
                    '--bx': b.bx,
                    '--by': b.by,
                  } as CSSProperties
                }
                fill={b.color}
              >
                <path d="M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2L12 1Z" />
              </svg>
            ))}
          </div>
        </div>

        {/* Clean Wide Status & Progress Section */}
        <div className="mt-6 w-full max-w-2xl space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {progress.message}
              </h2>
              <p className="mt-1 truncate text-sm text-zinc-400">
                {progress.detail || filename}
              </p>
            </div>
            <span className="font-display shrink-0 text-3xl font-bold tracking-tight text-cyan-300 tabular-nums sm:text-4xl">
              {progress.progress}%
            </span>
          </div>

          {/* Smooth Progress Bar with Glowing Leading Comet */}
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="shimmer-bar relative h-full rounded-full transition-[width] duration-300 ease-out"
              style={{ width: `${clampedPct}%` }}
            >
              <span className="absolute top-1/2 right-0 h-3.5 w-3.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_16px_4px_rgba(34,211,238,0.85)]" />
            </div>
          </div>

          {/* Live 3-Step Horizontal Timeline */}
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            {[
              { num: 1, label: 'Enhance & 60fps' },
              { num: 2, label: 'TikTok MP4 Patch' },
              { num: 3, label: 'Quality Check' },
            ].map((step) => {
              const done = stageStep > step.num;
              const active = stageStep === step.num;
              return (
                <div key={step.num} className="flex items-center gap-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-all duration-300 ${
                      done
                        ? 'bg-emerald-400/20 text-emerald-300'
                        : active
                          ? 'bg-cyan-400 text-zinc-950 shadow-[0_0_14px_rgba(34,211,238,0.65)]'
                          : 'bg-white/[0.06] text-zinc-500'
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" /> : step.num}
                  </span>
                  <span
                    className={`transition-colors duration-300 ${
                      done
                        ? 'text-emerald-300/90'
                        : active
                          ? 'font-medium text-white'
                          : 'text-zinc-500'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Quiet Footer Row: Engine, Timer, Interactive Hint, Cancel */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5 text-sm text-zinc-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 text-zinc-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
                </span>
                {isCloud ? 'Cloud GPU' : 'Local'}
              </span>
              <span className="text-zinc-700">·</span>
              <span className="font-mono text-zinc-400 tabular-nums">
                {mins}:{String(secs).padStart(2, '0')}
              </span>
              <span className="text-zinc-700">·</span>
              <span className="text-xs text-zinc-500">
                {tapCount > 0 ? `Sparkle boosts ×${tapCount} ✨` : 'Tap Maxi for a boost ✨'}
              </span>
            </div>

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm text-zinc-400 transition-all duration-200 hover:bg-red-500/10 hover:text-red-200 active:scale-[0.97]"
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
