/**
 * PaytableManager — Authoritative payout multipliers for every symbol and match count.
 * Line payouts are expressed as multiples of (TOTAL_BET / 25) = LINE_BET.
 * Scatter payouts are expressed as multiples of TOTAL_BET.
 */
import { SymbolId } from './types';

export const PAYLINE_COUNT = 25;

export interface LinePayoutEntry {
  3: number;
  4: number;
  5: number;
}

/**
 * Multipliers applied to LINE_BET (totalBet / 25).
 * Calibrated for crisp, rewarding entertainment pacing in virtual credits.
 */
export const LINE_PAYTABLE: Partial<Record<SymbolId, LinePayoutEntry>> = {
  [SymbolId.SEVEN]: { 3: 50, 4: 180, 5: 750 },
  [SymbolId.CROWN]: { 3: 40, 4: 130, 5: 500 },
  [SymbolId.DIAMOND]: { 3: 30, 4: 100, 5: 350 },
  [SymbolId.BELL]: { 3: 20, 4: 65, 5: 200 },
  [SymbolId.BAR]: { 3: 15, 4: 50, 5: 150 },
  [SymbolId.WATERMELON]: { 3: 12, 4: 35, 5: 100 },
  [SymbolId.GRAPES]: { 3: 10, 4: 28, 5: 80 },
  [SymbolId.PLUM]: { 3: 8, 4: 22, 5: 65 },
  [SymbolId.CHERRY]: { 3: 6, 4: 18, 5: 50 },
  [SymbolId.WILD]: { 3: 60, 4: 220, 5: 1000 },
};

/**
 * SCATTER symbol pays anywhere on the 5x3 grid as a multiple of TOTAL_BET.
 */
export const SCATTER_PAYTABLE: Record<number, number> = {
  3: 2,
  4: 10,
  5: 50,
};

export const BET_STEPS: readonly number[] = [25, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 2500];
export const DEFAULT_BET = 100;
export const STARTING_BALANCE = 10000;
export const BONUS_TRIGGER_MIN_COUNT = 4;
export const FREE_SPINS_AWARDED = 15;

export class PaytableManager {
  public getLineMultiplier(symbol: SymbolId, matchCount: number): number {
    const entry = LINE_PAYTABLE[symbol];
    if (!entry) return 0;
    if (matchCount >= 5) return entry[5];
    if (matchCount === 4) return entry[4];
    if (matchCount === 3) return entry[3];
    return 0;
  }

  public getLinePayout(symbol: SymbolId, matchCount: number, totalBet: number): number {
    const mult = this.getLineMultiplier(symbol, matchCount);
    if (mult <= 0) return 0;
    const lineBet = totalBet / PAYLINE_COUNT;
    return Math.round(lineBet * mult);
  }

  public getScatterMultiplier(scatterCount: number): number {
    if (scatterCount >= 5) return SCATTER_PAYTABLE[5];
    if (scatterCount === 4) return SCATTER_PAYTABLE[4];
    if (scatterCount === 3) return SCATTER_PAYTABLE[3];
    return 0;
  }

  public getScatterPayout(scatterCount: number, totalBet: number): number {
    const mult = this.getScatterMultiplier(scatterCount);
    if (mult <= 0) return 0;
    return Math.round(totalBet * mult);
  }

  public getAllLinePayouts(): Array<{ symbol: SymbolId; payouts: LinePayoutEntry }> {
    return (Object.entries(LINE_PAYTABLE) as Array<[SymbolId, LinePayoutEntry]>).map(
      ([symbol, payouts]) => ({ symbol, payouts }),
    );
  }
}
