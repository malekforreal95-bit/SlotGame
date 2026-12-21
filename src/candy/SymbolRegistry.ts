import { CandySymbol, GameMode } from './types';
import { WeightedEntry } from './Rng';
import {
  ALL_MULTIPLIER_BOMB_ASSETS,
  getMultiplierSpecByValue,
} from './MultiplierEngine';

export interface SymbolMeta {
  id: CandySymbol;
  name: string;
  asset: string;
  accentColor: string;
  glowColor: string;
  renderScale: number;
  payouts?: {
    tier8_9: number;
    tier10_11: number;
    tier12_plus: number;
  };
  scatterPayouts?: {
    count4: number;
    count5: number;
    count6_plus: number;
  };
  isHighPay: boolean;
}

/**
 * Official replaceable Bonus/Scatter lollipop asset path.
 * Updating this single path cleanly swaps the bonus symbol everywhere without altering bonus trigger logic.
 */
export const BONUS_LOLLIPOP_ASSET = '/src/assets/premium-symbols/bonus_lollipop.png';

export const EXTRA_CASINO_ASSETS = {
  bgMain: '/src/assets/images/sweet_bonanza_day_portrait_1797889586156.jpg',
  bgMainWide: '/src/assets/images/sweet_bonanza_day_wide_1797889588105.jpg',
  bgFreeSpins: '/src/assets/images/candy_bg_night_1797817369122.jpg',
  bgBonusIntro: '/src/assets/images/candy_bg_bonus_intro_1797817369857.jpg',
  bgBigWin: '/src/assets/images/candy_bg_bigwin_1797817369920.jpg',
  lollipopWipe: BONUS_LOLLIPOP_ASSET,
  cherries: '/src/assets/premium-symbols/cherries.png',
  strawberry: '/src/assets/premium-symbols/strawberry.png',
} as const;

/**
 * Returns the exact official standalone candy bomb PNG for each multiplier value.
 * Zero CSS redrawing and zero dynamic numeric overlays over the bombs.
 */
export function resolveMultiplierAsset(value: number): {
  src: string;
  drawLabel: boolean;
  isLegendary: boolean;
} {
  const spec = getMultiplierSpecByValue(value);
  if (spec) {
    return {
      src: spec.asset,
      drawLabel: false,
      isLegendary: spec.id === 'X1000',
    };
  }
  return {
    src: '/src/assets/premium-symbols/bomb_x2.png',
    drawLabel: false,
    isLegendary: false,
  };
}

export const SYMBOL_REGISTRY: Record<CandySymbol, SymbolMeta> = {
  [CandySymbol.HEART]: {
    id: CandySymbol.HEART,
    name: 'Ruby Heart',
    asset: '/src/assets/premium-symbols/heart.png',
    accentColor: '#ff2e63',
    glowColor: 'rgba(255, 62, 118, 0.8)',
    renderScale: 0.93,
    payouts: { tier8_9: 10, tier10_11: 25, tier12_plus: 50 },
    isHighPay: true,
  },
  [CandySymbol.PURPLE_SQUARE]: {
    id: CandySymbol.PURPLE_SQUARE,
    name: 'Amethyst Gem',
    asset: '/src/assets/premium-symbols/purple_square.png',
    accentColor: '#d442ff',
    glowColor: 'rgba(218, 84, 255, 0.78)',
    renderScale: 0.93,
    payouts: { tier8_9: 2.5, tier10_11: 10, tier12_plus: 25 },
    isHighPay: true,
  },
  [CandySymbol.GREEN_PENTAGON]: {
    id: CandySymbol.GREEN_PENTAGON,
    name: 'Emerald Gem',
    asset: '/src/assets/premium-symbols/green_candy.png',
    accentColor: '#3ef04e',
    glowColor: 'rgba(66, 240, 82, 0.76)',
    renderScale: 0.93,
    payouts: { tier8_9: 2, tier10_11: 5, tier12_plus: 15 },
    isHighPay: true,
  },
  [CandySymbol.BLUE_CANDY]: {
    id: CandySymbol.BLUE_CANDY,
    name: 'Sapphire Gem',
    asset: '/src/assets/premium-symbols/blue_candy.png',
    accentColor: '#1ca0ff',
    glowColor: 'rgba(42, 168, 255, 0.78)',
    renderScale: 0.93,
    payouts: { tier8_9: 1.5, tier10_11: 2, tier12_plus: 12 },
    isHighPay: true,
  },
  [CandySymbol.APPLE]: {
    id: CandySymbol.APPLE,
    name: 'Crimson Apple',
    asset: '/src/assets/premium-symbols/apple.png',
    accentColor: '#ff3434',
    glowColor: 'rgba(255, 82, 72, 0.74)',
    renderScale: 0.93,
    payouts: { tier8_9: 1, tier10_11: 1.5, tier12_plus: 10 },
    isHighPay: false,
  },
  [CandySymbol.PLUM]: {
    id: CandySymbol.PLUM,
    name: 'Royal Plum',
    asset: '/src/assets/premium-symbols/plum.png',
    accentColor: '#df26b4',
    glowColor: 'rgba(232, 54, 178, 0.76)',
    renderScale: 0.93,
    payouts: { tier8_9: 0.8, tier10_11: 1.2, tier12_plus: 8 },
    isHighPay: false,
  },
  [CandySymbol.GRAPES]: {
    id: CandySymbol.GRAPES,
    name: 'Violet Grapes',
    asset: '/src/assets/premium-symbols/grapes.png',
    accentColor: '#8d52ff',
    glowColor: 'rgba(148, 96, 255, 0.76)',
    renderScale: 0.94,
    payouts: { tier8_9: 0.4, tier10_11: 0.9, tier12_plus: 4 },
    isHighPay: false,
  },
  [CandySymbol.WATERMELON]: {
    id: CandySymbol.WATERMELON,
    name: 'Fresh Melon',
    asset: '/src/assets/premium-symbols/watermelon.png',
    accentColor: '#2cd633',
    glowColor: 'rgba(54, 218, 62, 0.74)',
    renderScale: 0.93,
    payouts: { tier8_9: 0.5, tier10_11: 1, tier12_plus: 5 },
    isHighPay: false,
  },
  [CandySymbol.BANANA]: {
    id: CandySymbol.BANANA,
    name: 'Gold Banana',
    asset: '/src/assets/premium-symbols/banana.png',
    accentColor: '#ffd417',
    glowColor: 'rgba(255, 224, 66, 0.78)',
    renderScale: 0.94,
    payouts: { tier8_9: 0.25, tier10_11: 0.75, tier12_plus: 2 },
    isHighPay: false,
  },
  [CandySymbol.SCATTER]: {
    id: CandySymbol.SCATTER,
    name: 'Bonus Lollipop',
    asset: BONUS_LOLLIPOP_ASSET,
    accentColor: '#ff2f8e',
    glowColor: 'rgba(255, 110, 188, 0.92)',
    renderScale: 1.35,
    scatterPayouts: { count4: 3, count5: 5, count6_plus: 100 },
    isHighPay: true,
  },
  [CandySymbol.MULTIPLIER]: {
    id: CandySymbol.MULTIPLIER,
    name: 'Multiplier Bomb',
    asset: '/src/assets/premium-symbols/bomb_x100.png',
    accentColor: '#ffbe26',
    glowColor: 'rgba(255, 215, 70, 0.95)',
    renderScale: 0.98,
    isHighPay: true,
  },
};

export const BASE_SYMBOL_WEIGHTS: WeightedEntry<CandySymbol>[] = [
  { value: CandySymbol.BANANA, weight: 23 },
  { value: CandySymbol.GRAPES, weight: 20 },
  { value: CandySymbol.WATERMELON, weight: 17 },
  { value: CandySymbol.PLUM, weight: 14 },
  { value: CandySymbol.APPLE, weight: 12 },
  { value: CandySymbol.BLUE_CANDY, weight: 9.5 },
  { value: CandySymbol.GREEN_PENTAGON, weight: 7.5 },
  { value: CandySymbol.PURPLE_SQUARE, weight: 6.0 },
  { value: CandySymbol.HEART, weight: 4.8 },
  { value: CandySymbol.SCATTER, weight: 2.55 },
];

export const DOUBLE_CHANCE_WEIGHTS: WeightedEntry<CandySymbol>[] = BASE_SYMBOL_WEIGHTS.map((e) =>
  e.value === CandySymbol.SCATTER ? { ...e, weight: 3.55 } : e,
);

export const FREE_SPINS_SYMBOL_WEIGHTS: WeightedEntry<CandySymbol>[] = [
  { value: CandySymbol.BANANA, weight: 25.5 },
  { value: CandySymbol.GRAPES, weight: 22.5 },
  { value: CandySymbol.WATERMELON, weight: 18 },
  { value: CandySymbol.PLUM, weight: 14.5 },
  { value: CandySymbol.APPLE, weight: 11.5 },
  { value: CandySymbol.BLUE_CANDY, weight: 9.5 },
  { value: CandySymbol.GREEN_PENTAGON, weight: 8 },
  { value: CandySymbol.PURPLE_SQUARE, weight: 6.5 },
  { value: CandySymbol.HEART, weight: 5.5 },
  { value: CandySymbol.SCATTER, weight: 2.4 },
  { value: CandySymbol.MULTIPLIER, weight: 7.0 },
];

export function getSymbolWeights(
  mode: GameMode,
  doubleChance: boolean,
  allowMultipliersInRefill: boolean,
): WeightedEntry<CandySymbol>[] {
  if (mode === GameMode.FREE_SPINS) {
    return allowMultipliersInRefill
      ? FREE_SPINS_SYMBOL_WEIGHTS
      : FREE_SPINS_SYMBOL_WEIGHTS.filter((w) => w.value !== CandySymbol.MULTIPLIER);
  }
  return doubleChance ? DOUBLE_CHANCE_WEIGHTS : BASE_SYMBOL_WEIGHTS;
}

export function getClusterPayout(symbol: CandySymbol, count: number, baseBet: number): number {
  const meta = SYMBOL_REGISTRY[symbol];
  if (!meta.payouts || count < 8) return 0;
  let mult = meta.payouts.tier8_9;
  if (count >= 12) mult = meta.payouts.tier12_plus;
  else if (count >= 10) mult = meta.payouts.tier10_11;
  return roundCredits(mult * baseBet);
}

export function getScatterPayout(count: number, baseBet: number): number {
  const meta = SYMBOL_REGISTRY[CandySymbol.SCATTER];
  if (!meta.scatterPayouts || count < 4) return 0;
  let mult = meta.scatterPayouts.count4;
  if (count >= 6) mult = meta.scatterPayouts.count6_plus;
  else if (count === 5) mult = meta.scatterPayouts.count5;
  return roundCredits(mult * baseBet);
}

export function roundCredits(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export const ALL_SYMBOL_ASSETS: string[] = Array.from(
  new Set([
    ...Object.values(SYMBOL_REGISTRY).map((s) => s.asset),
    ...ALL_MULTIPLIER_BOMB_ASSETS,
  ]),
);
