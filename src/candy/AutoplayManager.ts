import { AutoplayConfig, SpinSequenceResult, WinTier } from './types';

export const DEFAULT_AUTOPLAY_CONFIG: AutoplayConfig = {
  enabled: false,
  remainingSpins: 50,
  totalSpins: 50,
  turboSpin: false,
  quickSpin: false,
  skipScreens: false,
  stopOnBonus: true,
  stopOnBigWin: false,
  stopOnLossLimit: null,
  stopOnSingleWinLimit: null,
};

export interface AutoplayStopCheck {
  shouldStop: boolean;
  reason: string | null;
}

export class AutoplayManager {
  private config: AutoplayConfig = { ...DEFAULT_AUTOPLAY_CONFIG };
  private startingCredits = 0;

  getConfig(): AutoplayConfig {
    return { ...this.config };
  }

  start(nextConfig: Partial<AutoplayConfig>, totalSpins: number, currentCredits: number): AutoplayConfig {
    this.startingCredits = currentCredits;
    this.config = {
      ...this.config,
      ...nextConfig,
      enabled: true,
      totalSpins,
      remainingSpins: totalSpins,
    };
    return this.getConfig();
  }

  stop(): AutoplayConfig {
    this.config = {
      ...this.config,
      enabled: false,
      remainingSpins: 0,
    };
    return this.getConfig();
  }

  decrement(): number {
    if (!this.config.enabled) return 0;
    this.config.remainingSpins = Math.max(0, this.config.remainingSpins - 1);
    if (this.config.remainingSpins <= 0) {
      this.config.enabled = false;
    }
    return this.config.remainingSpins;
  }

  checkStopConditions(
    result: SpinSequenceResult,
    currentCredits: number,
    nextBetCost: number,
  ): AutoplayStopCheck {
    if (!this.config.enabled) {
      return { shouldStop: true, reason: 'DISABLED' };
    }
    if (this.config.remainingSpins <= 0) {
      return { shouldStop: true, reason: 'COMPLETED' };
    }
    if (this.config.stopOnBonus && result.triggeredFreeSpins) {
      return { shouldStop: true, reason: 'BONUS_TRIGGERED' };
    }
    if (this.config.stopOnBigWin && result.winTier !== WinTier.NONE) {
      return { shouldStop: true, reason: 'BIG_WIN' };
    }
    if (
      this.config.stopOnSingleWinLimit !== null &&
      this.config.stopOnSingleWinLimit > 0 &&
      result.finalWin >= this.config.stopOnSingleWinLimit
    ) {
      return { shouldStop: true, reason: 'SINGLE_WIN_LIMIT' };
    }
    if (
      this.config.stopOnLossLimit !== null &&
      this.config.stopOnLossLimit > 0 &&
      this.startingCredits - currentCredits >= this.config.stopOnLossLimit
    ) {
      return { shouldStop: true, reason: 'LOSS_LIMIT' };
    }
    if (currentCredits < nextBetCost) {
      return { shouldStop: true, reason: 'INSUFFICIENT_CREDITS' };
    }
    return { shouldStop: false, reason: null };
  }
}
