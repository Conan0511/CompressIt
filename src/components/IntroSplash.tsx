import { type RefObject, useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface IntroSplashProps {
  /** Ref to the actual top-left header logo icon container so we fly into its exact pixel rect */
  targetLogoRef: RefObject<HTMLDivElement | null>;
  onComplete: () => void;
}

type IntroPhase = 'enter' | 'compress' | 'fly' | 'done';

export function IntroSplash({ targetLogoRef, onComplete }: IntroSplashProps) {
  const [phase, setPhase] = useState<IntroPhase>('enter');
  const [flyTransform, setFlyTransform] = useState<string>('translate3d(0px, 0px, 0px) scale(1)');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onComplete();
      return;
    }

    // Phase 1 -> 2: Trigger compression squeeze at center
    const tCompress = window.setTimeout(() => {
      setPhase('compress');
    }, 260);

    // Phase 2 -> 3: Measure exact top-left header logo position and fly there while restoring color
    const tFly = window.setTimeout(() => {
      const target = targetLogoRef.current;
      if (target) {
        const rect = target.getBoundingClientRect();
        const targetCenterX = rect.left + rect.width / 2;
        const targetCenterY = rect.top + rect.height / 2;
        const viewportCenterX = window.innerWidth / 2;
        const viewportCenterY = window.innerHeight / 2;

        const dx = targetCenterX - viewportCenterX;
        const dy = targetCenterY - viewportCenterY;
        // Intro icon box is 80x80px, header logo is ~36x36px
        const scale = rect.width > 0 ? rect.width / 80 : 0.45;
        setFlyTransform(`translate3d(${dx}px, ${dy}px, 0px) scale(${scale})`);
      } else {
        setFlyTransform('translate3d(-42vw, -44vh, 0px) scale(0.45)');
      }
      setPhase('fly');
    }, 1220);

    // Phase 3 -> 4: Hand off cleanly to header logo & unmount overlay
    const tDone = window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 2050);

    return () => {
      window.clearTimeout(tCompress);
      window.clearTimeout(tFly);
      window.clearTimeout(tDone);
    };
  }, [onComplete, targetLogoRef]);

  if (phase === 'done') return null;

  const isFlying = phase === 'fly';
  const isCompressing = phase === 'compress';

  return (
    <div
      onClick={onComplete}
      role="presentation"
      className="fixed inset-0 z-50 cursor-pointer overflow-hidden"
      style={{
        pointerEvents: isFlying ? 'none' : 'auto',
      }}
    >
      {/* Full-viewport atmospheric chromatic color wash that fades back to normal during fly */}
      <div
        className="absolute inset-0 transition-all duration-700 ease-out"
        style={{
          opacity: isFlying ? 0 : 1,
          background:
            'radial-gradient(circle at 50% 48%, rgba(14, 116, 144, 0.42) 0%, rgba(109, 40, 217, 0.24) 36%, rgba(6, 7, 10, 0.98) 76%)',
          backdropFilter: isFlying ? 'blur(0px)' : 'blur(18px)',
        }}
      />

      {/* Subtle chromatic radial shockwave ring emitted on compression */}
      <div
        className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/50 transition-all duration-700 ${
          isCompressing
            ? 'h-64 w-64 scale-100 opacity-0'
            : 'h-20 w-20 scale-50 opacity-70'
        }`}
        style={{
          transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />

      {/* Uncompressed outer precision guide frame that shrinks inward on compress */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-cyan-400/25 transition-all duration-500"
        style={{
          width: isCompressing ? '104px' : '188px',
          height: isCompressing ? '104px' : '132px',
          opacity: isFlying ? 0 : isCompressing ? 0.15 : 0.75,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {/* Flying Logo Icon: anchored at exact viewport center -> transforms to exact header slot */}
      <div
        className="absolute top-1/2 left-1/2 -mt-10 -ml-10 flex h-20 w-20 items-center justify-center will-change-transform"
        style={{
          transform: isFlying
            ? flyTransform
            : phase === 'enter'
              ? 'translate3d(0px, 12px, 0px) scale(0.86)'
              : 'translate3d(0px, 0px, 0px) scale(1)',
          opacity: phase === 'enter' ? 0.2 : 1,
          transition: isFlying
            ? 'transform 780ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out',
        }}
      >
        <div
          className={`relative flex h-20 w-20 items-center justify-center transition-transform duration-500 ${
            isCompressing ? 'intro-squeeze-shell' : ''
          }`}
        >
          {/* Glow aura behind icon */}
          <div
            className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-cyan-400/40 via-sky-400/20 to-fuchsia-500/40 blur-2xl transition-opacity duration-500"
            style={{ opacity: isFlying ? 0 : 1 }}
          />
          <BrandLogo
            compressing={isCompressing}
            className="relative h-20 w-20 drop-shadow-[0_12px_32px_rgba(34,211,238,0.35)]"
          />
        </div>
      </div>

      {/* Center Wordmark & Compression Readout (fades out as icon launches to top-left) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 mt-14 flex flex-col items-center text-center transition-all duration-400"
        style={{
          opacity: isFlying ? 0 : phase === 'enter' ? 0 : 1,
          transform: isFlying
            ? 'translate3d(0px, -10px, 0px) scale(0.95)'
            : 'translate3d(0px, 0px, 0px) scale(1)',
        }}
      >
        <span
          className="font-display text-2xl font-bold text-white transition-all duration-500"
          style={{
            letterSpacing: isCompressing ? '-0.03em' : '0.22em',
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          Quality<span className="text-cyan-400">Max</span>
        </span>
        <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-widest text-cyan-200/90 uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          {isCompressing ? 'LOCKED · 1080P60 ULTRA' : 'INITIALIZING ENGINE'}
        </div>
      </div>
    </div>
  );
}
