import {
  CreditWallet,
  getBaseBet,
  getBuyFeatureCost,
  getEffectiveBet,
  getMaxBetConfig,
  stepBet,
} from './BetManager';
import { AutoplayManager } from './AutoplayManager';
import { BonusEngine } from './BonusEngine';
import { CryptoRng, RngSource } from './Rng';
import { DEFAULT_SAVE_DATA, loadSaveData, persistSaveData, resetSaveData } from './SaveManager';
import { roundCredits } from './SymbolRegistry';
import { TumbleEngine } from './TumbleEngine';
import {
  AutoplayConfig,
  BetConfig,
  GameMode,
  GameStats,
  Grid6x5,
  RoundHistoryEntry,
  SaveData,
  SettingsConfig,
  SpinSequenceResult,
  WinHighlightEntry,
} from './types';

export interface SpinExecutionOutcome {
  ok: boolean;
  error?: 'INSUFFICIENT_CREDITS' | 'BONUS_ACTIVE' | 'NO_BONUS_ACTIVE' | 'DOUBLE_CHANCE_ACTIVE';
  result?: SpinSequenceResult;
  creditsAfterDebit?: number;
  creditsAfterSettlement?: number;
  bonusSpinsLeft?: number;
  bonusCumulativeWin?: number;
  bonusCompleted?: boolean;
  bonusSummary?: { bonusId: string; totalWin: number; totalSpins: number } | null;
}

/**
 * Pure headless game controller orchestrating wallet, bet config, tumbles,
 * Free Spins bonus lifecycle, Buy Feature, Double Chance, stats, and saves.
 */
export class CandyGameController {
  private readonly tumbleEngine: TumbleEngine;
  private readonly wallet: CreditWallet;
  private readonly bonusEngine: BonusEngine;
  private readonly autoplayManager: AutoplayManager;
  private rng: RngSource;
  private betConfig: BetConfig;
  private settings: SettingsConfig;
  private stats: GameStats;
  private history: RoundHistoryEntry[];
  private highlights: WinHighlightEntry[];
  private spinSeq = 0;

  constructor(options?: { rng?: RngSource; initialSave?: SaveData; skipStorageLoad?: boolean }) {
    this.tumbleEngine = new TumbleEngine();
    this.autoplayManager = new AutoplayManager();
    this.rng = options?.rng ?? new CryptoRng();
    const save = options?.initialSave ?? (options?.skipStorageLoad ? structuredClone(DEFAULT_SAVE_DATA) : loadSaveData());
    this.wallet = new CreditWallet(save.credits);
    this.betConfig = { ...save.betConfig };
    this.settings = { ...save.settings };
    this.stats = { ...save.stats };
    this.history = [...save.history];
    this.highlights = Array.isArray(save.highlights) ? [...save.highlights] : [];
    this.bonusEngine = new BonusEngine(save.activeBonus);
    this.skipPersist = Boolean(options?.skipStorageLoad);
  }

  private readonly skipPersist: boolean;

  setRng(rng: RngSource): void {
    this.rng = rng;
  }

  getMode(): GameMode {
    return this.bonusEngine.isActive() ? GameMode.FREE_SPINS : GameMode.BASE;
  }

  getCredits(): number {
    return this.wallet.getBalance();
  }

  getBetConfig(): BetConfig {
    return { ...this.betConfig };
  }

  getBaseBet(): number {
    return getBaseBet(this.betConfig);
  }

  getEffectiveBet(): number {
    return getEffectiveBet(this.betConfig);
  }

  getBuyFeatureCost(): number {
    return getBuyFeatureCost(this.betConfig);
  }

  getSettings(): SettingsConfig {
    return { ...this.settings };
  }

  getStats(): GameStats {
    return { ...this.stats };
  }

  getHistory(): RoundHistoryEntry[] {
    return [...this.history];
  }

  getHighlights(): WinHighlightEntry[] {
    return [...this.highlights];
  }

  getBonusState() {
    return this.bonusEngine.getState();
  }

  getAutoplayConfig(): AutoplayConfig {
    return this.autoplayManager.getConfig();
  }

  getAutoplayManager(): AutoplayManager {
    return this.autoplayManager;
  }

  setBetConfig(next: Partial<BetConfig>): BetConfig {
    if (this.bonusEngine.isActive()) return this.getBetConfig();
    this.betConfig = {
      ...this.betConfig,
      ...next,
    };
    this.save();
    return this.getBetConfig();
  }

  stepBet(dir: 1 | -1): BetConfig {
    if (this.bonusEngine.isActive()) return this.getBetConfig();
    this.betConfig = stepBet(this.betConfig, dir);
    this.save();
    return this.getBetConfig();
  }

  toggleDoubleChance(): BetConfig {
    if (this.bonusEngine.isActive()) return this.getBetConfig();
    this.betConfig = {
      ...this.betConfig,
      doubleChance: !this.betConfig.doubleChance,
    };
    this.save();
    return this.getBetConfig();
  }

  setMaxBet(): BetConfig {
    if (this.bonusEngine.isActive()) return this.getBetConfig();
    this.betConfig = getMaxBetConfig(this.betConfig.doubleChance);
    this.save();
    return this.getBetConfig();
  }

  updateSettings(partial: Partial<SettingsConfig>): SettingsConfig {
    this.settings = { ...this.settings, ...partial };
    this.save();
    return this.getSettings();
  }

  refillDemoCredits(amount = DEFAULT_SAVE_DATA.credits): number {
    if (this.bonusEngine.isActive()) return this.wallet.getBalance();
    this.wallet.setBalance(amount);
    this.save();
    return this.wallet.getBalance();
  }

  resetAll(): SaveData {
    const fresh = resetSaveData();
    this.wallet.setBalance(fresh.credits);
    this.betConfig = { ...fresh.betConfig };
    this.settings = { ...fresh.settings };
    this.stats = { ...fresh.stats };
    this.history = [];
    this.highlights = [];
    this.bonusEngine.clear();
    this.autoplayManager.stop();
    return fresh;
  }

  createPreviewGrid(): Grid6x5 {
    return this.tumbleEngine.generateInitialGrid(GameMode.BASE, false, this.rng, false);
  }

  /**
   * Executes a single base spin (debits bet idempotently), returning the full tumble sequence.
   * Caller calls settleSpinOutcome(result) once animation completes (or immediately in tests).
   */
  executeBaseSpin(presetInitialGrid?: Grid6x5): SpinExecutionOutcome {
    if (this.bonusEngine.isActive()) {
      return { ok: false, error: 'BONUS_ACTIVE' };
    }
    const baseBet = this.getBaseBet();
    const effectiveBet = this.getEffectiveBet();
    const spinId = `spin_${Date.now()}_${++this.spinSeq}`;

    if (!this.wallet.debit(spinId, effectiveBet)) {
      return { ok: false, error: 'INSUFFICIENT_CREDITS' };
    }

    const creditsAfterDebit = this.wallet.getBalance();
    this.stats.totalSpins++;
    this.stats.totalWagered = roundCredits(this.stats.totalWagered + effectiveBet);

    const result = this.tumbleEngine.resolveSpin({
      spinId,
      mode: GameMode.BASE,
      baseBet,
      effectiveBet,
      doubleChance: this.betConfig.doubleChance,
      isBuyFeature: false,
      rng: this.rng,
      presetInitialGrid,
    });

    this.save();
    return {
      ok: true,
      result,
      creditsAfterDebit,
    };
  }

  /**
   * Purchases Free Spins feature (100x BASE bet, disabled when Double Chance is ON).
   */
  executeBuyFeature(): SpinExecutionOutcome {
    if (this.bonusEngine.isActive()) {
      return { ok: false, error: 'BONUS_ACTIVE' };
    }
    if (this.betConfig.doubleChance) {
      return { ok: false, error: 'DOUBLE_CHANCE_ACTIVE' };
    }
    const baseBet = this.getBaseBet();
    const cost = getBuyFeatureCost(this.betConfig);
    const spinId = `buy_${Date.now()}_${++this.spinSeq}`;

    if (!this.wallet.debit(spinId, cost)) {
      return { ok: false, error: 'INSUFFICIENT_CREDITS' };
    }

    const creditsAfterDebit = this.wallet.getBalance();
    this.stats.totalSpins++;
    this.stats.totalWagered = roundCredits(this.stats.totalWagered + cost);

    const result = this.tumbleEngine.resolveSpin({
      spinId,
      mode: GameMode.BASE,
      baseBet,
      effectiveBet: cost,
      doubleChance: false,
      isBuyFeature: true,
      rng: this.rng,
    });

    this.save();
    return {
      ok: true,
      result,
      creditsAfterDebit,
    };
  }

  /**
   * Executes one Free Spin inside an active bonus round (no credit deduction).
   */
  executeFreeSpin(presetInitialGrid?: Grid6x5): SpinExecutionOutcome {
    const bonus = this.bonusEngine.getState();
    if (!bonus || !bonus.active || bonus.spinsLeft <= 0) {
      return { ok: false, error: 'NO_BONUS_ACTIVE' };
    }
    const spinId = `fs_${Date.now()}_${++this.spinSeq}`;
    const spinsLeftAfterConsume = this.bonusEngine.consumeFreeSpin();

    const result = this.tumbleEngine.resolveSpin({
      spinId,
      mode: GameMode.FREE_SPINS,
      baseBet: bonus.baseBet,
      effectiveBet: 0,
      doubleChance: false,
      isBuyFeature: false,
      rng: this.rng,
      presetInitialGrid,
    });

    if (result.retriggeredFreeSpins && result.awardedFreeSpins > 0) {
      this.bonusEngine.retrigger(result.awardedFreeSpins);
    }

    this.stats.totalSpins++;
    this.save();
    return {
      ok: true,
      result,
      creditsAfterDebit: this.wallet.getBalance(),
      bonusSpinsLeft: this.bonusEngine.getState()?.spinsLeft ?? spinsLeftAfterConsume,
    };
  }

  /**
   * Idempotently credits spin winnings, updates stats/history, starts or advances Free Spins.
   */
  settleSpinResult(result: SpinSequenceResult): {
    credits: number;
    bonusStarted: boolean;
    bonusCompleted: boolean;
    bonusSummary: { bonusId: string; totalWin: number; totalSpins: number } | null;
    bonusCumulativeWin: number;
  } {
    // Credit winning amount strictly once per unique spinId
    if (result.finalWin > 0) {
      this.wallet.credit(result.spinId, result.finalWin);
      this.stats.totalWon = roundCredits(this.stats.totalWon + result.finalWin);
      if (result.finalWin > this.stats.biggestWin) {
        this.stats.biggestWin = result.finalWin;
      }
    }
    if (result.totalMultiplierSum > this.stats.bestMultiplier) {
      this.stats.bestMultiplier = result.totalMultiplierSum;
    }

    let bonusStarted = false;
    let bonusCompleted = false;
    let bonusSummary: { bonusId: string; totalWin: number; totalSpins: number } | null = null;
    let bonusCumulativeWin = 0;

    if (result.mode === GameMode.BASE && result.triggeredFreeSpins) {
      this.stats.bonusTriggers++;
      // Initialize bonus round with trigger spin's scatter + base tumble win already credited live
      this.bonusEngine.startBonus(
        `bonus_${result.spinId}`,
        result.awardedFreeSpins,
        result.baseBet,
        result.finalWin,
      );
      bonusStarted = true;
      bonusCumulativeWin = this.bonusEngine.getState()?.cumulativeWin ?? result.finalWin;
    } else if (result.mode === GameMode.FREE_SPINS && this.bonusEngine.isActive()) {
      bonusCumulativeWin = this.bonusEngine.addBonusWin(result.finalWin);
      if (this.bonusEngine.isComplete()) {
        bonusCompleted = true;
        bonusSummary = this.bonusEngine.settle();
      }
    }

    this.history.unshift({
      spinId: result.spinId,
      timestamp: Date.now(),
      mode: result.mode,
      bet: result.effectiveBet,
      tumbleCount: result.steps.length,
      multiplierSum: result.totalMultiplierSum,
      win: result.finalWin,
      triggeredBonus: result.triggeredFreeSpins,
    });
    if (this.history.length > 40) {
      this.history.length = 40;
    }

    if (result.finalWin > 0 && !this.highlights.some((h) => h.spinId === result.spinId)) {
      const winMultiplier =
        result.baseBet > 0 ? Math.round((result.finalWin / result.baseBet) * 100) / 100 : 0;
      const bombValues = result.activeBombs.map((b) => b.value).sort((a, b) => b - a);
      this.highlights.push({
        spinId: result.spinId,
        timestamp: Date.now(),
        mode: result.mode,
        baseBet: result.baseBet,
        bet: result.effectiveBet,
        win: result.finalWin,
        winMultiplier,
        tumbleCount: result.steps.length,
        multiplierSum: result.totalMultiplierSum,
        bombValues,
        scatterCount: result.scatterCount,
      });
      this.highlights.sort((a, b) => b.winMultiplier - a.winMultiplier || b.win - a.win);
      if (this.highlights.length > 10) {
        this.highlights.length = 10;
      }
    }

    this.save();
    return {
      credits: this.wallet.getBalance(),
      bonusStarted,
      bonusCompleted,
      bonusSummary,
      bonusCumulativeWin,
    };
  }

  private save(): void {
    if (this.skipPersist) return;
    const bonus = this.bonusEngine.getState();
    persistSaveData({
      version: 1,
      credits: this.wallet.getBalance(),
      betConfig: this.betConfig,
      settings: this.settings,
      stats: this.stats,
      history: this.history,
      highlights: this.highlights,
      activeBonus: bonus && bonus.active
        ? {
            active: bonus.active,
            spinsLeft: bonus.spinsLeft,
            totalSpins: bonus.totalSpins,
            cumulativeWin: bonus.cumulativeWin,
            baseBet: bonus.baseBet,
            triggerScatterWin: bonus.triggerScatterWin,
          }
        : null,
    });
  }
}
