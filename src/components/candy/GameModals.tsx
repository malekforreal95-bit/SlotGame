import React, { useState } from 'react';
import {
  Check,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AutoplayConfig,
  BetConfig,
  CandySymbol,
  GameStats,
  RoundHistoryEntry,
  SettingsConfig,
} from '../../candy/types';
import {
  BET_LEVEL_MAX,
  BET_LEVEL_MIN,
  COIN_VALUE_STEPS,
  formatCredits,
  getBaseBet,
  getBuyFeatureCost,
  getEffectiveBet,
} from '../../candy/BetManager';
import { MULTIPLIER_REGISTRY } from '../../candy/MultiplierEngine';
import {
  BONUS_LOLLIPOP_ASSET,
  getClusterPayout,
  getScatterPayout,
  SYMBOL_REGISTRY,
} from '../../candy/SymbolRegistry';

const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ title, onClose, children, maxWidth = 'max-w-[380px]' }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 px-4 py-4 backdrop-blur-[3px]"
    onClick={onClose}
  >
    <div
      className={`candy-modal-panel relative w-full ${maxWidth} max-h-[86dvh] flex flex-col rounded-2xl text-white overflow-hidden animate-win-pop-in`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-white/12 px-5 py-3.5 bg-white/[0.04]">
        <h2 className="candy-font text-[19px] font-bold tracking-wide text-[#ffe066]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition cursor-pointer"
          aria-label="Close modal"
        >
          <X className="h-4.5 w-4.5" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 py-4">{children}</div>
    </div>
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between py-2.5 text-left cursor-pointer border-b border-white/8 last:border-b-0"
  >
    <div className="pr-3">
      <div className="text-[13px] font-extrabold tracking-wide text-white">{label}</div>
      {description && <div className="text-[11px] font-semibold text-white/60">{description}</div>}
    </div>
    <span
      className={`relative flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
        checked ? 'bg-[#56d618]' : 'bg-white/22'
      }`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);

// ─── BUY FEATURE CONFIRMATION ───────────────────────────────────────
export const BuyFeatureModal: React.FC<{
  betConfig: BetConfig;
  credits: number;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ betConfig, credits, onConfirm, onClose }) => {
  const cost = getBuyFeatureCost(betConfig);
  const canAfford = credits + 1e-9 >= cost;
  return (
    <ModalShell title="BUY FREE SPINS" onClose={onClose} maxWidth="max-w-[350px]">
      <div className="flex flex-col items-center text-center gap-3">
        <img
          src={SYMBOL_REGISTRY[CandySymbol.SCATTER].asset}
          alt="Swirl Lollipop Scatter"
          referrerPolicy="no-referrer"
          className="h-24 w-24 object-contain drop-shadow-[0_6px_14px_rgba(255,80,170,0.65)] animate-candy-float"
        />
        <p className="text-[15px] font-extrabold leading-snug text-white">
          Are you sure you want to purchase{' '}
          <span className="text-[#ffe066]">10 FREE SPINS</span> at the cost of{' '}
          <span className="font-mono text-[#7dff6b]">{formatCredits(cost)}</span> credits?
        </p>
        <p className="text-[11px] font-semibold text-white/65">
          Cost is 100× your base bet ({formatCredits(getBaseBet(betConfig))}). Virtual demo credits only.
        </p>
        {!canAfford && (
          <div className="w-full rounded-xl bg-rose-500/20 border border-rose-400/50 px-3 py-2 text-[12px] font-bold text-rose-200">
            Insufficient credits. Lower your bet or refill demo credits in Settings.
          </div>
        )}
        <div className="mt-2 grid w-full grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#ff5e6c] to-[#cc1c32] py-3 text-[14px] font-black tracking-wide text-white shadow-[0_4px_0_#7a0a18] active:translate-y-0.5 cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={3} />
            NO
          </button>
          <button
            type="button"
            disabled={!canAfford}
            onClick={onConfirm}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#7be828] to-[#349c06] py-3 text-[14px] font-black tracking-wide text-white shadow-[0_4px_0_#1c5c02] active:translate-y-0.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Check className="h-5 w-5" strokeWidth={3} />
            YES
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

// ─── AUTOPLAY MODAL ─────────────────────────────────────────────────
const AUTOSPIN_STEPS = [10, 25, 50, 100, 250, 500, 1000];

export const AutoplayModal: React.FC<{
  initial: AutoplayConfig;
  onStart: (config: Partial<AutoplayConfig>, totalSpins: number) => void;
  onClose: () => void;
}> = ({ initial, onStart, onClose }) => {
  const [turboSpin, setTurboSpin] = useState(initial.turboSpin);
  const [quickSpin, setQuickSpin] = useState(initial.quickSpin);
  const [skipScreens, setSkipScreens] = useState(initial.skipScreens);
  const [stopOnBonus, setStopOnBonus] = useState(initial.stopOnBonus);
  const [stopOnBigWin, setStopOnBigWin] = useState(initial.stopOnBigWin);
  const [stepIdx, setStepIdx] = useState(() => {
    const found = AUTOSPIN_STEPS.indexOf(initial.totalSpins);
    return found >= 0 ? found : 2;
  });
  const count = AUTOSPIN_STEPS[stepIdx];

  return (
    <ModalShell title="AUTOPLAY SETTINGS" onClose={onClose}>
      <div className="flex flex-col gap-1">
        <ToggleRow
          label="TURBO SPIN"
          description="Fastest drop & tumble speed"
          checked={turboSpin}
          onChange={(v) => {
            setTurboSpin(v);
            if (v) setQuickSpin(true);
          }}
        />
        <ToggleRow
          label="QUICK SPIN"
          description="Snappier animations between cascades"
          checked={quickSpin}
          onChange={(v) => {
            setQuickSpin(v);
            if (!v) setTurboSpin(false);
          }}
        />
        <ToggleRow
          label="SKIP SCREENS"
          description="Auto-dismiss Big Win & Bonus cards faster"
          checked={skipScreens}
          onChange={setSkipScreens}
        />
        <ToggleRow
          label="STOP ON FREE SPINS"
          description="Pause autoplay when bonus triggers"
          checked={stopOnBonus}
          onChange={setStopOnBonus}
        />
        <ToggleRow
          label="STOP ON BIG WIN"
          description="Pause when hitting 15×+ win"
          checked={stopOnBigWin}
          onChange={setStopOnBigWin}
        />

        <div className="mt-4 pt-3 border-t border-white/12">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-extrabold tracking-wider text-white/80">
              NUMBER OF AUTOSPINS
            </span>
            <span className="candy-font text-[20px] font-bold text-[#ffe066] font-mono">
              {count}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={AUTOSPIN_STEPS.length - 1}
            step={1}
            value={stepIdx}
            onChange={(e) => setStepIdx(Number(e.target.value))}
            className="candy-slider w-full"
          />
          <div className="flex justify-between text-[10px] font-bold text-white/45 mt-1.5 font-mono">
            {AUTOSPIN_STEPS.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onStart(
              { turboSpin, quickSpin, skipScreens, stopOnBonus, stopOnBigWin },
              count,
            )
          }
          className="mt-5 w-full rounded-xl bg-gradient-to-b from-[#7be828] to-[#349c06] py-3.5 text-[15px] font-black tracking-wide text-white shadow-[0_4px_0_#1c5c02] active:translate-y-0.5 cursor-pointer"
        >
          START AUTOPLAY ({count})
        </button>
      </div>
    </ModalShell>
  );
};

// ─── BET SETTINGS MODAL ─────────────────────────────────────────────
export const BetModal: React.FC<{
  betConfig: BetConfig;
  locked: boolean;
  onChange: (next: Partial<BetConfig>) => void;
  onMaxBet: () => void;
  onClose: () => void;
}> = ({ betConfig, locked, onChange, onMaxBet, onClose }) => {
  const coinIdx = Math.max(0, COIN_VALUE_STEPS.indexOf(betConfig.coinValue as typeof COIN_VALUE_STEPS[number]));
  const totalBet = getEffectiveBet(betConfig);

  const adjustLevel = (delta: 1 | -1) => {
    const next = Math.max(BET_LEVEL_MIN, Math.min(BET_LEVEL_MAX, betConfig.betLevel + delta));
    onChange({ betLevel: next });
  };
  const adjustCoin = (delta: 1 | -1) => {
    const nextIdx = Math.max(0, Math.min(COIN_VALUE_STEPS.length - 1, coinIdx + delta));
    onChange({ coinValue: COIN_VALUE_STEPS[nextIdx] });
  };

  return (
    <ModalShell title="BET SETTINGS" onClose={onClose} maxWidth="max-w-[340px]">
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-full bg-white/10 px-4 py-1 text-[12px] font-extrabold tracking-wider text-[#ffe066]">
          BET MULTIPLIER {betConfig.doubleChance ? '25× (DOUBLE CHANCE)' : '20×'}
        </div>

        {/* Bet Level 1-10 */}
        <div className="w-full">
          <div className="text-center text-[12px] font-extrabold tracking-wider text-white/75 mb-1.5">
            BET LEVEL
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={locked || betConfig.betLevel <= BET_LEVEL_MIN}
              onClick={() => adjustLevel(-1)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 cursor-pointer"
            >
              <Minus className="h-5 w-5" strokeWidth={3} />
            </button>
            <div className="flex-1 rounded-xl bg-black/35 border border-white/15 py-2 text-center font-mono text-[20px] font-extrabold text-white">
              {betConfig.betLevel}
            </div>
            <button
              type="button"
              disabled={locked || betConfig.betLevel >= BET_LEVEL_MAX}
              onClick={() => adjustLevel(1)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-5 w-5" strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Coin Value */}
        <div className="w-full">
          <div className="text-center text-[12px] font-extrabold tracking-wider text-white/75 mb-1.5">
            COIN VALUE
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={locked || coinIdx <= 0}
              onClick={() => adjustCoin(-1)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 cursor-pointer"
            >
              <Minus className="h-5 w-5" strokeWidth={3} />
            </button>
            <div className="flex-1 rounded-xl bg-black/35 border border-white/15 py-2 text-center font-mono text-[20px] font-extrabold text-white">
              {formatCredits(betConfig.coinValue)}
            </div>
            <button
              type="button"
              disabled={locked || coinIdx >= COIN_VALUE_STEPS.length - 1}
              onClick={() => adjustCoin(1)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-5 w-5" strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Total Bet */}
        <div className="w-full rounded-xl bg-black/45 border border-[#ffe066]/35 py-2.5 text-center">
          <div className="text-[11px] font-extrabold tracking-wider text-[#ffe066]">TOTAL BET</div>
          <div className="font-mono text-[24px] font-extrabold text-white">
            {formatCredits(totalBet)}
          </div>
        </div>

        <button
          type="button"
          disabled={locked}
          onClick={() => {
            onMaxBet();
            onClose();
          }}
          className="w-full rounded-xl bg-gradient-to-b from-[#7be828] to-[#349c06] py-3 text-[14px] font-black tracking-wide text-white shadow-[0_4px_0_#1c5c02] active:translate-y-0.5 disabled:opacity-45 cursor-pointer"
        >
          BET MAX
        </button>
      </div>
    </ModalShell>
  );
};

// ─── SYSTEM SETTINGS MODAL ──────────────────────────────────────────
export const SettingsModal: React.FC<{
  settings: SettingsConfig;
  totalBet: number;
  betLocked: boolean;
  onUpdate: (partial: Partial<SettingsConfig>) => void;
  onStepBet: (dir: 1 | -1) => void;
  onRefillCredits: () => void;
  onClose: () => void;
}> = ({ settings, totalBet, betLocked, onUpdate, onStepBet, onRefillCredits, onClose }) => (
  <ModalShell title="SYSTEM SETTINGS" onClose={onClose}>
    <div className="flex flex-col gap-1">
      <ToggleRow
        label="SOUND EFFECTS"
        description="Original cinematic studio casino audio engine"
        checked={settings.soundEnabled}
        onChange={(v) => onUpdate({ soundEnabled: v })}
      />
      <ToggleRow
        label="BACKGROUND MUSIC"
        description="Separate loop slot: assets/audio/background-music.mp3"
        checked={settings.musicEnabled}
        onChange={(v) => onUpdate({ musicEnabled: v })}
      />
      <div className="flex items-center gap-3 py-2 border-b border-white/8">
        {settings.soundEnabled && settings.masterVolume > 0 ? (
          <Volume2 className="h-4 w-4 text-[#ffe066] shrink-0" />
        ) : (
          <VolumeX className="h-4 w-4 text-white/40 shrink-0" />
        )}
        <span className="text-[11px] font-bold text-white/80 w-14 shrink-0">MASTER</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.masterVolume}
          onChange={(e) => onUpdate({ masterVolume: Number(e.target.value) })}
          className="candy-slider flex-1"
          aria-label="Master Volume"
        />
        <span className="w-8 text-right font-mono text-[10px] font-bold text-[#ffe066]">
          {Math.round(settings.masterVolume * 100)}%
        </span>
      </div>
      <div className="flex items-center gap-3 py-2 border-b border-white/8">
        <span className="w-4 shrink-0" />
        <span className="text-[11px] font-bold text-white/70 w-14 shrink-0">SFX</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.sfxVolume}
          onChange={(e) => onUpdate({ sfxVolume: Number(e.target.value) })}
          className="candy-slider flex-1"
          aria-label="Sound Effects Volume"
        />
        <span className="w-8 text-right font-mono text-[10px] font-bold text-white/80">
          {Math.round(settings.sfxVolume * 100)}%
        </span>
      </div>
      <div className="flex items-center gap-3 py-2 border-b border-white/8">
        <span className="w-4 shrink-0" />
        <span className="text-[11px] font-bold text-white/70 w-14 shrink-0">MUSIC</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.musicVolume}
          onChange={(e) => onUpdate({ musicVolume: Number(e.target.value) })}
          className="candy-slider flex-1"
          aria-label="Background Music Volume"
        />
        <span className="w-8 text-right font-mono text-[10px] font-bold text-white/80">
          {Math.round(settings.musicVolume * 100)}%
        </span>
      </div>
      <ToggleRow
        label="BATTERY SAVER"
        description="Reduce particles & DPR for mobile efficiency"
        checked={settings.batterySaver}
        onChange={(v) => onUpdate({ batterySaver: v })}
      />
      <ToggleRow
        label="REDUCED MOTION"
        description="Faster subtle transitions without bursts"
        checked={settings.reducedMotion}
        onChange={(v) => onUpdate({ reducedMotion: v })}
      />
      <ToggleRow
        label="SPIN BUTTON LOCK"
        description="Require holding slightly to prevent accidental taps"
        checked={settings.spinButtonLock}
        onChange={(v) => onUpdate({ spinButtonLock: v })}
      />
      <ToggleRow
        label="VIBRATION"
        description="Light haptic feedback on big hits (supported devices)"
        checked={settings.vibration}
        onChange={(v) => onUpdate({ vibration: v })}
      />
      <ToggleRow
        label="SHOW INTRO SPLASH"
        description="Display twilight welcome screen on startup"
        checked={!settings.hideSplash}
        onChange={(v) => onUpdate({ hideSplash: !v })}
      />

      <div className="mt-3 pt-3 border-t border-white/12 flex items-center justify-between">
        <span className="text-[12px] font-extrabold text-white/75">TOTAL BET</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={betLocked}
            onClick={() => onStepBet(-1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 cursor-pointer"
          >
            <Minus className="h-4 w-4" strokeWidth={3} />
          </button>
          <span className="font-mono text-[15px] font-extrabold min-w-[72px] text-center">
            {formatCredits(totalBet)}
          </span>
          <button
            type="button"
            disabled={betLocked}
            onClick={() => onStepBet(1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={3} />
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={betLocked}
        onClick={onRefillCredits}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white/12 hover:bg-white/18 border border-white/20 py-2.5 text-[12px] font-extrabold tracking-wide text-[#ffe066] disabled:opacity-40 cursor-pointer"
      >
        <RotateCcw className="h-4 w-4" />
        RESET DEMO CREDITS (100,000.00)
      </button>
    </div>
  </ModalShell>
);

// ─── INFO / PAYTABLE / HISTORY MODAL ────────────────────────────────
export const InfoModal: React.FC<{
  betConfig: BetConfig;
  stats: GameStats;
  history: RoundHistoryEntry[];
  onClose: () => void;
}> = ({ betConfig, stats, history, onClose }) => {
  const [tab, setTab] = useState<'PAYTABLE' | 'RULES' | 'HISTORY'>('PAYTABLE');
  const baseBet = getBaseBet(betConfig);

  const regularOrder: CandySymbol[] = [
    CandySymbol.HEART,
    CandySymbol.PURPLE_SQUARE,
    CandySymbol.GREEN_PENTAGON,
    CandySymbol.BLUE_CANDY,
    CandySymbol.APPLE,
    CandySymbol.PLUM,
    CandySymbol.WATERMELON,
    CandySymbol.GRAPES,
    CandySymbol.BANANA,
  ];

  return (
    <ModalShell title="GAME INFO & PAYTABLE" onClose={onClose} maxWidth="max-w-[420px]">
      <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-black/35 p-1">
        {(['PAYTABLE', 'RULES', 'HISTORY'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-lg py-1.5 text-[11px] font-extrabold tracking-wider transition cursor-pointer ${
              tab === t ? 'bg-[#e82e8e] text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'PAYTABLE' && (
        <div className="flex flex-col gap-3">
          <div className="text-[11px] font-semibold text-white/75 text-center">
            Symbols pay anywhere on the 6×5 grid based on total visible count. Payouts shown for Base Bet{' '}
            <span className="font-mono text-[#ffe066]">{formatCredits(baseBet)}</span>:
          </div>

          <div className="grid grid-cols-3 gap-2">
            {regularOrder.map((sym) => {
              const meta = SYMBOL_REGISTRY[sym];
              return (
                <div
                  key={sym}
                  className="flex flex-col items-center rounded-xl bg-white/[0.06] border border-white/10 p-2 text-center"
                >
                  <img
                    src={meta.asset}
                    alt={meta.name}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 object-contain mb-1"
                  />
                  <div className="text-[10px] font-extrabold text-white/85 truncate w-full">
                    {meta.name}
                  </div>
                  <div className="mt-1 space-y-0.5 text-[9.5px] font-mono leading-tight text-white/80">
                    <div>
                      <span className="text-[#ffe066]">12+</span> {formatCredits(getClusterPayout(sym, 12, baseBet))}
                    </div>
                    <div>
                      <span className="text-[#ffe066]">10–11</span> {formatCredits(getClusterPayout(sym, 10, baseBet))}
                    </div>
                    <div>
                      <span className="text-[#ffe066]">8–9</span> {formatCredits(getClusterPayout(sym, 8, baseBet))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Scatter card */}
          <div className="flex items-center gap-3 rounded-xl bg-[#ff3b93]/18 border border-[#ff7bbf]/40 p-3">
            <img
              src={BONUS_LOLLIPOP_ASSET}
              alt="Bonus Lollipop Scatter"
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 object-contain"
            />
            <div className="text-[11px] font-bold leading-snug text-white/90">
              <div className="text-[#ffe066] font-extrabold">SCATTER — BONUS LOLLIPOP</div>
              <div>
                4+ Scatters trigger <span className="text-[#8eff6b]">10 FREE SPINS</span> (never counted as multiplier):
              </div>
              <div className="font-mono text-[10.5px] mt-0.5">
                6+: {formatCredits(getScatterPayout(6, baseBet))} · 5: {formatCredits(getScatterPayout(5, baseBet))} · 4:{' '}
                {formatCredits(getScatterPayout(4, baseBet))}
              </div>
            </div>
          </div>

          {/* All 11 Official Multiplier Bombs card */}
          <div className="rounded-xl bg-[#ffd54f]/12 border border-[#ffe066]/35 p-3">
            <div className="text-[11px] font-extrabold text-[#ffe066] text-center">
              MULTIPLIER BOMBS (FREE SPINS)
            </div>
            <div className="text-[10px] font-semibold text-white/80 text-center mt-0.5 mb-2">
              Sticky during tumbles. All unique bomb values sum additively and multiply winning tumble totals:
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {MULTIPLIER_REGISTRY.map((spec) => {
                const isLeg = spec.id === 'X1000';
                const isEpic = spec.rarityLabel === 'EPIC';
                return (
                  <div
                    key={spec.id}
                    className={`flex flex-col items-center rounded-lg p-1.5 border ${
                      isLeg
                        ? 'col-span-2 flex-row justify-center gap-2 bg-gradient-to-r from-[#ffcf33]/28 via-[#ff9d00]/28 to-[#ffcf33]/28 border-[#ffe866] shadow-[0_0_12px_rgba(255,215,64,0.35)]'
                        : isEpic
                          ? 'bg-[#b35cff]/18 border-[#d99bff]/45'
                          : 'bg-black/25 border-white/10'
                    }`}
                  >
                    <img
                      src={spec.asset}
                      alt={`${spec.id} multiplier bomb`}
                      referrerPolicy="no-referrer"
                      className={`${isLeg ? 'h-12 w-12' : 'h-10 w-10'} object-contain`}
                    />
                    <div className={isLeg ? 'text-left' : 'text-center'}>
                      <div
                        className={`font-mono font-extrabold leading-tight ${
                          isLeg ? 'text-[12px] text-[#fff176]' : 'text-[9.5px] text-white'
                        }`}
                      >
                        {spec.id} = ×{spec.value}
                      </div>
                      <div
                        className={`text-[8px] font-extrabold tracking-wider ${
                          isLeg
                            ? 'text-[#ffe066]'
                            : isEpic
                              ? 'text-[#e3b5ff]'
                              : 'text-white/55'
                        }`}
                      >
                        {isLeg ? 'ULTRA RARE' : spec.rarityLabel}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'RULES' && (
        <div className="space-y-3 text-[12px] font-semibold leading-relaxed text-white/85">
          <div>
            <div className="font-extrabold text-[#ffe066]">Tumble Feature</div>
            After every winning spin, winning clusters pop and vanish. Remaining symbols drop down via gravity and new symbols fall from above until no more 8+ winning clusters appear.
          </div>
          <div>
            <div className="font-extrabold text-[#ffe066]">Free Spins & Additive Multipliers</div>
            Landing 4+ Scatters triggers 10 Free Spins (3+ Scatters during bonus add +5 Free Spins). Rainbow Multiplier Bombs stay on the grid through tumbles; once tumbles end, all visible values sum additively and multiply the tumble win (only if the tumble win &gt; 0).
          </div>
          <div>
            <div className="font-extrabold text-[#ffe066]">Double Chance (25× Bet)</div>
            Turning Double Chance ON adds 25% to the active bet multiplier (20× → 25×) and raises Scatter spawn weight. Buy Feature is disabled while Double Chance is ON.
          </div>
          <div>
            <div className="font-extrabold text-[#ffe066]">Buy Feature (100× Base Bet)</div>
            Instantly starts a Free Spins trigger spin with 4+ guaranteed Lollipop Scatters for 100× your current base bet.
          </div>
          <div>
            <div className="font-extrabold text-[#ffe066]">RNG & Transparency</div>
            This entertainment game uses cryptographic randomness (Web Crypto API) with a virtual-credit demo wallet. Configured max win cap is 21,100× base bet. No real-money deposits, withdrawals, or wagering exist.
          </div>
        </div>
      )}

      {tab === 'HISTORY' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-white/[0.06] p-2">
              <div className="text-[10px] font-bold text-white/60">TOTAL SPINS</div>
              <div className="font-mono text-[15px] font-extrabold">{stats.totalSpins}</div>
            </div>
            <div className="rounded-xl bg-white/[0.06] p-2">
              <div className="text-[10px] font-bold text-white/60">BIGGEST WIN</div>
              <div className="font-mono text-[15px] font-extrabold text-[#ffe066]">
                {formatCredits(stats.biggestWin)}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.06] p-2">
              <div className="text-[10px] font-bold text-white/60">BONUS TRIGGERS</div>
              <div className="font-mono text-[15px] font-extrabold text-[#ff8fd0]">
                {stats.bonusTriggers}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.06] p-2">
              <div className="text-[10px] font-bold text-white/60">BEST MULTIPLIER</div>
              <div className="font-mono text-[15px] font-extrabold text-[#8eff6b]">
                {stats.bestMultiplier > 0 ? `${stats.bestMultiplier}×` : '—'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
            {history.length === 0 && (
              <div className="py-6 text-center text-[12px] font-bold text-white/45">
                No spins recorded yet.
              </div>
            )}
            {history.slice(0, 20).map((h) => (
              <div
                key={h.spinId}
                className="flex items-center justify-between rounded-lg bg-white/[0.05] px-3 py-2 text-[11px]"
              >
                <div>
                  <span className="font-extrabold text-white/90">
                    {h.mode === 'FREE_SPINS' ? 'FS' : 'BASE'}
                  </span>
                  <span className="ml-2 text-white/50 font-mono">
                    {h.tumbleCount} tumble{h.tumbleCount === 1 ? '' : 's'}
                    {h.multiplierSum > 0 ? ` · ${h.multiplierSum}×` : ''}
                  </span>
                </div>
                <div className={`font-mono font-extrabold ${h.win > 0 ? 'text-[#8eff6b]' : 'text-white/40'}`}>
                  {h.win > 0 ? `+${formatCredits(h.win)}` : '0.00'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ModalShell>
  );
};
