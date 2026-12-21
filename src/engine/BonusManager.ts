/**
 * BonusManager — Evaluates the 4+ BONUS/SCATTER trigger across all 15 visible positions
 * of a single completed spin (never across separate spins).
 */
import { ReelGrid, ScatterWin } from './types';
import { BONUS_TRIGGER_MIN_COUNT, FREE_SPINS_AWARDED } from './PaytableManager';
import { PaylineEngine } from './PaylineEngine';

export interface BonusEvaluation {
  triggered: boolean;
  triggerCount: number;
  requiredCount: number;
  spinsAwarded: number;
  scatterWin: ScatterWin;
}

export class BonusManager {
  constructor(private readonly paylineEngine: PaylineEngine) {}

  public evaluate(grid: ReelGrid, totalBet: number, isAlreadyInBonus: boolean): BonusEvaluation {
    const scatterWin = this.paylineEngine.evaluateScatters(grid, totalBet);
    // Prevent duplicate Bonus activation while already inside the Bonus Round.
    const triggered = !isAlreadyInBonus && scatterWin.totalTriggerCount >= BONUS_TRIGGER_MIN_COUNT;

    return {
      triggered,
      triggerCount: scatterWin.totalTriggerCount,
      requiredCount: BONUS_TRIGGER_MIN_COUNT,
      spinsAwarded: triggered ? FREE_SPINS_AWARDED : 0,
      scatterWin,
    };
  }
}
