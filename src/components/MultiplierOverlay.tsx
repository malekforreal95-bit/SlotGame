import { EngineSnapshot } from '../engine/types';
import { MULTIPLIER_VISUALS } from '../engine/AnimationManager';
import { AnimatedCounter } from './AnimatedCounter';

interface MultiplierOverlayProps {
  banner: EngineSnapshot['activeMultiplierBanner'];
}

export function MultiplierOverlay({ banner }: MultiplierOverlayProps) {
  if (!banner) return null;

  const visual = MULTIPLIER_VISUALS[banner.value];
  const isEpic = banner.value >= 100;
  const isX1000 = banner.value === 1000;

  if (!visual.fullScreenOverlay) {
    // Clean, sharp floating badge for X3 / X5 / X10
    return (
      <div
        key={banner.key}
        className="pointer-events-none fixed inset-x-0 top-[24%] z-40 flex flex-col items-center justify-center px-4"
      >
        <div
          className="animate-pop-in flex flex-col items-center rounded-2xl border-2 bg-[#1a052d]/94 px-7 py-3 shadow-2xl"
          style={{
            borderColor: visual.borderColor,
            boxShadow: `0 0 46px ${visual.glowColor}`,
          }}
        >
          <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-200/90">
            {banner.rarity} Multiplier
          </span>
          <span
            className={`bg-gradient-to-b ${visual.gradientClass} bg-clip-text font-display text-5xl sm:text-6xl font-black text-transparent`}
          >
            {visual.label}
          </span>
          {banner.hadWin ? (
            <span className="mt-1 font-mono text-xs sm:text-sm font-bold tabular-nums text-amber-100">
              {banner.baseWin.toLocaleString()} × {banner.value} ={' '}
              <AnimatedCounter
                value={banner.finalWin}
                durationMs={520}
                className="text-yellow-300"
              />
            </span>
          ) : (
            <span className="mt-1 text-xs text-purple-200/75">
              No winning line this spin
            </span>
          )}
        </div>
      </div>
    );
  }

  // Full-screen dramatic rarity celebration for X20 / X50 / X100 / X1000
  return (
    <div
      key={banner.key}
      className="pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden px-6"
    >
      {/* Screen flash */}
      {visual.screenFlash && (
        <div
          aria-hidden="true"
          className="animate-flash-once absolute inset-0"
          style={{
            background: isX1000
              ? 'radial-gradient(circle, rgba(255,245,175,0.92) 0%, rgba(249,115,22,0.58) 45%, rgba(88,28,135,0.22) 100%)'
              : `radial-gradient(circle, ${visual.glowColor} 0%, transparent 72%)`,
          }}
        />
      )}

      <div
        className={`absolute inset-0 ${
          isX1000
            ? 'bg-gradient-to-b from-[#2b0905]/86 via-[#3b0764]/82 to-[#0d0218]/92'
            : 'bg-[#0b0214]/70'
        }`}
      />

      {/* Rotating golden sunburst rays */}
      <div
        aria-hidden="true"
        className="animate-rays-spin absolute h-[150vmax] w-[150vmax]"
        style={{
          opacity: isX1000 ? 0.5 : isEpic ? 0.36 : 0.22,
          background: isX1000
            ? 'repeating-conic-gradient(from 0deg, rgba(255,215,0,0.7) 0deg 7deg, rgba(244,114,182,0.25) 7deg 13deg, transparent 13deg 22deg)'
            : `repeating-conic-gradient(from 0deg, ${visual.glowColor} 0deg 6deg, transparent 6deg 22deg)`,
        }}
      />

      <div className="animate-pop-in relative z-10 flex flex-col items-center text-center">
        <span className="mb-1 text-xs sm:text-sm font-display font-bold tracking-[0.28em] text-amber-200">
          {isX1000 ? 'EXCEPTIONAL X1000 JACKPOT' : `${banner.rarity.toUpperCase()} MULTIPLIER`}
        </span>

        <div
          className={`bg-gradient-to-b ${visual.gradientClass} bg-clip-text font-display font-black leading-none text-transparent ${
            isX1000
              ? 'text-[6.5rem] sm:text-[10rem]'
              : isEpic
                ? 'text-[5.5rem] sm:text-[8.5rem]'
                : 'text-[4.5rem] sm:text-[6.8rem]'
          }`}
          style={{
            filter: `drop-shadow(0 0 42px ${visual.glowColor})`,
          }}
        >
          {visual.label}
        </div>

        {banner.hadWin ? (
          <div className="mt-3 rounded-xl border border-amber-300/70 bg-[#19042c]/92 px-6 py-3 shadow-2xl">
            <span className="font-mono text-sm sm:text-xl font-bold tabular-nums text-amber-100">
              {banner.baseWin.toLocaleString()} × {banner.value} ={' '}
              <AnimatedCounter
                value={banner.finalWin}
                durationMs={isX1000 ? 1800 : 950}
                suffix=" Credits"
                playTicks={banner.value >= 50}
                className="text-yellow-300"
              />
            </span>
          </div>
        ) : (
          <p className="mt-3 text-sm font-medium text-purple-100/85">
            No winning combination on this spin — payout remains 0 credits.
          </p>
        )}
      </div>
    </div>
  );
}
