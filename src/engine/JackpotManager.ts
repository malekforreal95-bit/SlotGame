/**
 * JackpotManager — Manages the 4 virtual-credit progressive Jackpot tiers:
 * MINI, MINOR, MAJOR, GRAND. Entertainment virtual credits only.
 */
import { JackpotPools, JackpotTier, JackpotWin, LineWin, MultiplierValue } from './types';

export const BASE_JACKPOT_SEEDS: JackpotPools = {
  MINI: 2500,
  MINOR: 12500,
  MAJOR: 50000,
  GRAND: 250000,
};

export const JACKPOT_CONTRIBUTION_RATES: Record<JackpotTier, number> = {
  MINI: 0.008,
  MINOR: 0.005,
  MAJOR: 0.003,
  GRAND: 0.002,
};

export class JackpotManager {
  private pools: JackpotPools = { ...BASE_JACKPOT_SEEDS };

  public getPools(): JackpotPools {
    return {
      MINI: Math.floor(this.pools.MINI),
      MINOR: Math.floor(this.pools.MINOR),
      MAJOR: Math.floor(this.pools.MAJOR),
      GRAND: Math.floor(this.pools.GRAND),
    };
  }

  public restore(saved?: Partial<JackpotPools> | null): void {
    if (!saved) {
      this.pools = { ...BASE_JACKPOT_SEEDS };
      return;
    }
    this.pools = {
      MINI: Math.max(BASE_JACKPOT_SEEDS.MINI, Number(saved.MINI) || BASE_JACKPOT_SEEDS.MINI),
      MINOR: Math.max(BASE_JACKPOT_SEEDS.MINOR, Number(saved.MINOR) || BASE_JACKPOT_SEEDS.MINOR),
      MAJOR: Math.max(BASE_JACKPOT_SEEDS.MAJOR, Number(saved.MAJOR) || BASE_JACKPOT_SEEDS.MAJOR),
      GRAND: Math.max(BASE_JACKPOT_SEEDS.GRAND, Number(saved.GRAND) || BASE_JACKPOT_SEEDS.GRAND),
    };
  }

  public contribute(bet: number): void {
    if (bet <= 0) return;
    this.pools.MINI += bet * JACKPOT_CONTRIBUTION_RATES.MINI;
    this.pools.MINOR += bet * JACKPOT_CONTRIBUTION_RATES.MINOR;
    this.pools.MAJOR += bet * JACKPOT_CONTRIBUTION_RATES.MAJOR;
    this.pools.GRAND += bet * JACKPOT_CONTRIBUTION_RATES.GRAND;
  }

  /**
   * Evaluates deterministic symbol/multiplier jackpot awards so every jackpot
   * tier is verifiable and fair without hidden rigging:
   *  - GRAND: X1000 multiplier on a winning Free Spin, OR 5 WILD on any active payline
   *  - MAJOR: X100 multiplier on a winning Free Spin, OR 5 Lucky SEVEN on any active payline
   *  - MINOR: X50 multiplier on a winning Free Spin, OR 5 Golden CROWN on any active payline
   *  - MINI:  X20 multiplier on a winning Free Spin, OR 5 Sapphire DIAMOND on any active payline
   */
  public evaluateJackpot(
    lineWins: LineWin[],
    multiplierApplied: MultiplierValue | null,
    baseTotalWin: number,
  ): JackpotWin | null {
    const hasFiveWild = lineWins.some((w) => w.symbolId === 'WILD' && w.matchCount === 5);
    const hasFiveSeven = lineWins.some((w) => w.symbolId === 'SEVEN' && w.matchCount === 5);
    const hasFiveCrown = lineWins.some((w) => w.symbolId === 'CROWN' && w.matchCount === 5);
    const hasFiveDiamond = lineWins.some((w) => w.symbolId === 'DIAMOND' && w.matchCount === 5);

    if ((multiplierApplied === 1000 && baseTotalWin > 0) || hasFiveWild) {
      return {
        tier: 'GRAND',
        amount: Math.floor(this.pools.GRAND),
        reason: hasFiveWild ? '5 Royal WILD symbols on a payline' : 'X1000 Multiplier on winning Free Spin',
      };
    }
    if ((multiplierApplied === 100 && baseTotalWin > 0) || hasFiveSeven) {
      return {
        tier: 'MAJOR',
        amount: Math.floor(this.pools.MAJOR),
        reason: hasFiveSeven ? '5 Lucky Seven symbols on a payline' : 'X100 Multiplier on winning Free Spin',
      };
    }
    if ((multiplierApplied === 50 && baseTotalWin > 0) || hasFiveCrown) {
      return {
        tier: 'MINOR',
        amount: Math.floor(this.pools.MINOR),
        reason: hasFiveCrown ? '5 Golden Crown symbols on a payline' : 'X50 Multiplier on winning Free Spin',
      };
    }
    if ((multiplierApplied === 20 && baseTotalWin > 0) || hasFiveDiamond) {
      return {
        tier: 'MINI',
        amount: Math.floor(this.pools.MINI),
        reason: hasFiveDiamond ? '5 Sapphire Diamond symbols on a payline' : 'X20 Multiplier on winning Free Spin',
      };
    }
    return null;
  }

  public resetTier(tier: JackpotTier): void {
    this.pools[tier] = BASE_JACKPOT_SEEDS[tier];
  }

  public resetAll(): void {
    this.pools = { ...BASE_JACKPOT_SEEDS };
  }
}
