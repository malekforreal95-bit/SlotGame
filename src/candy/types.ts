export const GRID_COLS = 6;
export const GRID_ROWS = 5;
export const BASE_BET_MULTIPLIER = 20;
export const DOUBLE_CHANCE_BET_MULTIPLIER = 25;
export const BUY_FEATURE_COST_MULTIPLIER = 100;
export const FREE_SPINS_AWARDED = 10;
export const FREE_SPINS_RETRIGGER_AWARDED = 5;
export const SCATTER_TRIGGER_COUNT = 4;
export const SCATTER_RETRIGGER_COUNT = 3;
export const MIN_CLUSTER_COUNT = 8;
export const MAX_WIN_MULTIPLIER = 21100;
export const STARTING_CREDITS = 100000;
export const MAX_TUMBLE_STEPS = 40;

export enum CandySymbol {
  HEART = 'HEART',
  PURPLE_SQUARE = 'PURPLE_SQUARE',
  GREEN_PENTAGON = 'GREEN_PENTAGON',
  BLUE_CANDY = 'BLUE_CANDY',
  APPLE = 'APPLE',
  PLUM = 'PLUM',
  GRAPES = 'GRAPES',
  WATERMELON = 'WATERMELON',
  BANANA = 'BANANA',
  SCATTER = 'SCATTER',
  MULTIPLIER = 'MULTIPLIER',
}

export const REGULAR_SYMBOLS: CandySymbol[] = [
  CandySymbol.HEART,
  CandySymbol.PURPLE_SQUARE,
  CandySymbol.GREEN_PENTAGON,
  CandySymbol.BLUE_CANDY,
  CandySymbol.APPLE,
  CandySymbol.PLUM,
  CandySymbol.GRAPES,
  CandySymbol.WATERMELON,
  CandySymbol.BANANA,
];

export enum GameMode {
  BASE = 'BASE',
  FREE_SPINS = 'FREE_SPINS',
}

export enum GamePhase {
  IDLE = 'IDLE',
  DROPPING = 'DROPPING',
  HIGHLIGHTING = 'HIGHLIGHTING',
  POPPING = 'POPPING',
  FALLING = 'FALLING',
  MULTIPLIER_FLY = 'MULTIPLIER_FLY',
  SCATTER_WIPE = 'SCATTER_WIPE',
  BONUS_INTRO = 'BONUS_INTRO',
  BONUS_OUTRO = 'BONUS_OUTRO',
  CELEBRATION = 'CELEBRATION',
}

export enum WinTier {
  NONE = 'NONE',
  BIG = 'BIG',
  MEGA = 'MEGA',
  SUPER = 'SUPER',
}

export interface GridCell {
  id: number;
  symbol: CandySymbol;
  multiplierValue?: number;
}

/** Column-major grid: grid[col][row], row 0 = top, row 4 = bottom */
export type Grid6x5 = (GridCell | null)[][];

export interface CellCoord {
  col: number;
  row: number;
}

export interface WinningCluster {
  symbol: CandySymbol;
  count: number;
  payout: number;
  cells: CellCoord[];
  /** Approximate centroid for floating win popup placement */
  centerCol: number;
  centerRow: number;
}

export interface GravityMove {
  id: number;
  col: number;
  fromRow: number;
  toRow: number;
  cell: GridCell;
  isNew: boolean;
}

export interface TumbleStep {
  stepIndex: number;
  gridBefore: Grid6x5;
  winningClusters: WinningCluster[];
  winningCells: CellCoord[];
  stepWin: number;
  cumulativeWinAfterStep: number;
  /** Non-empty unless this is the terminal step */
  moves: GravityMove[];
  gridAfter: Grid6x5;
}

export interface ActiveBomb {
  id: number;
  col: number;
  row: number;
  value: number;
}

export interface SpinSequenceResult {
  spinId: string;
  mode: GameMode;
  baseBet: number;
  effectiveBet: number;
  doubleChance: boolean;
  isBuyFeature: boolean;
  initialGrid: Grid6x5;
  steps: TumbleStep[];
  finalGrid: Grid6x5;
  scatterCount: number;
  scatterWin: number;
  triggeredFreeSpins: boolean;
  retriggeredFreeSpins: boolean;
  awardedFreeSpins: number;
  baseTumbleWin: number;
  activeBombs: ActiveBomb[];
  totalMultiplierSum: number;
  finalWin: number;
  cappedAtMaxWin: boolean;
  winTier: WinTier;
}

export interface BetConfig {
  betLevel: number; // 1..10
  coinValue: number; // e.g. 0.01..2.00
  doubleChance: boolean;
}

export interface AutoplayConfig {
  enabled: boolean;
  remainingSpins: number;
  totalSpins: number;
  turboSpin: boolean;
  quickSpin: boolean;
  skipScreens: boolean;
  stopOnBonus: boolean;
  stopOnBigWin: boolean;
  stopOnLossLimit: number | null;
  stopOnSingleWinLimit: number | null;
}

export interface SettingsConfig {
  soundEnabled: boolean;
  musicEnabled: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  batterySaver: boolean;
  vibration: boolean;
  spinButtonLock: boolean;
  reducedMotion: boolean;
  hideSplash: boolean;
  quickSpin: boolean;
  turboSpin: boolean;
}

export interface RoundHistoryEntry {
  spinId: string;
  timestamp: number;
  mode: GameMode;
  bet: number;
  tumbleCount: number;
  multiplierSum: number;
  win: number;
  triggeredBonus: boolean;
}

export interface GameStats {
  totalSpins: number;
  totalWagered: number;
  totalWon: number;
  biggestWin: number;
  bonusTriggers: number;
  bestMultiplier: number;
}

export interface WinHighlightEntry {
  spinId: string;
  timestamp: number;
  mode: GameMode;
  baseBet: number;
  bet: number;
  win: number;
  winMultiplier: number;
  tumbleCount: number;
  multiplierSum: number;
  bombValues: number[];
  scatterCount: number;
}

export interface SaveData {
  version: number;
  credits: number;
  betConfig: BetConfig;
  settings: SettingsConfig;
  stats: GameStats;
  history: RoundHistoryEntry[];
  highlights?: WinHighlightEntry[];
  activeBonus: {
    active: boolean;
    spinsLeft: number;
    totalSpins: number;
    cumulativeWin: number;
    baseBet: number;
    triggerScatterWin: number;
  } | null;
}
