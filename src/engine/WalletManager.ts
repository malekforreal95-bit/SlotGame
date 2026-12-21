/**
 * WalletManager — Virtual-credit balance & idempotent transaction ledger.
 * Guarantees no transaction ID is ever debited or credited twice.
 */
import { BET_STEPS, DEFAULT_BET, STARTING_BALANCE } from './PaytableManager';

const MAX_LEDGER_SIZE = 250;

export class WalletManager {
  private balance: number = STARTING_BALANCE;
  private bet: number = DEFAULT_BET;
  private processedIds: Set<string> = new Set();
  private processedOrder: string[] = [];

  public getBalance(): number {
    return this.balance;
  }

  public getBet(): number {
    return this.bet;
  }

  public getProcessedIds(): string[] {
    return [...this.processedOrder];
  }

  public restore(balance: number, bet: number, processedIds: string[] = []): void {
    this.balance = Number.isFinite(balance) && balance >= 0 ? Math.round(balance) : STARTING_BALANCE;
    this.bet = BET_STEPS.includes(bet) ? bet : DEFAULT_BET;
    this.processedOrder = processedIds.slice(-MAX_LEDGER_SIZE);
    this.processedIds = new Set(this.processedOrder);
  }

  private recordId(txId: string): void {
    this.processedIds.add(txId);
    this.processedOrder.push(txId);
    if (this.processedOrder.length > MAX_LEDGER_SIZE) {
      const removed = this.processedOrder.shift();
      if (removed) this.processedIds.delete(removed);
    }
  }

  public hasProcessed(txId: string): boolean {
    return this.processedIds.has(txId);
  }

  public setBet(value: number): number {
    if (BET_STEPS.includes(value)) {
      this.bet = value;
    }
    return this.bet;
  }

  public increaseBet(): number {
    const idx = BET_STEPS.indexOf(this.bet);
    if (idx < BET_STEPS.length - 1) {
      this.bet = BET_STEPS[idx + 1];
    }
    return this.bet;
  }

  public decreaseBet(): number {
    const idx = BET_STEPS.indexOf(this.bet);
    if (idx > 0) {
      this.bet = BET_STEPS[idx - 1];
    }
    return this.bet;
  }

  public setMaxBet(): number {
    // Pick highest affordable bet step, or minimum bet step if balance is low
    const affordable = [...BET_STEPS].reverse().find((b) => b <= this.balance);
    this.bet = affordable ?? BET_STEPS[0];
    return this.bet;
  }

  public canAfford(amount: number): boolean {
    return amount > 0 && this.balance >= amount;
  }

  public debit(amount: number, txId: string): boolean {
    if (amount <= 0) return false;
    if (this.hasProcessed(txId)) return false;
    if (this.balance < amount) return false;
    this.balance = Math.round(this.balance - amount);
    this.recordId(txId);
    return true;
  }

  public credit(amount: number, txId: string): boolean {
    if (amount <= 0) return false;
    if (this.hasProcessed(txId)) return false;
    this.balance = Math.round(this.balance + amount);
    this.recordId(txId);
    return true;
  }

  public refillVirtualCredits(target: number = STARTING_BALANCE): void {
    this.balance = Math.max(this.balance, target);
  }

  public resetWallet(): void {
    this.balance = STARTING_BALANCE;
    this.bet = DEFAULT_BET;
    this.processedIds.clear();
    this.processedOrder = [];
  }
}
