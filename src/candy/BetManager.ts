import {
  BASE_BET_MULTIPLIER,
  BetConfig,
  BUY_FEATURE_COST_MULTIPLIER,
  DOUBLE_CHANCE_BET_MULTIPLIER,
} from './types';
import { roundCredits } from './SymbolRegistry';

export const COIN_VALUE_STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1.0, 2.0] as const;
export const BET_LEVEL_MIN = 1;
export const BET_LEVEL_MAX = 10;

export function getBaseBet(config: Pick<BetConfig, 'betLevel' | 'coinValue'>): number {
  return roundCredits(config.betLevel * config.coinValue * BASE_BET_MULTIPLIER);
}

export function getEffectiveBet(config: BetConfig): number {
  const mult = config.doubleChance ? DOUBLE_CHANCE_BET_MULTIPLIER : BASE_BET_MULTIPLIER;
  return roundCredits(config.betLevel * config.coinValue * mult);
}

export function getDoubleChancePreviewBet(config: Pick<BetConfig, 'betLevel' | 'coinValue'>): number {
  return roundCredits(config.betLevel * config.coinValue * DOUBLE_CHANCE_BET_MULTIPLIER);
}

export function getBuyFeatureCost(config: Pick<BetConfig, 'betLevel' | 'coinValue'>): number {
  return roundCredits(getBaseBet(config) * BUY_FEATURE_COST_MULTIPLIER);
}

export function getMaxBetConfig(doubleChance: boolean): BetConfig {
  return {
    betLevel: BET_LEVEL_MAX,
    coinValue: COIN_VALUE_STEPS[COIN_VALUE_STEPS.length - 1],
    doubleChance,
  };
}

/** Step total bet up or down smoothly across combined coin value and bet level ladder */
const BET_LADDER: Array<{ betLevel: number; coinValue: number }> = (() => {
  const combos: Array<{ betLevel: number; coinValue: number; base: number }> = [];
  for (const cv of COIN_VALUE_STEPS) {
    for (let lvl = BET_LEVEL_MIN; lvl <= BET_LEVEL_MAX; lvl++) {
      combos.push({ betLevel: lvl, coinValue: cv, base: roundCredits(lvl * cv * BASE_BET_MULTIPLIER) });
    }
  }
  combos.sort((a, b) => a.base - b.base || a.coinValue - b.coinValue);
  const unique: Array<{ betLevel: number; coinValue: number }> = [];
  let prevBase = -1;
  for (const c of combos) {
    if (c.base !== prevBase) {
      unique.push({ betLevel: c.betLevel, coinValue: c.coinValue });
      prevBase = c.base;
    }
  }
  return unique;
})();

export function stepBet(config: BetConfig, direction: 1 | -1): BetConfig {
  const currentBase = getBaseBet(config);
  let idx = BET_LADDER.findIndex(
    (entry) => roundCredits(entry.betLevel * entry.coinValue * BASE_BET_MULTIPLIER) >= currentBase,
  );
  if (idx === -1) idx = BET_LADDER.length - 1;
  const nextIdx = Math.max(0, Math.min(BET_LADDER.length - 1, idx + direction));
  return {
    ...config,
    betLevel: BET_LADDER[nextIdx].betLevel,
    coinValue: BET_LADDER[nextIdx].coinValue,
  };
}

/**
 * Idempotent virtual-credit wallet ledger preventing double charges or duplicate payouts.
 */
export class CreditWallet {
  private balance: number;
  private readonly settledTxIds = new Set<string>();

  constructor(initialCredits: number) {
    this.balance = roundCredits(Math.max(0, initialCredits));
  }

  getBalance(): number {
    return this.balance;
  }

  setBalance(amount: number): void {
    this.balance = roundCredits(Math.max(0, amount));
  }

  canAfford(amount: number): boolean {
    return this.balance + 1e-9 >= roundCredits(amount);
  }

  debit(txId: string, amount: number): boolean {
    const clean = roundCredits(amount);
    if (clean < 0) return false;
    if (this.settledTxIds.has(`D:${txId}`)) return false;
    if (!this.canAfford(clean)) return false;
    this.balance = roundCredits(this.balance - clean);
    this.settledTxIds.add(`D:${txId}`);
    return true;
  }

  credit(txId: string, amount: number): boolean {
    const clean = roundCredits(amount);
    if (clean < 0) return false;
    if (this.settledTxIds.has(`C:${txId}`)) return false;
    this.balance = roundCredits(this.balance + clean);
    this.settledTxIds.add(`C:${txId}`);
    return true;
  }
}

export function formatCredits(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}$${Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
