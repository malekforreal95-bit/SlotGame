import { pickWeighted, RngSource, WeightedEntry } from './Rng';
import { ActiveBomb, CandySymbol, Grid6x5, GRID_COLS, GRID_ROWS } from './types';

export type MultiplierId =
  | 'X2'
  | 'X3'
  | 'X5'
  | 'X8'
  | 'X10'
  | 'X15'
  | 'X20'
  | 'X25'
  | 'X50'
  | 'X100'
  | 'X1000';

export interface MultiplierSpec {
  id: MultiplierId;
  value: number;
  asset: string;
  rarityLabel: 'COMMON' | 'UNCOMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  defaultWeight: number;
}

/**
 * Authoritative 1-to-1 registry linking each official rainbow candy bomb PNG
 * directly to its exact immutable numeric multiplier value and configurable rarity weight.
 * Never derive multiplier math from icon position, order, or visual parsing.
 */
export const MULTIPLIER_REGISTRY: readonly MultiplierSpec[] = [
  { id: 'X2',    value: 2,    asset: '/src/assets/premium-symbols/bomb_x2.png',    rarityLabel: 'COMMON',    defaultWeight: 2800 },
  { id: 'X3',    value: 3,    asset: '/src/assets/premium-symbols/bomb_x3.png',    rarityLabel: 'COMMON',    defaultWeight: 2000 },
  { id: 'X5',    value: 5,    asset: '/src/assets/premium-symbols/bomb_x5.png',    rarityLabel: 'COMMON',    defaultWeight: 1400 },
  { id: 'X8',    value: 8,    asset: '/src/assets/premium-symbols/bomb_x8.png',    rarityLabel: 'UNCOMMON',  defaultWeight: 750 },
  { id: 'X10',   value: 10,   asset: '/src/assets/premium-symbols/bomb_x10.png',   rarityLabel: 'UNCOMMON',  defaultWeight: 550 },
  { id: 'X15',   value: 15,   asset: '/src/assets/premium-symbols/bomb_x15.png',   rarityLabel: 'UNCOMMON',  defaultWeight: 280 },
  { id: 'X20',   value: 20,   asset: '/src/assets/premium-symbols/bomb_x20.png',   rarityLabel: 'RARE',      defaultWeight: 160 },
  { id: 'X25',   value: 25,   asset: '/src/assets/premium-symbols/bomb_x25.png',   rarityLabel: 'RARE',      defaultWeight: 95 },
  { id: 'X50',   value: 50,   asset: '/src/assets/premium-symbols/bomb_x50.png',   rarityLabel: 'EPIC',      defaultWeight: 42 },
  { id: 'X100',  value: 100,  asset: '/src/assets/premium-symbols/bomb_x100.png',  rarityLabel: 'EPIC',      defaultWeight: 18 },
  { id: 'X1000', value: 1000, asset: '/src/assets/premium-symbols/bomb_x1000.png', rarityLabel: 'LEGENDARY', defaultWeight: 1 },
] as const;

export const MULTIPLIER_VALUES = MULTIPLIER_REGISTRY.map((s) => s.value);

const SPEC_BY_ID: Record<MultiplierId, MultiplierSpec> = MULTIPLIER_REGISTRY.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<MultiplierId, MultiplierSpec>,
);

const SPEC_BY_VALUE = new Map<number, MultiplierSpec>(
  MULTIPLIER_REGISTRY.map((s) => [s.value, s]),
);

export const ALL_MULTIPLIER_BOMB_ASSETS: string[] = MULTIPLIER_REGISTRY.map((s) => s.asset);

export function getMultiplierSpecById(id: MultiplierId): MultiplierSpec {
  return SPEC_BY_ID[id];
}

export function getMultiplierSpecByValue(value: number): MultiplierSpec | undefined {
  return SPEC_BY_VALUE.get(value);
}

export const DEFAULT_MULTIPLIER_WEIGHTS: WeightedEntry<number>[] = MULTIPLIER_REGISTRY.map((s) => ({
  value: s.value,
  weight: s.defaultWeight,
}));

export function getTotalMultiplierWeight(
  weights: WeightedEntry<number>[] = DEFAULT_MULTIPLIER_WEIGHTS,
): number {
  return weights.reduce((sum, w) => sum + w.weight, 0);
}

export function getMultiplierProbability(
  value: number,
  weights: WeightedEntry<number>[] = DEFAULT_MULTIPLIER_WEIGHTS,
): number {
  const total = getTotalMultiplierWeight(weights);
  if (total <= 0) return 0;
  const entry = weights.find((w) => w.value === value);
  return entry ? entry.weight / total : 0;
}

export class MultiplierEngine {
  private readonly weights: WeightedEntry<number>[];
  private readonly occurrenceCounts: Record<MultiplierId, number>;

  constructor(weights: WeightedEntry<number>[] = DEFAULT_MULTIPLIER_WEIGHTS) {
    // Validate that every configured weight maps cleanly to a registered multiplier value
    for (const w of weights) {
      if (!SPEC_BY_VALUE.has(w.value)) {
        throw new Error(`MultiplierEngine: unknown multiplier value ${w.value}`);
      }
      if (w.weight < 0) {
        throw new Error(`MultiplierEngine: negative weight for ${w.value}`);
      }
    }
    this.weights = weights.map((w) => ({ ...w }));
    this.occurrenceCounts = {
      X2: 0,
      X3: 0,
      X5: 0,
      X8: 0,
      X10: 0,
      X15: 0,
      X20: 0,
      X25: 0,
      X50: 0,
      X100: 0,
      X1000: 0,
    };
  }

  /** True independent weighted selection (zero pity timers, zero forced drops) */
  rollMultiplierValue(rng: RngSource): number {
    const rolled = pickWeighted(this.weights, rng);
    const spec = SPEC_BY_VALUE.get(rolled);
    if (spec) {
      this.occurrenceCounts[spec.id]++;
    }
    return rolled;
  }

  getOccurrenceStats(): Record<MultiplierId, number> {
    return { ...this.occurrenceCounts };
  }

  resetOccurrenceStats(): void {
    for (const spec of MULTIPLIER_REGISTRY) {
      this.occurrenceCounts[spec.id] = 0;
    }
  }

  getWeights(): WeightedEntry<number>[] {
    return this.weights.map((w) => ({ ...w }));
  }

  /**
   * Collects strictly unique MULTIPLIER bomb cells from the grid.
   * Never counts SCATTER/Bonus lollipops or duplicate cell IDs.
   */
  collectActiveBombs(grid: Grid6x5): ActiveBomb[] {
    const bombs: ActiveBomb[] = [];
    const seenIds = new Set<number>();
    for (let col = 0; col < GRID_COLS; col++) {
      for (let row = 0; row < GRID_ROWS; row++) {
        const cell = grid[col][row];
        if (!cell || cell.symbol !== CandySymbol.MULTIPLIER) continue;
        if (seenIds.has(cell.id)) continue;
        const val = cell.multiplierValue ?? 0;
        const spec = SPEC_BY_VALUE.get(val);
        if (!spec) continue;
        seenIds.add(cell.id);
        bombs.push({
          id: cell.id,
          col,
          row,
          value: spec.value,
        });
      }
    }
    return bombs;
  }

  /** Sums unique bomb values strictly once per unique bomb ID */
  sumBombs(bombs: ActiveBomb[]): number {
    const seenIds = new Set<number>();
    let sum = 0;
    for (let i = 0; i < bombs.length; i++) {
      const b = bombs[i];
      if (seenIds.has(b.id)) continue;
      seenIds.add(b.id);
      const spec = SPEC_BY_VALUE.get(b.value);
      if (spec) {
        sum += spec.value;
      }
    }
    return sum;
  }

  /**
   * Applies summed multipliers strictly once to a positive round tumble win.
   * Zero win with multiplier bombs on screen always yields 0.
   */
  applyToTumbleWin(
    baseTumbleWin: number,
    bombs: ActiveBomb[],
  ): {
    totalMultiplierSum: number;
    multipliedWin: number;
  } {
    const totalMultiplierSum = this.sumBombs(bombs);
    if (baseTumbleWin <= 0) {
      return { totalMultiplierSum, multipliedWin: 0 };
    }
    if (totalMultiplierSum <= 0) {
      return { totalMultiplierSum: 0, multipliedWin: baseTumbleWin };
    }
    return {
      totalMultiplierSum,
      multipliedWin: Math.round((baseTumbleWin * totalMultiplierSum + Number.EPSILON) * 100) / 100,
    };
  }
}
