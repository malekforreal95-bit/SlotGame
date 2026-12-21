/**
 * MultiplierEngine — Exact unbiased weighted multiplier selection for Bonus Free Spins.
 *
 * Exact Probability Distribution (Total = 10,000 bps = 100.00%):
 *  - X3:    65.00% (6500)  — Common
 *  - X5:    22.00% (2200)  — Common
 *  - X10:    8.00%  (800)  — Uncommon
 *  - X20:    3.50%  (350)  — Rare
 *  - X50:    1.20%  (120)  — Very Rare
 *  - X100:   0.25%   (25)  — Extremely Rare
 *  - X1000:  0.05%    (5)  — Exceptionally Rare
 *
 * Never biased by player balance, prior wins/losses, identity, or spin count.
 */
import { MultiplierConfig, MultiplierValue } from './types';
import { RandomSource, selectWeighted } from './RngEngine';

export const MULTIPLIER_TABLE: readonly MultiplierConfig[] = [
  { value: 3, label: 'X3', weight: 6500, probabilityPercent: 65, rarity: 'Common' },
  { value: 5, label: 'X5', weight: 2200, probabilityPercent: 22, rarity: 'Common' },
  { value: 10, label: 'X10', weight: 800, probabilityPercent: 8, rarity: 'Uncommon' },
  { value: 20, label: 'X20', weight: 350, probabilityPercent: 3.5, rarity: 'Rare' },
  { value: 50, label: 'X50', weight: 120, probabilityPercent: 1.2, rarity: 'Very Rare' },
  { value: 100, label: 'X100', weight: 25, probabilityPercent: 0.25, rarity: 'Extremely Rare' },
  { value: 1000, label: 'X1000', weight: 5, probabilityPercent: 0.05, rarity: 'Exceptionally Rare' },
];

export const TOTAL_MULTIPLIER_WEIGHT = 10000;

export class MultiplierEngine {
  constructor() {
    const sum = MULTIPLIER_TABLE.reduce((acc, item) => acc + item.weight, 0);
    if (sum !== TOTAL_MULTIPLIER_WEIGHT) {
      throw new Error(`Multiplier weights must sum to ${TOTAL_MULTIPLIER_WEIGHT}, got ${sum}`);
    }
  }

  public getTable(): readonly MultiplierConfig[] {
    return MULTIPLIER_TABLE;
  }

  public getConfig(value: MultiplierValue): MultiplierConfig {
    const found = MULTIPLIER_TABLE.find((entry) => entry.value === value);
    if (!found) {
      throw new Error(`Unknown multiplier value: ${value}`);
    }
    return found;
  }

  /**
   * Independent unbiased draw using the injected CSPRNG (or seeded PRNG in tests).
   */
  public roll(rng: RandomSource): MultiplierConfig {
    return selectWeighted(MULTIPLIER_TABLE, rng);
  }

  /**
   * Applies multiplier strictly once to the eligible base payout.
   * If baseWin is 0, payout remains 0 (no phantom payout is ever created).
   */
  public apply(baseWin: number, multiplier: MultiplierValue): number {
    if (baseWin <= 0) return 0;
    return Math.round(baseWin * multiplier);
  }
}
