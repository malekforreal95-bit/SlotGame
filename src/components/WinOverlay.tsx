import { EngineSnapshot, GameState } from '../engine/types';
import { AnimatedCounter } from './AnimatedCounter';

interface WinOverlayProps {
  snapshot: EngineSnapshot;
  onStartBonus: () => void;
  onCollectBonus: () => void;
}

export function WinOverlay({ snapshot, onStartBonus, onCollectBonus }: WinOverlayProps) {
  const { state, lastResult, freeSpins } = snapshot;

  // 1. Cinematic Bonus Triggered Moment (all reels stopped, 4+ scatters lit, rays sweep in)
  if (state === GameState.BONUS_TRIGGERED) {
    return (
      <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden bg-black/58 px-6">
        <div
          aria-hidden="true"
          className="animate-rays-spin absolute h-[140vmax] w-[140vmax] opacity-35"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(253,224,71,0.5) 0deg 8deg, transparent 8deg 24deg)',
          }}
        />
        <div className="animate-pop-in relative z-10 flex flex-col items-center text-center">
          <span className="text-xs sm:text-sm font-display font-bold tracking-[0.32em] text-amber-200">
            {lastResult?.scatterWin.totalTriggerCount ?? 4} BONUS / SCATTER SYMBOLS
          </span>
          <h2 className="velora-gold-text mt-2 font-display text-4xl sm:text-6xl font-black tracking-wide drop-shadow-[0_10px_28px_rgba(0,0,0,0.9)]">
            BONUS ACTIVATED
          </h2>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-black tracking-wider text-fuchsia-300 drop-shadow-[0_0_24px_rgba(232,121,249,0.85)]">
            15 FREE SPINS
          </p>
        </div>
      </div>
    );
  }

  // 2. Bonus Intro / Resume Modal
  if (state === GameState.BONUS_INTRO) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/80 px-4">
        <div
          aria-hidden="true"
          className="animate-rays-spin pointer-events-none absolute h-[140vmax] w-[140vmax] opacity-20"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(250,204,21,0.45) 0deg 7deg, transparent 7deg 22deg)',
          }}
        />
        <div className="animate-pop-in relative z-10 w-full max-w-md rounded-2xl border-2 border-amber-300/85 bg-gradient-to-b from-[#340a4d] to-[#11031e] p-6 sm:p-8 text-center shadow-[0_0_90px_rgba(250,204,21,0.4)]">
          <p className="text-xs font-semibold tracking-[0.26em] text-fuchsia-300">
            Velora Bonus Round
          </p>
          <h2 className="velora-gold-text mt-2 font-display text-3xl sm:text-4xl font-black">
            {freeSpins.completedSpins > 0 ? 'RESUME BONUS' : '15 FREE SPINS'}
          </h2>
          <p className="mt-3 text-sm text-purple-100/85">
            {freeSpins.completedSpins > 0
              ? `You have ${freeSpins.remainingSpins} Free Spins remaining.`
              : 'Every Free Spin rolls an independent multiplier from X3 up to X1000. No credits are deducted during Bonus Mode.'}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-amber-400/25 bg-black/35 p-3">
            <div>
              <div className="text-[11px] text-purple-200/70">Locked Bet</div>
              <div className="font-mono text-lg font-bold tabular-nums text-white">
                {freeSpins.lockedBet.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-purple-200/70">Multipliers</div>
              <div className="font-display text-lg font-bold text-amber-300">
                X3 – X1000
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartBonus}
            className="velora-spin-btn mt-6 min-h-[52px] w-full cursor-pointer rounded-full px-6 py-3 font-display text-base font-black tracking-[0.12em] text-[#2b0f05] focus-visible:outline-2 focus-visible:outline-white"
          >
            {freeSpins.completedSpins > 0 ? 'CONTINUE FREE SPINS' : 'START 15 FREE SPINS'}
          </button>
        </div>
      </div>
    );
  }

  // 3. Bonus Completed Summary Modal with Animated Rolling Counter
  if (state === GameState.BONUS_SUMMARY) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/84 px-4">
        <div
          aria-hidden="true"
          className="animate-rays-spin pointer-events-none absolute h-[140vmax] w-[140vmax] opacity-28"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(250,204,21,0.5) 0deg 6deg, transparent 6deg 20deg)',
          }}
        />
        <div className="animate-pop-in relative z-10 w-full max-w-md rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-[#3b0c4f] via-[#210536] to-[#0f021c] p-6 sm:p-8 text-center shadow-[0_0_96px_rgba(250,204,21,0.48)]">
          <p className="text-xs font-semibold tracking-[0.26em] text-amber-200/90">
            All 15 Free Spins Played
          </p>
          <h2 className="velora-gold-text mt-2 font-display text-3xl sm:text-4xl font-black">
            BONUS COMPLETED
          </h2>

          <div className="mt-5 rounded-xl border border-amber-400/45 bg-black/48 px-4 py-4">
            <div className="text-xs font-medium text-amber-200/80">Total Bonus Winnings</div>
            <div className="mt-1 font-mono text-3xl sm:text-4xl font-bold tabular-nums text-yellow-300">
              <AnimatedCounter
                value={freeSpins.accumulatedWin}
                durationMs={1250}
                playTicks={freeSpins.accumulatedWin > 0}
              />
            </div>
            <div className="mt-1 text-xs text-purple-200/75">
              Virtual Credits · Best Multiplier:{' '}
              <span className="font-bold text-fuchsia-300">
                {freeSpins.bestMultiplier ? `X${freeSpins.bestMultiplier}` : '—'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onCollectBonus}
            className="velora-spin-btn mt-6 min-h-[52px] w-full cursor-pointer rounded-full px-6 py-3 font-display text-base font-black tracking-[0.12em] text-[#2b0f05] focus-visible:outline-2 focus-visible:outline-white"
          >
            {freeSpins.accumulatedWin > 0 ? 'COLLECT WINNINGS' : 'RETURN TO GAME'}
          </button>
        </div>
      </div>
    );
  }

  // 4. Normal Game Big / Mega / Super Win & Jackpot presentation with animated counter & light rays
  if (
    state === GameState.WIN_PRESENTATION &&
    lastResult &&
    (lastResult.winTier === 'BIG' ||
      lastResult.winTier === 'MEGA' ||
      lastResult.winTier === 'SUPER' ||
      lastResult.jackpotWin !== null)
  ) {
    const isSuper = lastResult.winTier === 'SUPER' || lastResult.jackpotWin !== null;
    const isMega = lastResult.winTier === 'MEGA';
    const label = lastResult.jackpotWin
      ? `${lastResult.jackpotWin.tier} JACKPOT`
      : lastResult.winTier === 'SUPER'
        ? 'SUPER WIN'
        : lastResult.winTier === 'MEGA'
          ? 'MEGA WIN'
          : 'BIG WIN';

    return (
      <div
        className={`pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden px-6 ${
          isSuper ? 'bg-black/68' : isMega ? 'bg-black/52' : 'bg-black/38'
        }`}
      >
        {(isMega || isSuper) && (
          <div
            aria-hidden="true"
            className="animate-rays-spin absolute h-[140vmax] w-[140vmax]"
            style={{
              opacity: isSuper ? 0.38 : 0.24,
              background: isSuper
                ? 'repeating-conic-gradient(from 0deg, rgba(255,220,90,0.6) 0deg 8deg, rgba(232,121,249,0.22) 8deg 14deg, transparent 14deg 24deg)'
                : 'repeating-conic-gradient(from 0deg, rgba(250,204,21,0.5) 0deg 7deg, transparent 7deg 22deg)',
            }}
          />
        )}

        <div
          className={`animate-pop-in relative z-10 flex flex-col items-center rounded-2xl border-2 border-amber-300/85 bg-[#1a052d]/92 px-9 py-6 text-center shadow-[0_0_85px_rgba(250,204,21,0.52)] ${
            isSuper ? 'scale-105' : ''
          }`}
        >
          <h2
            className={`velora-gold-text font-display font-black tracking-wide ${
              isSuper ? 'text-5xl sm:text-6xl' : 'text-4xl sm:text-5xl'
            }`}
          >
            {label}
          </h2>
          {lastResult.jackpotWin && (
            <p className="mt-1 text-xs font-medium text-fuchsia-200">
              {lastResult.jackpotWin.reason}
            </p>
          )}
          <div className="mt-2 font-mono text-3xl sm:text-5xl font-bold tabular-nums text-yellow-300">
            <AnimatedCounter
              value={lastResult.finalTotalWin}
              durationMs={isSuper ? 1850 : isMega ? 1400 : 950}
              prefix="+"
              playTicks
            />
          </div>
          <span className="mt-1 text-[11px] text-amber-100/75">Virtual Credits</span>
        </div>
      </div>
    );
  }

  return null;
}
