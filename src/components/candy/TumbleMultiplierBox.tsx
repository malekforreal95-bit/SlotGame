import React, { useEffect, useRef, useState } from 'react';
import { formatCredits } from '../../candy/BetManager';

export type MultiplierImpulseKind = 'land' | 'add' | 'final';

export interface MultiplierBounceEvent {
  seq: number;
  kind: MultiplierImpulseKind;
  value: number;
  /** Optional board column (0..5) used to tilt the spring toward where the bomb landed */
  col?: number;
}

export type BombRarityTier = 'pink' | 'orange' | 'royal' | 'legendary';

export function classifyBombRarity(value: number): BombRarityTier {
  if (value >= 500) return 'legendary';
  if (value >= 50) return 'royal';
  if (value >= 10) return 'orange';
  return 'pink';
}

export function computeImpulsePreset(kind: MultiplierImpulseKind, value: number, col?: number) {
  const tier = classifyBombRarity(value);
  const colNorm = typeof col === 'number' ? (col - 2.5) / 2.5 : 0; // -1 (left) .. +1 (right)

  if (kind === 'land') {
    const scaleByTier =
      tier === 'legendary' ? 1.45 : tier === 'royal' ? 1.25 : tier === 'orange' ? 1.08 : 0.92;
    return {
      vy: 145 * scaleByTier,
      vSquash: 1.9 * scaleByTier,
      vRot: colNorm * 38 * scaleByTier,
      stiffness: 290,
      damping: 14,
      sprinkleCount: tier === 'legendary' ? 10 : tier === 'royal' ? 8 : 6,
      shockwave: tier === 'royal' || tier === 'legendary',
    };
  }

  if (kind === 'final') {
    return {
      vy: 195,
      vSquash: 2.3,
      vRot: 0,
      stiffness: 260,
      damping: 13.5,
      sprinkleCount: tier === 'legendary' ? 10 : 8,
      shockwave: true,
    };
  }

  // kind === 'add': progressive multiplier bomb added into the equation
  const addPower =
    tier === 'legendary' ? 1.65 : tier === 'royal' ? 1.38 : tier === 'orange' ? 1.18 : 1.0;
  return {
    vy: 185 * addPower,
    vSquash: 2.55 * addPower,
    vRot: (colNorm !== 0 ? colNorm : value % 2 === 0 ? 0.55 : -0.55) * 44 * addPower,
    stiffness: tier === 'legendary' ? 235 : 270,
    damping: tier === 'legendary' ? 11.5 : 13,
    sprinkleCount: tier === 'legendary' ? 10 : tier === 'royal' ? 8 : tier === 'orange' ? 7 : 6,
    shockwave: true,
  };
}

interface TumbleMultiplierBoxProps {
  tumbleCount: number;
  statusLine: string;
  baseWin: number;
  finalWin: number;
  bannerVisible: boolean;
  displayMultiplier: number;
  targetMultiplier: number;
  equation: string;
  pulseKey: number;
  bounceEvent: MultiplierBounceEvent | null;
  reducedMotion: boolean;
  /** Matches the enlarged game grid frame width for crisp vertical alignment */
  panelWidth?: number;
}

interface SpringState {
  y: number;
  vy: number;
  squash: number;
  vSquash: number;
  rot: number;
  vRot: number;
}

const SPRINKLE_COLORS = [
  'bg-[#ff5ca8]',
  'bg-[#ffd93b]',
  'bg-[#56d6ff]',
  'bg-[#fffdf9]',
  'bg-[#9f6bff]',
  'bg-[#ff8a24]',
  'bg-[#4be668]',
  'bg-[#ff66c4]',
  'bg-[#ffe97d]',
  'bg-[#ffffff]',
];

const BADGE_CLASS_BY_TIER: Record<BombRarityTier, string> = {
  pink: 'gummy-badge-pink',
  orange: 'gummy-badge-orange',
  royal: 'gummy-badge-royal',
  legendary: 'gummy-badge-legendary',
};

const SHOCKWAVE_CLASS_BY_TIER: Record<BombRarityTier, string> = {
  pink: 'border-[#ff72ba] shadow-[0_0_16px_rgba(255,114,186,0.65)]',
  orange: 'border-[#ffbe3b] shadow-[0_0_18px_rgba(255,190,59,0.72)]',
  royal: 'border-[#e48aff] shadow-[0_0_20px_rgba(218,98,255,0.75)]',
  legendary: 'border-[#fff066] shadow-[0_0_24px_rgba(255,232,82,0.9)]',
};

export const TumbleMultiplierBox: React.FC<TumbleMultiplierBoxProps> = ({
  tumbleCount,
  statusLine,
  baseWin,
  finalWin,
  bannerVisible,
  displayMultiplier,
  targetMultiplier,
  equation,
  pulseKey,
  bounceEvent,
  reducedMotion,
  panelWidth,
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<SpringState>({
    y: 0,
    vy: 0,
    squash: 0,
    vSquash: 0,
    rot: 0,
    vRot: 0,
  });
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const [burst, setBurst] = useState<{
    seq: number;
    kind: MultiplierImpulseKind;
    value: number;
    tier: BombRarityTier;
    sprinkleCount: number;
    shockwave: boolean;
  } | null>(null);

  const stopSpring = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (boxRef.current) {
      boxRef.current.style.transform = '';
    }
  };

  useEffect(() => {
    return () => {
      stopSpring();
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      stopSpring();
      setBurst(null);
    }
  }, [reducedMotion]);

  useEffect(() => {
    if (!bounceEvent || bounceEvent.seq === 0 || reducedMotion) return;

    const preset = computeImpulsePreset(bounceEvent.kind, bounceEvent.value, bounceEvent.col);
    const tier = classifyBombRarity(bounceEvent.value);

    // Inject spring impulse with playful jelly squash-and-stretch velocity
    const sp = springRef.current;
    sp.vy += preset.vy;
    sp.vSquash += preset.vSquash;
    sp.vRot += preset.vRot;

    // Trigger candy sprinkle burst, sheen sweep, shockwave & popping gummy badge
    setBurst({
      seq: bounceEvent.seq,
      kind: bounceEvent.kind,
      value: bounceEvent.value,
      tier,
      sprinkleCount: preset.sprinkleCount,
      shockwave: preset.shockwave,
    });

    if (rafRef.current === null) {
      lastTimeRef.current = performance.now();
      const stiffness = preset.stiffness;
      const damping = preset.damping;
      const step = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.004, (now - lastTimeRef.current) / 1000));
        lastTimeRef.current = now;

        // Vertical damped spring
        const ay = -stiffness * sp.y - damping * sp.vy;
        sp.vy += ay * dt;
        sp.y += sp.vy * dt;

        // Squash-and-stretch spring (slightly snappier than vertical bounce for gummy feel)
        const aSq = -(stiffness * 1.18) * sp.squash - (damping * 0.92) * sp.vSquash;
        sp.vSquash += aSq * dt;
        sp.squash += sp.vSquash * dt;

        // Tilt rock spring coupled to bomb column
        const aRot = -(stiffness * 0.95) * sp.rot - (damping * 0.85) * sp.vRot;
        sp.vRot += aRot * dt;
        sp.rot += sp.vRot * dt;

        // Clamp safely so the box never clips into grid or top HUD
        const yClamped = Math.max(-9, Math.min(9, sp.y));
        const sqClamped = Math.max(-0.14, Math.min(0.18, sp.squash));
        const rotClamped = Math.max(-3.6, Math.min(3.6, sp.rot));

        // Volume-preserving squash & stretch
        const scaleX = 1 + sqClamped * 0.65;
        const scaleY = 1 - sqClamped * 0.82;

        if (boxRef.current) {
          boxRef.current.style.transform = `translate3d(0, ${yClamped.toFixed(2)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}) rotate(${rotClamped.toFixed(2)}deg)`;
        }

        const settled =
          Math.abs(sp.y) < 0.08 &&
          Math.abs(sp.vy) < 0.4 &&
          Math.abs(sp.squash) < 0.002 &&
          Math.abs(sp.vSquash) < 0.015 &&
          Math.abs(sp.rot) < 0.04 &&
          Math.abs(sp.vRot) < 0.2;

        if (settled) {
          sp.y = 0;
          sp.vy = 0;
          sp.squash = 0;
          sp.vSquash = 0;
          sp.rot = 0;
          sp.vRot = 0;
          if (boxRef.current) {
            boxRef.current.style.transform = '';
          }
          rafRef.current = null;
          return;
        }
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    }
  }, [bounceEvent, reducedMotion]);

  const isLegendary = targetMultiplier >= 500 || (burst?.tier === 'legendary' && bannerVisible);
  const boxToneClass = isLegendary
    ? 'tumble-calc-box tumble-calc-box-legendary'
    : bannerVisible || targetMultiplier > 0
      ? 'tumble-calc-box tumble-calc-box-active'
      : 'tumble-calc-box';

  const showGummyBadge = !reducedMotion && burst && burst.kind !== 'final' && burst.value > 0;
  const badgeAnchorClass = burst?.kind === 'land' ? 'left-[72%]' : 'left-1/2';

  const statusOrCalc = bannerVisible
    ? displayMultiplier > 0
      ? `${formatCredits(baseWin)} × X${displayMultiplier} = ${formatCredits(finalWin)}`
      : `WIN ${formatCredits(baseWin)}`
    : statusLine;

  return (
    <div
      className="flex w-full items-center justify-center pt-0.5 shrink-0"
      style={panelWidth && panelWidth > 0 ? { width: `${panelWidth}px`, maxWidth: '100%' } : undefined}
    >
      {/* ONE SINGLE UNIFIED HUD BOX — TUMBLE | MULTIPLIER | FINAL WIN + STATUS/CALCULATION */}
      <div className="relative w-full">
        {/* Expanding Candy Sugar Shockwave Ring */}
        {!reducedMotion && burst && burst.shockwave && (
          <span
            key={`sw-${burst.seq}`}
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-[2px] z-0 rounded-[16px] border-2 animate-candy-shockwave ${SHOCKWAVE_CLASS_BY_TIER[burst.tier]}`}
          />
        )}

        {/* Popping Sugar Sprinkle Burst */}
        {!reducedMotion && burst && (
          <div
            key={`sp-${burst.seq}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-visible"
          >
            {Array.from({ length: burst.sprinkleCount }).map((_, idx) => {
              const isDot = idx % 3 === 0;
              return (
                <span
                  key={idx}
                  className={`absolute ${
                    isDot ? 'h-[6px] w-[6px] rounded-full' : 'h-[4px] w-[9px] rounded-full'
                  } ${SPRINKLE_COLORS[idx % SPRINKLE_COLORS.length]} shadow-[0_1px_3px_rgba(128,24,78,0.35)] animate-candy-sprinkle-${idx}`}
                />
              );
            })}
          </div>
        )}

        {/* Popping Gummy Multiplier Drop Tag */}
        {showGummyBadge && (
          <div
            key={`gb-${burst.seq}`}
            aria-hidden="true"
            className={`candy-font pointer-events-none absolute -top-2 z-30 rounded-full px-2 py-0.5 text-[10.5px] font-black tracking-wide whitespace-nowrap animate-gummy-badge-pop ${badgeAnchorClass} ${BADGE_CLASS_BY_TIER[burst.tier]}`}
          >
            {burst.kind === 'land' ? `+X${burst.value}!` : `+X${burst.value}`}
          </div>
        )}

        <div
          ref={boxRef}
          className={`relative z-10 flex w-full flex-col justify-center rounded-2xl px-2.5 py-1.5 transition-shadow duration-300 ${boxToneClass}`}
          aria-live="polite"
        >
          {/* Clipped Diagonal Candy Gloss Sheen Sweep */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[14px]"
          >
            {!reducedMotion && burst && (
              <span
                key={`sh-${burst.seq}`}
                className="absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-candy-sheen-once"
              />
            )}
          </div>

          {/* Primary Row: Thin Hairline Columns for TUMBLE | MULTIPLIER | FINAL WIN */}
          <div className="relative z-10 grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
            {/* TUMBLE */}
            <div className="flex flex-col items-center justify-center pr-2.5 border-r border-[#f2bfd7] leading-none min-w-[54px]">
              <span className="text-[7.5px] font-black tracking-[0.12em] text-[#b51c6c]">
                TUMBLE
              </span>
              <span
                key={tumbleCount}
                className={`candy-font mt-0.5 font-mono text-[18px] sm:text-[19px] font-bold leading-none tabular-nums ${
                  tumbleCount > 0 ? 'text-[#d91670]' : 'text-[#875074]'
                } ${tumbleCount > 0 && !reducedMotion ? 'animate-candy-jelly-pop' : ''}`}
              >
                {tumbleCount}
              </span>
            </div>

            {/* MULTIPLIER / Live Additive Equation */}
            <div className="flex min-w-0 flex-col items-center justify-center text-center leading-none">
              <span className="text-[7.5px] font-black tracking-[0.12em] text-[#b51c6c]">
                MULTIPLIER
              </span>
              {equation ? (
                <span
                  key={`eq-${pulseKey}`}
                  className={`candy-font mt-0.5 w-full truncate font-mono text-[15px] sm:text-[17px] font-bold text-[#9e145c] leading-none tabular-nums ${
                    !reducedMotion ? 'animate-candy-jelly-pop' : ''
                  }`}
                >
                  {equation}
                </span>
              ) : (
                <span
                  key={`xm-${pulseKey}`}
                  className={`candy-font mt-0.5 w-full truncate font-mono text-[18px] sm:text-[19px] font-bold leading-none tabular-nums ${
                    displayMultiplier > 0 ? 'text-[#c26800]' : 'text-[#875074]'
                  } ${displayMultiplier > 0 && !reducedMotion ? 'animate-candy-jelly-pop' : ''}`}
                >
                  {displayMultiplier > 0 ? `×${displayMultiplier}` : '×0'}
                </span>
              )}
            </div>

            {/* FINAL WIN */}
            <div className="flex flex-col items-end justify-center pl-2.5 border-l border-[#f2bfd7] leading-none min-w-[82px]">
              <span className="text-[7.5px] font-black tracking-[0.12em] text-[#b85b00]">
                FINAL WIN
              </span>
              <span
                key={`fw-${targetMultiplier > 0 ? pulseKey : 0}`}
                className={`candy-font mt-0.5 font-mono text-[16px] sm:text-[18px] font-extrabold leading-none tabular-nums ${
                  bannerVisible && finalWin > 0 ? 'text-[#158c27]' : 'text-[#875074]'
                } ${finalWin > 0 && targetMultiplier > 0 && !reducedMotion ? 'animate-candy-jelly-pop' : ''}`}
              >
                {formatCredits(bannerVisible ? finalWin : 0)}
              </span>
            </div>
          </div>

          {/* Thin Internal Hairline Divider */}
          <div className="relative z-10 my-1 h-[1px] w-full bg-[#f4c6dc]/85" aria-hidden="true" />

          {/* Secondary Strip inside the SAME box: STATUS & Live Round Financial Calculation */}
          <div className="relative z-10 flex w-full items-center justify-between gap-2 leading-none min-h-[14px]">
            <span className="shrink-0 text-[7.5px] font-black tracking-[0.13em] text-[#b51c6c]">
              {bannerVisible ? 'CALC' : 'STATUS'}
            </span>
            <span
              key={`st-${bannerVisible ? pulseKey : 0}`}
              className={`min-w-0 flex-1 truncate text-right font-mono text-[10.5px] sm:text-[11px] font-extrabold tracking-wide tabular-nums ${
                bannerVisible ? 'text-[#4f1339]' : 'text-[#734162]'
              }`}
            >
              {statusOrCalc}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
