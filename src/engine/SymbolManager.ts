/**
 * SymbolManager — Registry of all 12 original Velora Slots X1000 symbols,
 * their individual asset paths, visual metadata, and weighted reel strip definitions.
 */
import { SymbolId } from './types';

export interface SymbolDefinition {
  id: SymbolId;
  name: string;
  shortLabel: string;
  category: 'HIGH' | 'MID' | 'LOW' | 'SPECIAL';
  assetPath: string;
  isRaster: boolean;
  accentColor: string;
  glowColor: string;
  isWild: boolean;
  isScatter: boolean;
  isBonusTrigger: boolean; // Both SCATTER and BONUS count toward 4+ Bonus trigger
  description: string;
}

export const SYMBOL_DEFINITIONS: Record<SymbolId, SymbolDefinition> = {
  [SymbolId.SEVEN]: {
    id: SymbolId.SEVEN,
    name: 'Lucky Seven',
    shortLabel: '7',
    category: 'HIGH',
    assetPath: '/src/assets/images/sym_seven_1797815650815.jpg',
    isRaster: true,
    accentColor: '#ff3b5c',
    glowColor: 'rgba(255, 59, 92, 0.55)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Highest regular paying symbol.',
  },
  [SymbolId.CROWN]: {
    id: SymbolId.CROWN,
    name: 'Golden Crown',
    shortLabel: 'Crown',
    category: 'HIGH',
    assetPath: '/src/assets/images/sym_crown_1797815651030.jpg',
    isRaster: true,
    accentColor: '#f7c948',
    glowColor: 'rgba(247, 201, 72, 0.55)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Royal high-tier symbol.',
  },
  [SymbolId.DIAMOND]: {
    id: SymbolId.DIAMOND,
    name: 'Sapphire Diamond',
    shortLabel: 'Diamond',
    category: 'HIGH',
    assetPath: '/src/assets/images/sym_diamond_1797815649690.jpg',
    isRaster: true,
    accentColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.55)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Brilliant gemstone high-tier symbol.',
  },
  [SymbolId.BELL]: {
    id: SymbolId.BELL,
    name: 'Golden Bell',
    shortLabel: 'Bell',
    category: 'MID',
    assetPath: '/src/assets/symbols/bell.svg',
    isRaster: false,
    accentColor: '#f5b726',
    glowColor: 'rgba(245, 183, 38, 0.45)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Classic mid-tier golden bell.',
  },
  [SymbolId.BAR]: {
    id: SymbolId.BAR,
    name: 'Golden BAR',
    shortLabel: 'BAR',
    category: 'MID',
    assetPath: '/src/assets/symbols/bar.svg',
    isRaster: false,
    accentColor: '#eab308',
    glowColor: 'rgba(234, 179, 8, 0.45)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Polished triple-frame bullion bar.',
  },
  [SymbolId.WATERMELON]: {
    id: SymbolId.WATERMELON,
    name: 'Watermelon',
    shortLabel: 'Melon',
    category: 'LOW',
    assetPath: '/src/assets/symbols/watermelon.svg',
    isRaster: false,
    accentColor: '#ef4444',
    glowColor: 'rgba(239, 68, 68, 0.4)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Glossy carved fruit symbol.',
  },
  [SymbolId.GRAPES]: {
    id: SymbolId.GRAPES,
    name: 'Royal Grapes',
    shortLabel: 'Grapes',
    category: 'LOW',
    assetPath: '/src/assets/symbols/grapes.svg',
    isRaster: false,
    accentColor: '#a855f7',
    glowColor: 'rgba(168, 85, 247, 0.45)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Cluster of luminous amethyst grapes.',
  },
  [SymbolId.PLUM]: {
    id: SymbolId.PLUM,
    name: 'Velvet Plum',
    shortLabel: 'Plum',
    category: 'LOW',
    assetPath: '/src/assets/symbols/plum.svg',
    isRaster: false,
    accentColor: '#c026d3',
    glowColor: 'rgba(192, 38, 211, 0.45)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Deep purple glossy plum.',
  },
  [SymbolId.CHERRY]: {
    id: SymbolId.CHERRY,
    name: 'Twin Cherries',
    shortLabel: 'Cherry',
    category: 'LOW',
    assetPath: '/src/assets/symbols/cherry.svg',
    isRaster: false,
    accentColor: '#f43f5e',
    glowColor: 'rgba(244, 63, 94, 0.45)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Twin ruby-red gloss cherries.',
  },
  [SymbolId.WILD]: {
    id: SymbolId.WILD,
    name: 'Royal WILD',
    shortLabel: 'WILD',
    category: 'SPECIAL',
    assetPath: '/src/assets/images/sym_wild_1797815651192.jpg',
    isRaster: true,
    accentColor: '#e879f9',
    glowColor: 'rgba(232, 121, 249, 0.65)',
    isWild: true,
    isScatter: false,
    isBonusTrigger: false,
    description: 'Substitutes for all regular symbols on paylines. Does not substitute for SCATTER or BONUS.',
  },
  [SymbolId.SCATTER]: {
    id: SymbolId.SCATTER,
    name: 'Crystal SCATTER',
    shortLabel: 'SCATTER',
    category: 'SPECIAL',
    assetPath: '/src/assets/symbols/scatter.svg',
    isRaster: false,
    accentColor: '#f97316',
    glowColor: 'rgba(249, 115, 22, 0.65)',
    isWild: false,
    isScatter: true,
    isBonusTrigger: true,
    description: 'Pays anywhere for 3+. Counts with BONUS toward the 4+ symbol 15 Free Spins trigger.',
  },
  [SymbolId.BONUS]: {
    id: SymbolId.BONUS,
    name: 'Velora BONUS',
    shortLabel: 'BONUS',
    category: 'SPECIAL',
    assetPath: '/src/assets/images/sym_bonus_1797815650412.jpg',
    isRaster: true,
    accentColor: '#fbbf24',
    glowColor: 'rgba(251, 191, 36, 0.72)',
    isWild: false,
    isScatter: false,
    isBonusTrigger: true,
    description: 'Counts with SCATTER toward the 4+ symbol 15 Free Spins Bonus Round trigger.',
  },
};

export const ALL_SYMBOLS: SymbolId[] = [
  SymbolId.SEVEN,
  SymbolId.CROWN,
  SymbolId.DIAMOND,
  SymbolId.BELL,
  SymbolId.BAR,
  SymbolId.WATERMELON,
  SymbolId.GRAPES,
  SymbolId.PLUM,
  SymbolId.CHERRY,
  SymbolId.WILD,
  SymbolId.SCATTER,
  SymbolId.BONUS,
];

export const REGULAR_SYMBOLS: SymbolId[] = [
  SymbolId.SEVEN,
  SymbolId.CROWN,
  SymbolId.DIAMOND,
  SymbolId.BELL,
  SymbolId.BAR,
  SymbolId.WATERMELON,
  SymbolId.GRAPES,
  SymbolId.PLUM,
  SymbolId.CHERRY,
];

/**
 * Balanced 40-stop virtual reel strips per reel.
 * Special BONUS/SCATTER symbols are placed to allow exciting, realistic 4+ triggers
 * while maintaining healthy base-game pacing.
 */
export interface ReelWeightEntry {
  symbol: SymbolId;
  weight: number;
}

export const BASE_REEL_WEIGHTS: readonly ReelWeightEntry[] = [
  { symbol: SymbolId.CHERRY, weight: 14 },
  { symbol: SymbolId.PLUM, weight: 13 },
  { symbol: SymbolId.GRAPES, weight: 12 },
  { symbol: SymbolId.WATERMELON, weight: 11 },
  { symbol: SymbolId.BAR, weight: 10 },
  { symbol: SymbolId.BELL, weight: 9 },
  { symbol: SymbolId.DIAMOND, weight: 7 },
  { symbol: SymbolId.CROWN, weight: 6 },
  { symbol: SymbolId.SEVEN, weight: 5 },
  { symbol: SymbolId.WILD, weight: 5 },
  { symbol: SymbolId.SCATTER, weight: 4 },
  { symbol: SymbolId.BONUS, weight: 4 },
];

/** Slightly richer regular high-tier weighting during free spins (does NOT alter multipliers!) */
export const BONUS_REEL_WEIGHTS: readonly ReelWeightEntry[] = [
  { symbol: SymbolId.CHERRY, weight: 13 },
  { symbol: SymbolId.PLUM, weight: 12 },
  { symbol: SymbolId.GRAPES, weight: 11 },
  { symbol: SymbolId.WATERMELON, weight: 10 },
  { symbol: SymbolId.BAR, weight: 10 },
  { symbol: SymbolId.BELL, weight: 10 },
  { symbol: SymbolId.DIAMOND, weight: 9 },
  { symbol: SymbolId.CROWN, weight: 8 },
  { symbol: SymbolId.SEVEN, weight: 7 },
  { symbol: SymbolId.WILD, weight: 7 },
  { symbol: SymbolId.SCATTER, weight: 2 },
  { symbol: SymbolId.BONUS, weight: 1 },
];

export class SymbolManager {
  public getDefinition(id: SymbolId): SymbolDefinition {
    return SYMBOL_DEFINITIONS[id];
  }

  public getAll(): SymbolDefinition[] {
    return ALL_SYMBOLS.map((id) => SYMBOL_DEFINITIONS[id]);
  }

  public isWild(id: SymbolId): boolean {
    return SYMBOL_DEFINITIONS[id].isWild;
  }

  public isScatter(id: SymbolId): boolean {
    return SYMBOL_DEFINITIONS[id].isScatter;
  }

  public isBonusTrigger(id: SymbolId): boolean {
    return SYMBOL_DEFINITIONS[id].isBonusTrigger;
  }

  public isRegular(id: SymbolId): boolean {
    return !SYMBOL_DEFINITIONS[id].isWild && !SYMBOL_DEFINITIONS[id].isBonusTrigger;
  }

  public getReelWeights(isFreeSpin: boolean): readonly ReelWeightEntry[] {
    return isFreeSpin ? BONUS_REEL_WEIGHTS : BASE_REEL_WEIGHTS;
  }
}
