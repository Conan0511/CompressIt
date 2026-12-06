import { type RefObject, useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface IntroSplashProps {
  /** Ref to the actual top-left header logo icon container so we fly into its exact pixel rect */
  targetLogoRef: RefObject<HTMLDivElement | null>;
  /** Fires the moment the logo begins flying to the top-left so the main UI unveils in sync */
  onFlyStart: () => void;
  /** Fires when the logo has landed so the header icon becomes visible right underneath */
  onLanded: () => void;
  /** Fires after the final micro cross-fade completes to unmount the overlay */
  onComplete: () => void;
}

type IntroPhase = 'enter' | 'compress' | 'fly' | 'settle' | 'done';

export function IntroSplash({
  targetLogoRef,
  onFlyStart,
  onLanded,
  onComplete,
}: IntroSplashProps) {
  const [phase, setPhase] = useState<IntroPhase>('enter');
  const [flyTransform, setFlyTransform] = useState<string>(
    'translate3d(0px, 0px, 0px) scale(1)',
  );

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onFlyStart();
      onLanded();
      onComplete();
      return;
    }

    // Double-rAF guarantees the initial 'enter' frame paints cleanly before animating
    let raf1 = 0;
    let raf2 = 0;
    let tCompress = 0;
    let tFly = 0;
    let tSettle = 0;
    let tDone = 0;

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        // Phase 1 -> 2: Smooth squeeze & spark pulse at center
        tCompress = window.setTimeout(() => {
          setPhase('compress');
        }, 160);

        // Phase 2 -> 3: Measure exact top-left header slot & glide there while unveiling UI
        tFly = window.setTimeout(() => {
          const target = targetLogoRef.current;
          if (target) {
            const rect = target.getBoundingClientRect();
            const targetCenterX = rect.left + rect.width / 2;
            const targetCenterY = rect.top + rect.height / 2;
            const viewportCenterX = window.innerWidth / 2;
            const viewportCenterY = window.innerHeight / 2;

            const dx = targetCenterX - viewportCenterX;
            const dy = targetCenterY - viewportCenterY;
            const scale = rect.width > 0 ? rect.width / 80 : 0.45;
            setFlyTransform(`translate3d(${dx}px, ${dy}px, 0px) scale(${scale})`);
          } else {
            setFlyTransform('translate3d(-42vw, -44vh, 0px) scale(0.45)');
          }
          setPhase('fly');
          onFlyStart();
        }, 1020);

        // Phase 3 -> 4: Reveal real header logo directly underneath landed icon, then fade overlay
        tSettle = window.setTimeout(() => {
          onLanded();
          setPhase('settle');
        }, 1820);

        // Phase 4 -> 5: Unmount cleanly
        tDone = window.setTimeout(() => {
          setPhase('done');
          onComplete();
        }, 2020);
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(tCompress);
      window.clearTimeout(tFly);
      window.clearTimeout(tSettle);
      window.clearTimeout(tDone);
    };
  }, [onComplete, onFlyStart, onLanded, targetLogoRef]);

  if (phase === 'done') return null;

  const isCompressing = phase === 'compress';
  const isFlying = phase === 'fly' || phase === 'settle';
  const isSettling = phase === 'settle';

  const handleSkip = () => {
    onFlyStart();
    onLanded();
    onComplete();
  };

  return (
    <div
      onClick={handleSkip}
      role="presentation"
      className="fixed inset-0 z-50 cursor-pointer overflow-hidden"
      style={{
        pointerEvents: isFlying ? 'none' : 'auto',
      }}
    >
      {/* Pure GPU-composited opacity wash (no animated backdrop-filter blur -> locked 60/120fps) */}
      <div
        className="absolute inset-0 will-change-[opacity]"
        style={{
          opacity: isFlying ? 0 : 1,
          background:
            'radial-gradient(circle at 50% 48%, rgba(14, 116, 144, 0.36) 0%, rgba(109, 40, 217, 0.2) 34%, #06070a 74%)',
          transition: 'opacity 760ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />

      {/* Soft radial pulse ring on squeeze (pure transform + opacity) */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -mt-28 -ml-28 h-56 w-56 rounded-full border border-cyan-300/40 will-change-transform"
        style={{
          transform: isCompressing || isFlying ? 'scale(1.15)' : 'scale(0.35)',
          opacity: isCompressing ? 0 : isFlying ? 0 : 0.45,
          transition:
            'transform 750ms cubic-bezier(0.16, 1, 0.3, 1), opacity 650ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />

      {/* Outer precision guide frame that contracts smoothly via GPU scale */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -mt-16 -ml-24 h-32 w-48 rounded-3xl border border-cyan-400/25 will-change-transform"
        style={{
          transform: isCompressing
            ? 'scale(0.56, 0.8)'
            : isFlying
              ? 'scale(0.45, 0.65)'
              : 'scale(1, 1)',
          opacity: isFlying ? 0 : isCompressing ? 0.12 : 0.65,
          transition:
            'transform 580ms cubic-bezier(0.16, 1, 0.3, 1), opacity 420ms ease-out',
        }}
      />

      {/* Flying Logo Icon: anchored at exact viewport center -> glides cleanly into top-left header slot */}
      <div
        className="absolute top-1/2 left-1/2 -mt-10 -ml-10 flex h-20 w-20 items-center justify-center will-change-transform"
        style={{
          transform: isFlying
            ? flyTransform
            : phase === 'enter'
              ? 'translate3d(0px, 10px, 0px) scale(0.9)'
              : 'translate3d(0px, 0px, 0px) scale(1)',
          opacity: isSettling ? 0 : phase === 'enter' ? 0 : 1,
          transition: isSettling
            ? 'opacity 180ms ease-out'
            : isFlying
              ? 'transform 820ms cubic-bezier(0.16, 1, 0.3, 1)'
              : 'transform 360ms cubic-bezier(0.16, 1, 0.3, 1), opacity 300ms ease-out',
        }}
      >
        <div
          className={`relative flex h-20 w-20 items-center justify-center ${
            isCompressing ? 'intro-squeeze-shell' : ''
          }`}
        >
          {/* Soft glow aura that dissolves cleanly during flight */}
          <div
            className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-cyan-400/35 via-sky-400/15 to-fuchsia-500/35 blur-2xl will-change-[opacity]"
            style={{
              opacity: isFlying ? 0 : 1,
              transition: 'opacity 500ms ease-out',
            }}
          />
          <BrandLogo
            compressing={isCompressing}
            className="relative h-20 w-20 drop-shadow-[0_12px_28px_rgba(34,211,238,0.28)]"
          />
        </div>
      </div>

      {/* Center Wordmark & Status (pure GPU transform + opacity fade as icon launches) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 mt-14 flex flex-col items-center text-center will-change-transform"
        style={{
          opacity: isFlying ? 0 : phase === 'enter' ? 0 : 1,
          transform: isFlying
            ? 'translate3d(0px, -8px, 0px) scale(0.96)'
            : phase === 'enter'
              ? 'translate3d(0px, 8px, 0px) scale(0.98)'
              : 'translate3d(0px, 0px, 0px) scale(1)',
          transition:
            'transform 420ms cubic-bezier(0.16, 1, 0.3, 1), opacity 340ms ease-out',
        }}
      >
        <span
          className="font-display text-2xl font-bold text-white"
          style={{
            letterSpacing: isCompressing ? '-0.025em' : '0.16em',
            transition: 'letter-spacing 560ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          Quality<span className="text-cyan-400">Max</span>
        </span>
        <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-widest text-cyan-200/90 uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          {isCompressing ? '1080P60 · HD CLARITY' : 'INITIALIZING'}
        </div>
      </div>
    </div>
  );
}
