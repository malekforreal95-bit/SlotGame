import React, { useEffect, useRef, useState } from 'react';
import {
  BonusCinematicKind,
  BonusCinematicPhase,
  bonusCinematicManager,
  normalizeScatterOrigins,
  ScatterOrigin,
} from '../../candy/BonusCinematicManager';
import { BONUS_LOLLIPOP_ASSET } from '../../candy/SymbolRegistry';
import { candyAudio } from '../../candy/AudioManager';

export interface CinematicBonusOverlayProps {
  requestId: string;
  kind: BonusCinematicKind;
  spinsAwarded: number;
  origins: ScatterOrigin[];
  reducedMotion: boolean;
  batterySaver: boolean;
  onSwitchWorld: () => void;
  onComplete: () => void;
}

export type BonusAnimStage =
  | 'PHASE_1_ROTATE'
  | 'PHASE_2_SEPARATE'
  | 'PHASE_3_CONVERGE'
  | 'PHASE_4_PANEL'
  | 'EXITING';

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/**
 * Real 4-Phase Sequential Four-Lollipop Bonus Animation (driven by requestAnimationFrame):
 *   PHASE 1 — INITIAL APPEARANCE: Lollipops appear at exact reel positions, glow, and clearly rotate in place.
 *   PHASE 2 — SEPARATION: Coordinated gentle outward movement from original positions while rotating smoothly.
 *   PHASE 3 — TRANSITION TO BONUS PANEL: Smooth eased convergence of all 4 lollipops to center destination.
 *   PHASE 4 — FREE SPINS PANEL: Shown ONLY after lollipops arrive; displays ONE compact panel:
 *             "TAP TO ENTER FREE SPINS" + actual awarded count (holds until tapped, live game visible behind).
 */
export const CinematicBonusOverlay: React.FC<CinematicBonusOverlayProps> = ({
  requestId,
  kind,
  spinsAwarded,
  origins,
  reducedMotion,
  batterySaver,
  onSwitchWorld,
  onComplete,
}) => {
  const [stage, setStage] = useState<BonusAnimStage>('PHASE_1_ROTATE');
  const [phase, setPhase] = useState<BonusCinematicPhase>(
    kind === 'retrigger' ? 'RETRIGGER_GATHER' : 'DISCOVER',
  );
  const [transitionOpacity, setTransitionOpacity] = useState(0);

  // Direct DOM refs for silky-smooth 60fps GPU-composited lollipop transforms without React re-render lag
  const lollipopElsRef = useRef<Array<HTMLDivElement | null>>([]);
  const glowElsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const onSwitchRef = useRef(onSwitchWorld);
  const onCompleteRef = useRef(onComplete);
  const exitingRef = useRef(false);
  const rafRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);

  onSwitchRef.current = onSwitchWorld;
  onCompleteRef.current = onComplete;

  // Capture exact landed Scatter origins once per trigger
  const anchoredRef = useRef<ScatterOrigin[] | null>(null);
  if (!anchoredRef.current) {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 360;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 640;
    const base = normalizeScatterOrigins(origins, kind === 'retrigger' ? 3 : 4, vw, vh);
    anchoredRef.current = kind === 'activation' ? base.slice(0, 4) : base;
  }
  const anchoredScatters = anchoredRef.current;

  useEffect(() => {
    const startNow = performance.now();
    const started = bonusCinematicManager.start(
      { id: requestId, kind, spinsAwarded, origins: anchoredScatters, reducedMotion },
      startNow,
    );
    if (!started) {
      onSwitchRef.current();
      onCompleteRef.current();
      return;
    }

    const isRetrigger = kind === 'retrigger';
    const vw = typeof window !== 'undefined' ? window.innerWidth : 360;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 640;
    const targetX = vw * 0.5;
    const targetY = vh * 0.5;

    // Exact controlled 4-phase timing (real sequential animation, no static display)
    const p1Dur = reducedMotion ? 160 : isRetrigger ? 520 : 880; // Phase 1: appear + visible rotation in place
    const p2Dur = reducedMotion ? 140 : isRetrigger ? 460 : 820; // Phase 2: gentle outward separation + rotation
    const p3Dur = reducedMotion ? 160 : isRetrigger ? 500 : 760; // Phase 3: smooth convergence into central panel
    const p1End = p1Dur;
    const p2End = p1End + p2Dur;
    const p3End = p2End + p3Dur;

    // Compute calm, symmetrical outward separation vectors clamped strictly inside viewport margins
    const centroidX =
      anchoredScatters.reduce((s, o) => s + o.x, 0) / Math.max(1, anchoredScatters.length);
    const centroidY =
      anchoredScatters.reduce((s, o) => s + o.y, 0) / Math.max(1, anchoredScatters.length);

    const sepTargets = anchoredScatters.map((o, i) => {
      let dx = o.x - centroidX;
      let dy = o.y - centroidY;
      const dist = Math.hypot(dx, dy);
      if (dist < 12) {
        // Fallback gentle diagonal spread if scatters were tightly clustered
        const angle = (Math.PI * 2 * i) / anchoredScatters.length + Math.PI * 0.25;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
      } else {
        dx /= dist;
        dy /= dist;
      }
      const sepAmount = reducedMotion ? 10 : Math.min(48, Math.max(30, vw * 0.1));
      const pad = Math.max(46, o.size * 0.6);
      const sx = Math.max(pad, Math.min(vw - pad, o.x + dx * sepAmount));
      const sy = Math.max(pad, Math.min(vh - pad, o.y + dy * sepAmount));
      return { sx, sy };
    });

    candyAudio.playBonusDiscoverRise();

    let lastStage: BonusAnimStage = 'PHASE_1_ROTATE';
    let lastBurstPlayed = false;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = Math.max(0, now - startNow);

      if (elapsed < p1End) {
        // PHASE 1 — INITIAL APPEARANCE: anchored at real reel positions, highlighted, rotating clearly around own center
        const t = elapsed / Math.max(1, p1Dur);
        const eased = easeInOutCubic(t);
        const angle = reducedMotion ? 0 : eased * 360;
        const pulseScale = reducedMotion ? 1.04 : 1 + Math.sin(t * Math.PI) * 0.16;

        anchoredScatters.forEach((o, i) => {
          const el = lollipopElsRef.current[i];
          if (el) {
            el.style.transform = `translate3d(${o.x}px, ${o.y}px, 0) translate(-50%, -50%) scale(${pulseScale.toFixed(3)}) rotate(${angle.toFixed(1)}deg)`;
            el.style.opacity = '1';
          }
          const glow = glowElsRef.current[i];
          if (glow) {
            glow.style.opacity = (0.55 + Math.sin(t * Math.PI) * 0.45).toFixed(2);
          }
        });
      } else if (elapsed < p2End) {
        // PHASE 2 — SEPARATION: gentle coordinated outward separation with smooth controlled rotation
        if (lastStage !== 'PHASE_2_SEPARATE') {
          lastStage = 'PHASE_2_SEPARATE';
          setStage('PHASE_2_SEPARATE');
          setPhase(isRetrigger ? 'RETRIGGER_BURST' : 'ORBIT_BURST');
        }
        const t = (elapsed - p1End) / Math.max(1, p2Dur);
        const eased = easeOutCubic(t);
        const angle = reducedMotion ? 0 : 360 + easeInOutCubic(t) * 360;
        const scale = reducedMotion ? 1.06 : 1.02 + eased * 0.14;

        anchoredScatters.forEach((o, i) => {
          const { sx, sy } = sepTargets[i];
          const x = o.x + (sx - o.x) * eased;
          const y = o.y + (sy - o.y) * eased;
          const el = lollipopElsRef.current[i];
          if (el) {
            el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${angle.toFixed(1)}deg)`;
            el.style.opacity = '1';
          }
          const glow = glowElsRef.current[i];
          if (glow) {
            glow.style.opacity = (0.8 + 0.2 * Math.sin(t * Math.PI)).toFixed(2);
          }
        });
      } else if (elapsed < p3End) {
        // PHASE 3 — TRANSITION TO BONUS PANEL: smooth convergence toward central destination
        if (lastStage !== 'PHASE_3_CONVERGE') {
          lastStage = 'PHASE_3_CONVERGE';
          setStage('PHASE_3_CONVERGE');
          if (!lastBurstPlayed) {
            lastBurstPlayed = true;
            candyAudio.playCandyBurstExplosion(0);
          }
        }
        const t = (elapsed - p2End) / Math.max(1, p3Dur);
        const eased = easeInOutCubic(t);
        const angle = reducedMotion ? 0 : 720 + eased * 360;
        const scale = reducedMotion ? Math.max(0.25, 1 - eased * 0.75) : 1.16 - eased * 0.76;
        const opacity = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;

        anchoredScatters.forEach((_, i) => {
          const { sx, sy } = sepTargets[i];
          const x = sx + (targetX - sx) * eased;
          const y = sy + (targetY - sy) * eased;
          const el = lollipopElsRef.current[i];
          if (el) {
            el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${angle.toFixed(1)}deg)`;
            el.style.opacity = opacity.toFixed(3);
          }
          const glow = glowElsRef.current[i];
          if (glow) {
            glow.style.opacity = opacity.toFixed(3);
          }
        });
      } else {
        // PHASE 4 — ARRIVED: Hide lollipops cleanly and show ONE compact rectangular Free Spins entry panel
        anchoredScatters.forEach((_, i) => {
          const el = lollipopElsRef.current[i];
          if (el) el.style.opacity = '0';
        });
        setStage('PHASE_4_PANEL');
        setPhase(isRetrigger ? 'RETRIGGER_ANNOUNCE' : 'ANNOUNCEMENT');
        if (isRetrigger) {
          candyAudio.playRetriggerSurge();
        } else {
          candyAudio.playBonusFanfare10Spins();
        }
        rafRef.current = 0;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
      exitingRef.current = false;
      bonusCinematicManager.forceReset();
    };
  }, [requestId, kind, spinsAwarded, anchoredScatters, reducedMotion]);

  const handleEnterFreeSpins = () => {
    if (stage !== 'PHASE_4_PANEL' || exitingRef.current) return;
    exitingRef.current = true;
    candyAudio.unlock();
    candyAudio.playClick();
    setStage('EXITING');
    setPhase('WORLD_TRANSITION');
    setTransitionOpacity(1);

    const exitDuration = reducedMotion ? 220 : 480;
    const switchAt = Math.round(exitDuration * 0.45);

    const t1 = window.setTimeout(() => {
      if (bonusCinematicManager.markWorldSwitched()) {
        onSwitchRef.current();
      }
      setTransitionOpacity(0);
    }, switchAt);

    const t2 = window.setTimeout(() => {
      if (bonusCinematicManager.markWorldSwitched()) {
        onSwitchRef.current();
      }
      bonusCinematicManager.finish();
      onCompleteRef.current();
    }, exitDuration);

    timersRef.current.push(t1, t2);
  };

  const isRetrigger = kind === 'retrigger';
  const showPanel = stage === 'PHASE_4_PANEL';

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden ${
        showPanel ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      aria-live="assertive"
      aria-modal={showPanel}
      role="dialog"
      data-bonus-phase={phase}
      data-bonus-stage={stage}
    >
      {/* Subtle transparent backdrop tint keeping the entire live game visible */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-350 ${
          stage === 'EXITING' ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background: showPanel
            ? 'radial-gradient(circle at 50% 50%, rgba(255, 224, 240, 0.14) 0%, rgba(64, 10, 42, 0.38) 100%)'
            : 'radial-gradient(circle at 50% 50%, rgba(255, 232, 244, 0.08) 0%, rgba(64, 10, 42, 0.24) 100%)',
        }}
      />

      {/* Exact 4 Landed Scatter Lollipops — Real Sequential Rotate -> Separate -> Converge Animation */}
      {anchoredScatters.map((o, idx) => (
        <div
          key={`${o.col}_${o.row}_${idx}`}
          ref={(el) => {
            lollipopElsRef.current[idx] = el;
          }}
          className="pointer-events-none fixed left-0 top-0 will-change-transform"
          style={{
            width: `${o.size}px`,
            height: `${o.size}px`,
            transform: `translate3d(${o.x}px, ${o.y}px, 0) translate(-50%, -50%)`,
            zIndex: 6,
          }}
          data-bonus-lollipop={idx}
        >
          {/* Subtle pink & golden aura around each animated lollipop */}
          {!batterySaver && (
            <span
              ref={(el) => {
                glowElsRef.current[idx] = el;
              }}
              aria-hidden="true"
              className="absolute inset-[-32%] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,248,196,0.9) 0%, rgba(255,108,188,0.58) 45%, rgba(255,188,72,0) 74%)',
              }}
            />
          )}

          <img
            src={BONUS_LOLLIPOP_ASSET}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            className="relative h-full w-full select-none object-contain drop-shadow-[0_6px_12px_rgba(128,24,78,0.45)]"
            draggable={false}
          />
        </div>
      ))}

      {/* PHASE 4 — ONE Compact Rectangular Free Spins Entry Panel (strictly hidden until lollipops arrive) */}
      {showPanel && (
        <div className="fixed inset-0 z-10 flex items-center justify-center px-4">
          <button
            type="button"
            onClick={handleEnterFreeSpins}
            className="fs-entry-panel group flex w-full max-w-[296px] flex-col items-center justify-center rounded-2xl px-5 py-5 text-center transition-transform duration-150 hover:scale-[1.02] active:scale-[0.97] cursor-pointer animate-win-pop-in"
          >
            <span className="candy-font text-[15px] sm:text-[16px] font-bold tracking-[0.1em] text-[#9e165d] leading-snug">
              {isRetrigger ? 'TAP TO CONTINUE FREE SPINS' : 'TAP TO ENTER FREE SPINS'}
            </span>
            <span className="candy-font mt-1.5 text-[54px] sm:text-[60px] font-bold leading-none text-[#d91a75] drop-shadow-[0_2px_0_#ffe480] font-mono tabular-nums">
              {isRetrigger ? `+${spinsAwarded}` : spinsAwarded}
            </span>
          </button>
        </div>
      )}

      {/* Subtle transition veil triggered strictly after tapping the panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-250"
        style={{
          opacity: transitionOpacity,
          background:
            'radial-gradient(circle, rgba(255, 250, 240, 0.86) 0%, rgba(255, 200, 228, 0.72) 100%)',
        }}
      />
    </div>
  );
};
