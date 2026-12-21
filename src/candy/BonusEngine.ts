import { roundCredits } from './SymbolRegistry';

export interface ActiveBonusState {
  active: boolean;
  spinsLeft: number;
  totalSpins: number;
  cumulativeWin: number;
  baseBet: number;
  triggerScatterWin: number;
  settled: boolean;
  bonusId: string;
}

export class BonusEngine {
  private state: ActiveBonusState | null = null;

  constructor(restored?: Omit<ActiveBonusState, 'settled' | 'bonusId'> | null) {
    if (restored && restored.active && restored.spinsLeft > 0) {
      this.state = {
        ...restored,
        settled: false,
        bonusId: `bonus_restored_${Date.now()}`,
      };
    }
  }

  getState(): ActiveBonusState | null {
    return this.state ? { ...this.state } : null;
  }

  isActive(): boolean {
    return this.state !== null && this.state.active;
  }

  startBonus(
    bonusId: string,
    awardedSpins: number,
    baseBet: number,
    triggerScatterWin: number,
  ): ActiveBonusState {
    this.state = {
      active: true,
      spinsLeft: awardedSpins,
      totalSpins: awardedSpins,
      cumulativeWin: roundCredits(triggerScatterWin),
      baseBet: roundCredits(baseBet),
      triggerScatterWin: roundCredits(triggerScatterWin),
      settled: false,
      bonusId,
    };
    return { ...this.state };
  }

  consumeFreeSpin(): number {
    if (!this.state || !this.state.active || this.state.spinsLeft <= 0) {
      return 0;
    }
    this.state.spinsLeft = Math.max(0, this.state.spinsLeft - 1);
    return this.state.spinsLeft;
  }

  addBonusWin(amount: number): number {
    if (!this.state || !this.state.active) return 0;
    this.state.cumulativeWin = roundCredits(this.state.cumulativeWin + amount);
    return this.state.cumulativeWin;
  }

  retrigger(extraSpins: number): number {
    if (!this.state || !this.state.active || extraSpins <= 0) return 0;
    this.state.spinsLeft += extraSpins;
    this.state.totalSpins += extraSpins;
    return this.state.spinsLeft;
  }

  isComplete(): boolean {
    return this.state !== null && this.state.active && this.state.spinsLeft <= 0;
  }

  /**
   * Finalizes the bonus session strictly once and returns summary payout details.
   * Note: per-spin payouts can either be credited live or at settlement — we clearly return the settled total.
   */
  settle(): { bonusId: string; totalWin: number; totalSpins: number } | null {
    if (!this.state || this.state.settled) return null;
    this.state.settled = true;
    this.state.active = false;
    const summary = {
      bonusId: this.state.bonusId,
      totalWin: this.state.cumulativeWin,
      totalSpins: this.state.totalSpins,
    };
    this.state = null;
    return summary;
  }

  clear(): void {
    this.state = null;
  }
}
