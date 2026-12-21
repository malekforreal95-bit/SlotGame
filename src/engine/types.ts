/**
 * Velora Slots X1000 — Core Engine Types & State Machine Definitions
 * Virtual-credit entertainment game only.
 */

export enum SymbolId {
  SEVEN = 'SEVEN',
  CROWN = 'CROWN',
  DIAMOND = 'DIAMOND',
  BELL = 'BELL',
  CHERRY = 'CHERRY',
  GRAPES = 'GRAPES',
  WATERMELON = 'WATERMELON',
  PLUM = 'PLUM',
  BAR = 'BAR',
  WILD = 'WILD',
  SCATTER = 'SCATTER',
  BONUS = 'BONUS',
}

export enum GameState {
  IDLE = 'IDLE',
  SPINNING = 'SPINNING',
  REEL_STOPPING = 'REEL_STOPPING',
  CALCULATING = 'CALCULATING',
  WIN_PRESENTATION = 'WIN_PRESENTATION',
  BONUS_TRIGGERED = 'BONUS_TRIGGERED',
  BONUS_INTRO = 'BONUS_INTRO',
  BONUS_SPINNING = 'BONUS_SPINNING',
  BONUS_SUMMARY = 'BONUS_SUMMARY',
  RETURN_TO_NORMAL = 'RETURN_TO_NORMAL',
}

export type MultiplierValue = 3 | 5 | 10 | 20 | 50 | 100 | 1000;

export type MultiplierRarity =
  | 'Common'
  | 'Uncommon'
  | 'Rare'
  | 'Very Rare'
  | 'Extremely Rare'
  | 'Exceptionally Rare';

export interface MultiplierConfig {
  value: MultiplierValue;
  label: string;
  weight: number; // Basis points out of 10,000
  probabilityPercent: number;
  rarity: MultiplierRarity;
}

export type WinTier = 'NONE' | 'SMALL' | 'BIG' | 'MEGA' | 'SUPER';

export type JackpotTier = 'MINI' | 'MINOR' | 'MAJOR' | 'GRAND';

export interface JackpotPools {
  MINI: number;
  MINOR: number;
  MAJOR: number;
  GRAND: number;
}

export interface GridPosition {
  reel: number; // 0..4
  row: number;  // 0..2
}

/** 5 reels x 3 visible rows: grid[reel][row] */
export type ReelGrid = [
  [SymbolId, SymbolId, SymbolId],
  [SymbolId, SymbolId, SymbolId],
  [SymbolId, SymbolId, SymbolId],
  [SymbolId, SymbolId, SymbolId],
  [SymbolId, SymbolId, SymbolId],
];

export interface LineWin {
  paylineIndex: number; // 0..24
  paylineNumber: number; // 1..25
  symbolId: SymbolId;
  matchCount: number; // 3..5
  positions: GridPosition[];
  basePayout: number; // Credits before bonus multiplier
  isWildOnly: boolean;
}

export interface ScatterWin {
  scatterCount: number;
  bonusCount: number;
  totalTriggerCount: number; // SCATTER + BONUS anywhere on 5x3
  scatterPositions: GridPosition[];
  bonusPositions: GridPosition[];
  triggerPositions: GridPosition[];
  basePayout: number; // Credit payout from SCATTER symbols (3+)
  triggersBonus: boolean; // True iff totalTriggerCount >= 4
}

export interface JackpotWin {
  tier: JackpotTier;
  amount: number;
  reason: string;
}

export interface SpinCalculationResult {
  spinId: string;
  grid: ReelGrid;
  lineWins: LineWin[];
  scatterWin: ScatterWin;
  jackpotWin: JackpotWin | null;
  baseTotalWin: number;
  multiplierApplied: MultiplierValue | null;
  finalTotalWin: number;
  winTier: WinTier;
  bet: number;
  isFreeSpin: boolean;
  timestamp: number;
}

export interface FreeSpinState {
  active: boolean;
  totalSpins: number;
  remainingSpins: number;
  completedSpins: number;
  lockedBet: number;
  accumulatedWin: number;
  currentMultiplier: MultiplierValue | null;
  bestMultiplier: MultiplierValue | null;
  sessionId: string | null;
  settled: boolean; // Ensures bonus win is credited strictly once
}

export interface SoundSettings {
  muted: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number;   // 0..1
}

export interface SpinHistoryEntry {
  spinId: string;
  timestamp: number;
  bet: number;
  baseWin: number;
  multiplier: MultiplierValue | null;
  finalWin: number;
  isFreeSpin: boolean;
  triggeredBonus: boolean;
  jackpotTier: JackpotTier | null;
}

export interface SpinStatistics {
  totalSpins: number;
  totalFreeSpinsPlayed: number;
  totalWagered: number;
  totalWon: number;
  biggestWin: number;
  bonusRoundsTriggered: number;
  jackpotsWon: number;
  multiplierHits: Record<MultiplierValue, number>;
}

export interface SavedGameData {
  version: number;
  balance: number;
  bet: number;
  turbo: boolean;
  autoSpinCount: number;
  sound: SoundSettings;
  jackpots: JackpotPools;
  stats: SpinStatistics;
  history: SpinHistoryEntry[];
  processedTransactionIds: string[];
  activeBonus: FreeSpinState | null;
  pendingSpin: {
    spinId: string;
    bet: number;
    result: SpinCalculationResult;
    credited: boolean;
  } | null;
  lastSavedAt: number;
}

export interface EngineSnapshot {
  state: GameState;
  balance: number;
  bet: number;
  lastWin: number;
  grid: ReelGrid;
  reelSpinning: [boolean, boolean, boolean, boolean, boolean];
  lastResult: SpinCalculationResult | null;
  activePaylinePreview: number | null; // index into winning lineWins when cycling
  freeSpins: FreeSpinState;
  jackpots: JackpotPools;
  turbo: boolean;
  autoSpinRemaining: number;
  sound: SoundSettings;
  stats: SpinStatistics;
  history: SpinHistoryEntry[];
  errorMessage: string | null;
  recoveredNotice: string | null;
  screen: 'TITLE' | 'GAME';
  activeMultiplierBanner: {
    value: MultiplierValue;
    rarity: MultiplierRarity;
    hadWin: boolean;
    baseWin: number;
    finalWin: number;
    key: number;
  } | null;
}
