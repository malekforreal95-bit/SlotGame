import { FreeSpinState } from '../engine/types';

interface BonusBannerProps {
  freeSpins: FreeSpinState;
}

export function BonusBanner({ freeSpins }: BonusBannerProps) {
  return (
    <div
      className="grid w-full max-w-4xl grid-cols-4 gap-1.5 sm:gap-3 rounded-xl border border-amber-300/60 bg-gradient-to-r from-[#2c0640]/95 via-[#431052]/95 to-[#2c0640]/95 px-2.5 py-2 sm:px-5 sm:py-2.5 shadow-[0_0_28px_rgba(250,204,21,0.3)]"
      aria-label="Bonus Round Status"
    >
      <div className="flex flex-col items-center text-center">
        <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-amber-200/80">
          Free Spins Left
        </span>
        <span className="font-mono text-base sm:text-2xl font-bold tabular-nums text-yellow-300">
          {freeSpins.remainingSpins}
        </span>
      </div>

      <div className="flex flex-col items-center text-center border-l border-amber-400/20">
        <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-fuchsia-200/85">
          Multiplier
        </span>
        <span className="font-display text-base sm:text-2xl font-black tabular-nums text-fuchsia-300">
          {freeSpins.currentMultiplier ? `X${freeSpins.currentMultiplier}` : '—'}
        </span>
      </div>

      <div className="flex flex-col items-center text-center border-l border-amber-400/20">
        <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-amber-200/80">
          Bonus Win
        </span>
        <span className="font-mono text-sm sm:text-2xl font-bold tabular-nums text-amber-300">
          {freeSpins.accumulatedWin.toLocaleString()}
        </span>
      </div>

      <div className="flex flex-col items-center text-center border-l border-amber-400/20">
        <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-purple-200/75">
          Locked Bet
        </span>
        <span className="font-mono text-sm sm:text-2xl font-bold tabular-nums text-white">
          {freeSpins.lockedBet.toLocaleString()}
        </span>
      </div>
    </div>
  );
}
