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
import { PWAInstallButton } from './PWAInstallButton';
import {
  AutoplayConfig,
  BetConfig,
  CandySymbol,
  GameStats,
  RoundHistoryEntry,
  SettingsConfig,
  WinHighlightEntry,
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
    className="fixed inset-0 z-40 flex items-center justify-center bg-[#6e2850]/38 px-4 py-4 backdrop-blur-[4px]"
    onClick={onClose}
  >
    <div
      className={`candy-modal-panel relative w-full ${maxWidth} max-h-[86dvh] flex flex-col rounded-3xl text-[#471638] overflow-hidden animate-win-pop-in`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-[#f5c4db] px-5 py-3.5 bg-gradient-to-r from-[#ffeff6] via-[#fff8eb] to-[#ffeff6]">
        <h2 className="candy-font text-[19px] font-bold tracking-wide text-[#c2186e]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#f5b3d2] text-[#b01c68] hover:bg-[#ffe3f1] transition cursor-pointer shadow-sm"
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
    className="flex w-full items-center justify-between py-2.5 text-left cursor-pointer border-b border-[#f7d4e5] last:border-b-0"
  >
    <div className="pr-3">
      <div className="text-[13px] font-extrabold tracking-wide text-[#571840]">{label}</div>
      {description && <div className="text-[11px] font-semibold text-[#8a4d70]">{description}</div>}
    </div>
    <span
      className={`relative flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors shadow-inner ${
        checked ? 'bg-gradient-to-r from-[#67e838] to-[#24b526]' : 'bg-[#e8ccd9]'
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
          className="h-24 w-24 object-contain drop-shadow-[0_8px_14px_rgba(218,52,134,0.42)] animate-candy-float"
        />
        <p className="text-[15px] font-extrabold leading-snug text-[#4d163b]">
          Are you sure you want to purchase{' '}
          <span className="text-[#d41e76]">10 FREE SPINS</span> at the cost of{' '}
          <span className="font-mono text-[#1b9126]">{formatCredits(cost)}</span>?
        </p>
        <p className="text-[11px] font-semibold text-[#874c6e]">
          Cost is 100× your base bet ({formatCredits(getBaseBet(betConfig))}). Virtual demo balance only.
        </p>
        {!canAfford && (
          <div className="w-full rounded-xl bg-[#ffe6eb] border border-[#f59cb0] px-3 py-2 text-[12px] font-bold text-[#b81c40]">
            Insufficient credits. Lower your bet or refill demo credits in Settings.
          </div>
        )}
        <div className="mt-2 grid w-full grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#ff7a88] to-[#e62545] py-3 text-[14px] font-black tracking-wide text-white border-2 border-[#fffaf2] shadow-[0_4px_0_#a3122a] active:translate-y-0.5 cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={3} />
            NO
          </button>
          <button
            type="button"
            disabled={!canAfford}
            onClick={onConfirm}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#8cf554] to-[#24ad1e] py-3 text-[14px] font-black tracking-wide text-white border-2 border-[#fffaf2] shadow-[0_4px_0_#136e10] active:translate-y-0.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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

        <div className="mt-4 pt-3 border-t border-[#f5c4db]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-extrabold tracking-wider text-[#6f2c5b]">
              NUMBER OF AUTOSPINS
            </span>
            <span className="candy-font text-[20px] font-bold text-[#d41e76] font-mono">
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
          <div className="flex justify-between text-[10px] font-bold text-[#9c6082] mt-1.5 font-mono">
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
          className="mt-5 w-full rounded-2xl bg-gradient-to-b from-[#8cf554] to-[#24ad1e] py-3.5 text-[15px] font-black tracking-wide text-white border-2 border-[#fffaf2] shadow-[0_4px_0_#136e10] active:translate-y-0.5 cursor-pointer"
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
        <div className="rounded-full bg-[#ffe8f3] border border-[#f5b4d3] px-4 py-1 text-[12px] font-extrabold tracking-wider text-[#c2186e]">
          BET MULTIPLIER {betConfig.doubleChance ? '25× (DOUBLE CHANCE)' : '20×'}
        </div>

        {/* Bet Level 1-10 */}
        <div className="w-full">
          <div className="text-center text-[12px] font-extrabold tracking-wider text-[#7d3b63] mb-1.5">
            BET LEVEL
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={locked || betConfig.betLevel <= BET_LEVEL_MIN}
              onClick={() => adjustLevel(-1)}
              className="luxury-round-btn flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-35 cursor-pointer"
            >
              <Minus className="h-5 w-5" strokeWidth={3} />
            </button>
            <div className="flex-1 rounded-2xl bg-white border-2 border-[#f5c4db] py-2 text-center font-mono text-[20px] font-extrabold text-[#471638] shadow-inner">
              {betConfig.betLevel}
            </div>
            <button
              type="button"
              disabled={locked || betConfig.betLevel >= BET_LEVEL_MAX}
              onClick={() => adjustLevel(1)}
              className="luxury-round-btn flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-5 w-5" strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Coin Value */}
        <div className="w-full">
          <div className="text-center text-[12px] font-extrabold tracking-wider text-[#7d3b63] mb-1.5">
            COIN VALUE
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={locked || coinIdx <= 0}
              onClick={() => adjustCoin(-1)}
              className="luxury-round-btn flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-35 cursor-pointer"
            >
              <Minus className="h-5 w-5" strokeWidth={3} />
            </button>
            <div className="flex-1 rounded-2xl bg-white border-2 border-[#f5c4db] py-2 text-center font-mono text-[20px] font-extrabold text-[#471638] shadow-inner">
              {formatCredits(betConfig.coinValue)}
            </div>
            <button
              type="button"
              disabled={locked || coinIdx >= COIN_VALUE_STEPS.length - 1}
              onClick={() => adjustCoin(1)}
              className="luxury-round-btn flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-5 w-5" strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Total Bet */}
        <div className="w-full rounded-2xl bg-[#fff3d6] border-2 border-[#f7cb6a] py-2.5 text-center">
          <div className="text-[11px] font-extrabold tracking-wider text-[#bd6200]">TOTAL BET</div>
          <div className="font-mono text-[24px] font-extrabold text-[#471638]">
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
          className="w-full rounded-2xl bg-gradient-to-b from-[#8cf554] to-[#24ad1e] py-3 text-[14px] font-black tracking-wide text-white border-2 border-[#fffaf2] shadow-[0_4px_0_#136e10] active:translate-y-0.5 disabled:opacity-45 cursor-pointer"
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
        description="Original Sweet Bonanza 1000 OST soundtrack loop"
        checked={settings.musicEnabled}
        onChange={(v) => onUpdate({ musicEnabled: v })}
      />
      <div className="flex items-center gap-3 py-2 border-b border-[#f7d4e5]">
        {settings.soundEnabled && settings.masterVolume > 0 ? (
          <Volume2 className="h-4 w-4 text-[#d41e76] shrink-0" />
        ) : (
          <VolumeX className="h-4 w-4 text-[#a87e96] shrink-0" />
        )}
        <span className="text-[11px] font-bold text-[#6e2850] w-14 shrink-0">MASTER</span>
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
        <span className="w-8 text-right font-mono text-[10px] font-bold text-[#c2186e]">
          {Math.round(settings.masterVolume * 100)}%
        </span>
      </div>
      <div className="flex items-center gap-3 py-2 border-b border-[#f7d4e5]">
        <span className="w-4 shrink-0" />
        <span className="text-[11px] font-bold text-[#7d3b63] w-14 shrink-0">SFX</span>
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
        <span className="w-8 text-right font-mono text-[10px] font-bold text-[#6e2850]">
          {Math.round(settings.sfxVolume * 100)}%
        </span>
      </div>
      <div className="flex items-center gap-3 py-2 border-b border-[#f7d4e5]">
        <span className="w-4 shrink-0" />
        <span className="text-[11px] font-bold text-[#7d3b63] w-14 shrink-0">MUSIC</span>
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
        <span className="w-8 text-right font-mono text-[10px] font-bold text-[#6e2850]">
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
        description="Display candy welcome screen on startup"
        checked={!settings.hideSplash}
        onChange={(v) => onUpdate({ hideSplash: !v })}
      />

      <div className="mt-3 pt-3 border-t border-[#f5c4db] flex items-center justify-between">
        <span className="text-[12px] font-extrabold text-[#6f2c5b]">TOTAL BET</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={betLocked}
            onClick={() => onStepBet(-1)}
            className="luxury-round-btn flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35 cursor-pointer"
          >
            <Minus className="h-4 w-4" strokeWidth={3} />
          </button>
          <span className="font-mono text-[15px] font-extrabold min-w-[72px] text-center text-[#471638]">
            {formatCredits(totalBet)}
          </span>
          <button
            type="button"
            disabled={betLocked}
            onClick={() => onStepBet(1)}
            className="luxury-round-btn flex h-8 w-8 items-center justify-center rounded-full disabled:opacity-35 cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={3} />
          </button>
        </div>
      </div>

      <PWAInstallButton variant="row" />

      <button
        type="button"
        disabled={betLocked}
        onClick={onRefillCredits}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#fff0f6] hover:bg-[#ffe0ee] border-2 border-[#f5b4d3] py-2.5 text-[12px] font-extrabold tracking-wide text-[#c2186e] disabled:opacity-40 cursor-pointer transition"
      >
        <RotateCcw className="h-4 w-4" />
        RESET DEMO BALANCE ($100,000.00)
      </button>
    </div>
  </ModalShell>
);

// ─── INFO / PAYTABLE / HISTORY MODAL ────────────────────────────────
export const InfoModal: React.FC<{
  betConfig: BetConfig;
  stats: GameStats;
  history: RoundHistoryEntry[];
  highlights?: WinHighlightEntry[];
  onClose: () => void;
}> = ({ betConfig, stats, history, highlights = [], onClose }) => {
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
      <div className="mb-3 grid grid-cols-3 gap-1 rounded-2xl bg-[#ffe6f2] p-1 border border-[#f5c4db]">
        {(['PAYTABLE', 'RULES', 'HISTORY'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl py-1.5 text-[11px] font-extrabold tracking-wider transition cursor-pointer ${
              tab === t
                ? 'bg-gradient-to-b from-[#ff70be] to-[#e01b78] text-white shadow-sm'
                : 'text-[#87426a] hover:text-[#571840]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'PAYTABLE' && (
        <div className="flex flex-col gap-3">
          <div className="text-[11px] font-semibold text-[#75395d] text-center">
            Symbols pay anywhere on the 6×5 grid based on total visible count. Payouts shown for Base Bet{' '}
            <span className="font-mono font-extrabold text-[#c2186e]">{formatCredits(baseBet)}</span>:
          </div>

          <div className="grid grid-cols-3 gap-2">
            {regularOrder.map((sym) => {
              const meta = SYMBOL_REGISTRY[sym];
              return (
                <div
                  key={sym}
                  className="flex flex-col items-center rounded-2xl bg-white border border-[#f5cadf] p-2 text-center shadow-sm"
                >
                  <img
                    src={meta.asset}
                    alt={meta.name}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 object-contain mb-1 drop-shadow-[0_2px_4px_rgba(148,48,96,0.22)]"
                  />
                  <div className="text-[10px] font-extrabold text-[#571840] truncate w-full">
                    {meta.name}
                  </div>
                  <div className="mt-1 space-y-0.5 text-[9.5px] font-mono leading-tight text-[#6e3a58]">
                    <div>
                      <span className="text-[#c96200] font-bold">12+</span> {formatCredits(getClusterPayout(sym, 12, baseBet))}
                    </div>
                    <div>
                      <span className="text-[#c96200] font-bold">10–11</span> {formatCredits(getClusterPayout(sym, 10, baseBet))}
                    </div>
                    <div>
                      <span className="text-[#c96200] font-bold">8–9</span> {formatCredits(getClusterPayout(sym, 8, baseBet))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Scatter card */}
          <div className="flex items-center gap-3 rounded-2xl bg-[#ffe6f3] border-2 border-[#ff9cd0] p-3">
            <img
              src={BONUS_LOLLIPOP_ASSET}
              alt="Bonus Lollipop Scatter"
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 object-contain drop-shadow-[0_4px_8px_rgba(180,36,108,0.32)]"
            />
            <div className="text-[11px] font-bold leading-snug text-[#571840]">
              <div className="text-[#c2186e] font-extrabold">SCATTER — BONUS LOLLIPOP</div>
              <div>
                4+ Scatters trigger <span className="text-[#198f28] font-extrabold">10 FREE SPINS</span> (never counted as multiplier):
              </div>
              <div className="font-mono text-[10.5px] mt-0.5 text-[#6f2c5b]">
                6+: {formatCredits(getScatterPayout(6, baseBet))} · 5: {formatCredits(getScatterPayout(5, baseBet))} · 4:{' '}
                {formatCredits(getScatterPayout(4, baseBet))}
              </div>
            </div>
          </div>

          {/* All 11 Official Multiplier Bombs card */}
          <div className="rounded-2xl bg-[#fff4d9] border-2 border-[#f7cf72] p-3">
            <div className="text-[11px] font-extrabold text-[#bd6200] text-center">
              MULTIPLIER BOMBS (FREE SPINS)
            </div>
            <div className="text-[10px] font-semibold text-[#75431c] text-center mt-0.5 mb-2">
              Sticky during tumbles. All unique bomb values sum additively and multiply winning tumble totals:
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {MULTIPLIER_REGISTRY.map((spec) => {
                const isLeg = spec.id === 'X1000';
                const isEpic = spec.rarityLabel === 'EPIC';
                return (
                  <div
                    key={spec.id}
                    className={`flex flex-col items-center rounded-xl p-1.5 border ${
                      isLeg
                        ? 'col-span-2 flex-row justify-center gap-2 bg-gradient-to-r from-[#ffe685] via-[#ffd24d] to-[#ffe685] border-[#ff9d00] shadow-sm'
                        : isEpic
                          ? 'bg-[#f4e6ff] border-[#cfa3ff]'
                          : 'bg-white border-[#f2d49a]'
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
                          isLeg ? 'text-[12px] text-[#7a3300]' : 'text-[9.5px] text-[#471638]'
                        }`}
                      >
                        {spec.id} = ×{spec.value}
                      </div>
                      <div
                        className={`text-[8px] font-extrabold tracking-wider ${
                          isLeg
                            ? 'text-[#a34700]'
                            : isEpic
                              ? 'text-[#7b2ec7]'
                              : 'text-[#8c6442]'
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
        <div className="space-y-3 text-[12px] font-semibold leading-relaxed text-[#5c2248]">
          <div>
            <div className="font-extrabold text-[#c2186e]">Tumble Feature</div>
            After every winning spin, winning clusters pop and vanish. Remaining symbols drop down via gravity and new symbols fall from above until no more 8+ winning clusters appear.
          </div>
          <div>
            <div className="font-extrabold text-[#c2186e]">Free Spins & Additive Multipliers</div>
            Landing 4+ Scatters triggers 10 Free Spins (3+ Scatters during bonus add +5 Free Spins). Rainbow Multiplier Bombs stay on the grid through tumbles; once tumbles end, all visible values sum additively and multiply the tumble win (only if the tumble win &gt; 0).
          </div>
          <div>
            <div className="font-extrabold text-[#c2186e]">Double Chance (25× Bet)</div>
            Turning Double Chance ON adds 25% to the active bet multiplier (20× → 25×) and raises Scatter spawn weight. Buy Feature is disabled while Double Chance is ON.
          </div>
          <div>
            <div className="font-extrabold text-[#c2186e]">Buy Feature (100× Base Bet)</div>
            Instantly starts a Free Spins trigger spin with 4+ guaranteed Lollipop Scatters for 100× your current base bet.
          </div>
          <div>
            <div className="font-extrabold text-[#c2186e]">RNG & Transparency</div>
            This entertainment game uses cryptographic randomness (Web Crypto API) with a virtual-credit demo wallet. Configured max win cap is 21,100× base bet. No real-money deposits, withdrawals, or wagering exist.
          </div>
        </div>
      )}

      {tab === 'HISTORY' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-white border border-[#f5c4db] p-2">
              <div className="text-[10px] font-bold text-[#8a4d70]">TOTAL SPINS</div>
              <div className="font-mono text-[15px] font-extrabold text-[#471638]">{stats.totalSpins}</div>
            </div>
            <div className="rounded-xl bg-white border border-[#f5c4db] p-2">
              <div className="text-[10px] font-bold text-[#8a4d70]">BIGGEST WIN</div>
              <div className="font-mono text-[15px] font-extrabold text-[#c96200]">
                {formatCredits(stats.biggestWin)}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#f5c4db] p-2">
              <div className="text-[10px] font-bold text-[#8a4d70]">BONUS TRIGGERS</div>
              <div className="font-mono text-[15px] font-extrabold text-[#c2186e]">
                {stats.bonusTriggers}
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#f5c4db] p-2">
              <div className="text-[10px] font-bold text-[#8a4d70]">BEST MULTIPLIER</div>
              <div className="font-mono text-[15px] font-extrabold text-[#198f28]">
                {stats.bestMultiplier > 0 ? `${stats.bestMultiplier}×` : '—'}
              </div>
            </div>
          </div>

          {highlights.length > 0 && (
            <div className="rounded-2xl bg-[#fff8e6] border border-[#f5d382] p-2.5">
              <div className="mb-1.5 text-[10px] font-black tracking-wider text-[#b85b00]">
                TOP WIN HIGHLIGHTS (LOCAL)
              </div>
              <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-0.5">
                {highlights.slice(0, 10).map((hw, idx) => (
                  <div
                    key={hw.spinId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#f7dfb0] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-black text-[#d46b00]">#{idx + 1}</span>
                        <span className="rounded bg-[#ffe6f3] px-1 py-0.5 text-[8.5px] font-black text-[#b51c6c]">
                          {hw.mode === 'FREE_SPINS' ? 'FS' : 'BASE'}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-[#6e3a58]">
                          {hw.tumbleCount}T{hw.multiplierSum > 0 ? ` · X${hw.multiplierSum}` : ''}
                        </span>
                      </div>
                      {hw.bombValues.length > 0 && (
                        <div className="mt-0.5 font-mono text-[9.5px] font-bold text-[#9c5a00] truncate">
                          {hw.bombValues.map((v) => `X${v}`).join(' + ')}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-[12px] font-extrabold text-[#158c27] leading-tight">
                        +{formatCredits(hw.win)}
                      </div>
                      <div className="font-mono text-[9px] font-bold text-[#8a4d70] leading-none">
                        {hw.winMultiplier.toFixed(1)}× BET
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
            {history.length === 0 && (
              <div className="py-6 text-center text-[12px] font-bold text-[#9c6082]">
                No spins recorded yet.
              </div>
            )}
            {history.slice(0, 20).map((h) => (
              <div
                key={h.spinId}
                className="flex items-center justify-between rounded-xl bg-white border border-[#f7d4e5] px-3 py-2 text-[11px]"
              >
                <div>
                  <span className="font-extrabold text-[#571840]">
                    {h.mode === 'FREE_SPINS' ? 'FS' : 'BASE'}
                  </span>
                  <span className="ml-2 text-[#8a4d70] font-mono">
                    {h.tumbleCount} tumble{h.tumbleCount === 1 ? '' : 's'}
                    {h.multiplierSum > 0 ? ` · ${h.multiplierSum}×` : ''}
                  </span>
                </div>
                <div className={`font-mono font-extrabold ${h.win > 0 ? 'text-[#198f28]' : 'text-[#9c6082]'}`}>
                  {h.win > 0 ? `+${formatCredits(h.win)}` : formatCredits(0)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ModalShell>
  );
};
