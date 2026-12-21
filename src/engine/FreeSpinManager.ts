/**
 * FreeSpinManager — Manages the 15 Free Spins Bonus Round state, locked bet,
 * separate bonus win accumulator, and single-credit settlement guarantee.
 */
import { FreeSpinState, MultiplierValue } from './types';
import { FREE_SPINS_AWARDED } from './PaytableManager';
import { generateUniqueId } from './RngEngine';

export function createInactiveFreeSpinState(): FreeSpinState {
  return {
    active: false,
    totalSpins: 0,
    remainingSpins: 0,
    completedSpins: 0,
    lockedBet: 0,
    accumulatedWin: 0,
    currentMultiplier: null,
    bestMultiplier: null,
    sessionId: null,
    settled: false,
  };
}

export class FreeSpinManager {
  private state: FreeSpinState = createInactiveFreeSpinState();

  public getState(): FreeSpinState {
    return { ...this.state };
  }

  public restore(saved: FreeSpinState | null): void {
    if (saved && saved.active && !saved.settled) {
      this.state = { ...saved };
    } else {
      this.state = createInactiveFreeSpinState();
    }
  }

  public isActive(): boolean {
    return this.state.active;
  }

  public startSession(lockedBet: number, totalSpins: number = FREE_SPINS_AWARDED): FreeSpinState {
    if (this.state.active) {
      // Prevent duplicate activation
      return this.getState();
    }
    this.state = {
      active: true,
      totalSpins,
      remainingSpins: totalSpins,
      completedSpins: 0,
      lockedBet,
      accumulatedWin: 0,
      currentMultiplier: null,
      bestMultiplier: null,
      sessionId: generateUniqueId('bonus'),
      settled: false,
    };
    return this.getState();
  }

  public consumeSpin(multiplier: MultiplierValue): FreeSpinState {
    if (!this.state.active || this.state.remainingSpins <= 0) {
      throw new Error('Cannot consume free spin when no free spins remain');
    }
    this.state = {
      ...this.state,
      remainingSpins: this.state.remainingSpins - 1,
      completedSpins: this.state.completedSpins + 1,
      currentMultiplier: multiplier,
      bestMultiplier:
        this.state.bestMultiplier === null || multiplier > this.state.bestMultiplier
          ? multiplier
          : this.state.bestMultiplier,
    };
    return this.getState();
  }

  public addWin(amount: number): FreeSpinState {
    if (!this.state.active || amount <= 0) {
      return this.getState();
    }
    this.state = {
      ...this.state,
      accumulatedWin: Math.round(this.state.accumulatedWin + amount),
    };
    return this.getState();
  }

  public hasSpinsRemaining(): boolean {
    return this.state.active && this.state.remainingSpins > 0;
  }

  /**
   * Claims the bonus total payout strictly once.
   * Subsequent calls return 0 to guarantee zero duplicate credits.
   */
  public claimSettlement(): { amount: number; sessionId: string | null } {
    if (!this.state.active || this.state.settled) {
      return { amount: 0, sessionId: null };
    }
    const amount = Math.round(this.state.accumulatedWin);
    const sessionId = this.state.sessionId;
    this.state = {
      ...this.state,
      settled: true,
    };
    return { amount, sessionId };
  }

  public reset(): void {
    this.state = createInactiveFreeSpinState();
  }
}
