import {
  BookOpen,
  Minus,
  Plus,
  Repeat,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { GameState, SoundSettings } from '../engine/types';

interface ControlDeckProps {
  state: GameState;
  balance: number;
  bet: number;
  lastWin: number;
  turbo: boolean;
  autoSpinRemaining: number;
  sound: SoundSettings;
  isBonus: boolean;
  onSpin: () => void;
  onBetMinus: () => void;
  onBetPlus: () => void;
  onMaxBet: () => void;
  onToggleAuto: () => void;
  onToggleTurbo: () => void;
  onToggleMute: () => void;
  onOpenPaytable: () => void;
  onOpenSettings: () => void;
}

export function ControlDeck({
  state,
  balance,
  bet,
  lastWin,
  turbo,
  autoSpinRemaining,
  sound,
  isBonus,
  onSpin,
  onBetMinus,
  onBetPlus,
  onMaxBet,
  onToggleAuto,
  onToggleTurbo,
  onToggleMute,
  onOpenPaytable,
  onOpenSettings,
}: ControlDeckProps) {
  const isSpinning =
    state === GameState.SPINNING ||
    state === GameState.REEL_STOPPING ||
    state === GameState.CALCULATING ||
    state === GameState.BONUS_SPINNING;
  const controlsLocked = isSpinning || isBonus || state !== GameState.IDLE;

  return (
    <div className="w-full max-w-4xl rounded-2xl border border-amber-400/35 bg-gradient-to-b from-[#1e0734]/95 to-[#0c0216]/98 px-3 py-2.5 sm:px-5 sm:py-3 shadow-[0_12px_36px_rgba(0,0,0,0.75)]">
      {/* Meters row */}
      <div className="mb-2.5 grid grid-cols-3 gap-2 border-b border-purple-500/20 pb-2 text-center">
        <div>
          <div className="text-[10px] font-semibold tracking-[0.14em] text-amber-200/75">
            BALANCE
          </div>
          <div className="font-mono text-sm sm:text-lg font-bold tabular-nums text-white">
            {balance.toLocaleString()}
          </div>
        </div>
        <div className="border-x border-purple-500/20">
          <div className="text-[10px] font-semibold tracking-[0.14em] text-purple-200/75">
            {isBonus ? 'LOCKED BET' : 'BET'}
          </div>
          <div className="font-mono text-sm sm:text-lg font-bold tabular-nums text-amber-300">
            {bet.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-[0.14em] text-fuchsia-200/80">
            WIN
          </div>
          <div
            className={`font-mono text-sm sm:text-lg font-bold tabular-nums ${
              lastWin > 0 ? 'text-yellow-300' : 'text-purple-100/60'
            }`}
          >
            {lastWin.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Interactive buttons row */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        {/* Left: Bet Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onBetMinus}
            disabled={controlsLocked}
            aria-label="Decrease bet"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/35 bg-[#2a0945] text-amber-200 transition hover:border-amber-300 hover:bg-[#3a0d5c] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <Minus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onBetPlus}
            disabled={controlsLocked}
            aria-label="Increase bet"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/35 bg-[#2a0945] text-amber-200 transition hover:border-amber-300 hover:bg-[#3a0d5c] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <Plus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onMaxBet}
            disabled={controlsLocked}
            className="h-11 cursor-pointer rounded-xl border border-amber-400/45 bg-[#2a0945] px-3 text-[11px] sm:text-xs font-display font-bold tracking-wider text-amber-200 transition hover:border-amber-300 hover:bg-[#3a0d5c] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            MAX BET
          </button>
        </div>

        {/* Center: Primary Illuminated SPIN Button */}
        <button
          type="button"
          onClick={onSpin}
          disabled={isSpinning || state === GameState.BONUS_TRIGGERED || state === GameState.BONUS_SUMMARY}
          aria-label="Spin reels"
          className="velora-spin-btn flex h-14 min-w-[132px] sm:h-16 sm:min-w-[168px] cursor-pointer items-center justify-center gap-2 rounded-full px-6 font-display text-base sm:text-lg font-black tracking-[0.14em] text-[#2b0f05] disabled:cursor-not-allowed disabled:opacity-65 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
        >
          <RotateCw className={`h-5 w-5 ${isSpinning ? 'animate-spin' : ''}`} />
          <span>{isBonus ? 'FREE' : isSpinning ? 'SPIN...' : 'SPIN'}</span>
        </button>

        {/* Right: Auto, Turbo, Sound, Paytable, Settings */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleAuto}
            disabled={isBonus}
            aria-label={autoSpinRemaining > 0 ? 'Stop auto spin' : 'Start auto spin'}
            className={`flex h-11 cursor-pointer items-center gap-1 rounded-xl border px-2.5 text-[11px] sm:text-xs font-semibold transition whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-amber-300 ${
              autoSpinRemaining > 0
                ? 'border-fuchsia-400 bg-fuchsia-600/35 text-fuchsia-100'
                : 'border-amber-400/30 bg-[#23073a] text-purple-100 hover:border-amber-300/70'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>{autoSpinRemaining > 0 ? `STOP (${autoSpinRemaining})` : 'AUTO'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTurbo}
            aria-label={turbo ? 'Disable turbo mode' : 'Enable turbo mode'}
            title="Turbo Mode"
            className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border transition focus-visible:outline-2 focus-visible:outline-amber-300 ${
              turbo
                ? 'border-amber-300 bg-amber-500/30 text-yellow-200'
                : 'border-amber-400/30 bg-[#23073a] text-purple-100 hover:border-amber-300/70'
            }`}
          >
            <Zap className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={sound.muted ? 'Unmute audio' : 'Mute audio'}
            title="Sound"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/30 bg-[#23073a] text-purple-100 transition hover:border-amber-300/70 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            {sound.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-200" />}
          </button>

          <button
            type="button"
            onClick={onOpenPaytable}
            aria-label="Open paytable and rules"
            title="Paytable & Rules"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/30 bg-[#23073a] text-purple-100 transition hover:border-amber-300/70 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <BookOpen className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings and statistics"
            title="Settings"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-amber-400/30 bg-[#23073a] text-purple-100 transition hover:border-amber-300/70 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
