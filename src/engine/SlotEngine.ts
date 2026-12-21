/**
 * SlotEngine — Master state machine orchestrating all slot modules.
 *
 * State Flow:
 *   IDLE -> SPINNING -> REEL_STOPPING -> CALCULATING ->
 *     (WIN_PRESENTATION -> IDLE) |
 *     (BONUS_TRIGGERED -> BONUS_INTRO -> BONUS_SPINNING <-> CALCULATING -> BONUS_SUMMARY -> RETURN_TO_NORMAL -> IDLE)
 *
 * Strict invariants:
 * - No simultaneous spins.
 * - Random outcome is generated BEFORE spin animation starts.
 * - Free Spins never deduct from normal balance.
 * - Bonus winnings accumulate separately and are credited strictly once upon Bonus settlement.
 * - Duplicate payouts prevented by idempotent transaction IDs.
 */
import {
  EngineSnapshot,
  GameState,
  MultiplierValue,
  ReelGrid,
  SoundSettings,
  SpinCalculationResult,
  SpinHistoryEntry,
  SpinStatistics,
  SymbolId,
} from './types';
import { CryptoRandomSource, RandomSource, generateUniqueId } from './RngEngine';
import { SymbolManager } from './SymbolManager';
import { PaytableManager, FREE_SPINS_AWARDED, STARTING_BALANCE } from './PaytableManager';
import { PaylineEngine } from './PaylineEngine';
import { MultiplierEngine } from './MultiplierEngine';
import { JackpotManager } from './JackpotManager';
import { BonusManager } from './BonusManager';
import { FreeSpinManager } from './FreeSpinManager';
import { WalletManager } from './WalletManager';
import { ReelController } from './ReelController';
import { SaveManager, createDefaultStats } from './SaveManager';
import { AnimationManager } from './AnimationManager';
import { AudioManager } from './AudioManager';

const ALLOWED_TRANSITIONS: Record<GameState, readonly GameState[]> = {
  [GameState.IDLE]: [GameState.SPINNING, GameState.BONUS_INTRO],
  [GameState.SPINNING]: [GameState.REEL_STOPPING],
  [GameState.REEL_STOPPING]: [GameState.CALCULATING],
  [GameState.CALCULATING]: [
    GameState.IDLE,
    GameState.WIN_PRESENTATION,
    GameState.BONUS_TRIGGERED,
    GameState.BONUS_SPINNING,
    GameState.BONUS_SUMMARY,
  ],
  [GameState.WIN_PRESENTATION]: [GameState.IDLE, GameState.BONUS_TRIGGERED, GameState.BONUS_SPINNING, GameState.BONUS_SUMMARY],
  [GameState.BONUS_TRIGGERED]: [GameState.BONUS_INTRO],
  [GameState.BONUS_INTRO]: [GameState.BONUS_SPINNING, GameState.BONUS_SUMMARY],
  [GameState.BONUS_SPINNING]: [GameState.REEL_STOPPING, GameState.CALCULATING],
  [GameState.BONUS_SUMMARY]: [GameState.RETURN_TO_NORMAL],
  [GameState.RETURN_TO_NORMAL]: [GameState.IDLE],
};

function createShowcaseGrid(): ReelGrid {
  return [
    [SymbolId.CROWN, SymbolId.SEVEN, SymbolId.DIAMOND],
    [SymbolId.WILD, SymbolId.SEVEN, SymbolId.BELL],
    [SymbolId.BONUS, SymbolId.CROWN, SymbolId.CHERRY],
    [SymbolId.DIAMOND, SymbolId.SEVEN, SymbolId.BAR],
    [SymbolId.SCATTER, SymbolId.CROWN, SymbolId.GRAPES],
  ];
}

export type EngineListener = (snapshot: EngineSnapshot) => void;

export interface SlotEngineOptions {
  rng?: RandomSource;
  disablePersistence?: boolean;
  disableAudio?: boolean;
}

export class SlotEngine {
  public readonly rng: RandomSource;
  public readonly symbolManager = new SymbolManager();
  public readonly paytableManager = new PaytableManager();
  public readonly paylineEngine = new PaylineEngine(this.symbolManager, this.paytableManager);
  public readonly multiplierEngine = new MultiplierEngine();
  public readonly jackpotManager = new JackpotManager();
  public readonly bonusManager = new BonusManager(this.paylineEngine);
  public readonly freeSpinManager = new FreeSpinManager();
  public readonly walletManager = new WalletManager();
  public readonly reelController = new ReelController(this.symbolManager);
  public readonly saveManager = new SaveManager();
  public readonly animationManager = new AnimationManager();
  public readonly audioManager: AudioManager | null;

  private readonly disablePersistence: boolean;
  private listeners: Set<EngineListener> = new Set();
  private timers: Set<ReturnType<typeof setTimeout>> = new Set();

  private state: GameState = GameState.IDLE;
  private screen: 'TITLE' | 'GAME' = 'TITLE';
  private grid: ReelGrid = createShowcaseGrid();
  private reelSpinning: [boolean, boolean, boolean, boolean, boolean] = [false, false, false, false, false];
  private lastResult: SpinCalculationResult | null = null;
  private lastWin = 0;
  private activePaylinePreview: number | null = null;
  private paylineCycleTimer: ReturnType<typeof setInterval> | null = null;
  private reelAnimator: import('./ReelAnimationEngine').ReelAnimationEngine | null = null;
  private cabinetImpulseHandler: ((strength: number) => void) | null = null;
  private pendingNormalResult: SpinCalculationResult | null = null;
  private pendingFreeResult: SpinCalculationResult | null = null;
  private turbo = false;
  private autoSpinRemaining = 0;
  private preferredAutoSpinCount = 10;
  private sound: SoundSettings = { muted: false, musicVolume: 0.35, sfxVolume: 0.75 };
  private stats: SpinStatistics = createDefaultStats();
  private history: SpinHistoryEntry[] = [];
  private errorMessage: string | null = null;
  private recoveredNotice: string | null = null;
  private activeMultiplierBanner: EngineSnapshot['activeMultiplierBanner'] = null;
  private bannerKeyCounter = 0;
  private pendingSpin: {
    spinId: string;
    bet: number;
    result: SpinCalculationResult;
    credited: boolean;
  } | null = null;

  constructor(options: SlotEngineOptions = {}) {
    this.rng = options.rng ?? new CryptoRandomSource();
    this.disablePersistence = Boolean(options.disablePersistence);
    this.audioManager = options.disableAudio ? null : AudioManager.getInstance();

    if (!this.disablePersistence) {
      this.hydrateFromSave();
    }
  }

  private hydrateFromSave(): void {
    const saved = this.saveManager.load();
    this.walletManager.restore(saved.balance, saved.bet, saved.processedTransactionIds);
    this.jackpotManager.restore(saved.jackpots);
    this.turbo = saved.turbo;
    this.preferredAutoSpinCount = saved.autoSpinCount;
    this.sound = saved.sound;
    this.stats = saved.stats;
    this.history = saved.history;
    this.audioManager?.applySettings(this.sound);

    // Recover interrupted normal spin payout strictly once
    if (saved.pendingSpin && !saved.pendingSpin.credited) {
      const ps = saved.pendingSpin;
      if (!ps.result.isFreeSpin && ps.result.finalTotalWin > 0) {
        const credited = this.walletManager.credit(ps.result.finalTotalWin, `win_${ps.spinId}`);
        if (credited) {
          this.recoveredNotice = `Recovered interrupted spin win: +${ps.result.finalTotalWin.toLocaleString()} credits.`;
        }
      }
      this.grid = ps.result.grid;
      this.lastResult = ps.result;
      this.lastWin = ps.result.finalTotalWin;
      this.pendingSpin = null;
    }

    // Recover interrupted Bonus Round cleanly
    if (saved.activeBonus && saved.activeBonus.active && !saved.activeBonus.settled) {
      this.freeSpinManager.restore(saved.activeBonus);
      this.recoveredNotice =
        saved.activeBonus.remainingSpins > 0
          ? `Resumed Bonus Round with ${saved.activeBonus.remainingSpins} Free Spins remaining.`
          : `Recovered completed Bonus Round awaiting credit settlement.`;
      this.state = saved.activeBonus.remainingSpins > 0 ? GameState.BONUS_INTRO : GameState.BONUS_SUMMARY;
    }

    this.persist();
  }

  private persist(): void {
    if (this.disablePersistence) return;
    this.saveManager.save({
      version: 1,
      balance: this.walletManager.getBalance(),
      bet: this.walletManager.getBet(),
      turbo: this.turbo,
      autoSpinCount: this.preferredAutoSpinCount,
      sound: this.sound,
      jackpots: this.jackpotManager.getPools(),
      stats: this.stats,
      history: this.history,
      processedTransactionIds: this.walletManager.getProcessedIds(),
      activeBonus: this.freeSpinManager.isActive() ? this.freeSpinManager.getState() : null,
      pendingSpin: this.pendingSpin,
      lastSavedAt: Date.now(),
    });
  }

  public subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public getSnapshot(): EngineSnapshot {
    return {
      state: this.state,
      balance: this.walletManager.getBalance(),
      bet: this.walletManager.getBet(),
      lastWin: this.lastWin,
      grid: this.grid.map((col) => [...col]) as ReelGrid,
      reelSpinning: [...this.reelSpinning] as [boolean, boolean, boolean, boolean, boolean],
      lastResult: this.lastResult,
      activePaylinePreview: this.activePaylinePreview,
      freeSpins: this.freeSpinManager.getState(),
      jackpots: this.jackpotManager.getPools(),
      turbo: this.turbo,
      autoSpinRemaining: this.autoSpinRemaining,
      sound: { ...this.sound },
      stats: {
        ...this.stats,
        multiplierHits: { ...this.stats.multiplierHits },
      },
      history: [...this.history],
      errorMessage: this.errorMessage,
      recoveredNotice: this.recoveredNotice,
      screen: this.screen,
      activeMultiplierBanner: this.activeMultiplierBanner ? { ...this.activeMultiplierBanner } : null,
    };
  }

  private transitionTo(next: GameState): boolean {
    if (this.state === next) return true;
    const allowed = ALLOWED_TRANSITIONS[this.state];
    if (!allowed.includes(next)) {
      return false;
    }
    this.state = next;
    return true;
  }

  private scheduleTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const id = globalThis.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  private clearAllTimers(): void {
    for (const id of this.timers) {
      globalThis.clearTimeout(id);
    }
    this.timers.clear();
    this.stopPaylineCycle();
  }

  private stopPaylineCycle(): void {
    if (this.paylineCycleTimer !== null) {
      globalThis.clearInterval(this.paylineCycleTimer);
      this.paylineCycleTimer = null;
    }
    this.activePaylinePreview = null;
  }

  private startPaylineCycle(count: number): void {
    this.stopPaylineCycle();
    if (count <= 0) return;
    this.activePaylinePreview = 0;
    if (count === 1 || typeof window === 'undefined') return;
    this.paylineCycleTimer = globalThis.setInterval(() => {
      this.activePaylinePreview =
        this.activePaylinePreview === null ? 0 : (this.activePaylinePreview + 1) % count;
      this.emit();
    }, 1150);
  }

  public attachReelAnimator(
    animator: import('./ReelAnimationEngine').ReelAnimationEngine | null,
    onCabinetImpulse?: (strength: number) => void,
  ): void {
    this.reelAnimator = animator;
    this.cabinetImpulseHandler = onCabinetImpulse ?? null;
    if (animator) {
      animator.snapToGrid(this.grid);
    }
  }

  public enterGame(): void {
    this.audioManager?.unlockAndStartMusic();
    this.audioManager?.playClick();
    this.screen = 'GAME';
    this.emit();
  }

  public dismissNotice(): void {
    this.recoveredNotice = null;
    this.errorMessage = null;
    this.emit();
  }

  public isBusy(): boolean {
    return (
      this.state === GameState.SPINNING ||
      this.state === GameState.REEL_STOPPING ||
      this.state === GameState.CALCULATING ||
      this.state === GameState.BONUS_SPINNING
    );
  }

  public increaseBet(): void {
    if (this.state !== GameState.IDLE || this.freeSpinManager.isActive()) return;
    this.audioManager?.playClick();
    this.walletManager.increaseBet();
    this.errorMessage = null;
    this.persist();
    this.emit();
  }

  public decreaseBet(): void {
    if (this.state !== GameState.IDLE || this.freeSpinManager.isActive()) return;
    this.audioManager?.playClick();
    this.walletManager.decreaseBet();
    this.errorMessage = null;
    this.persist();
    this.emit();
  }

  public setBet(amount: number): void {
    if (this.state !== GameState.IDLE || this.freeSpinManager.isActive()) return;
    this.audioManager?.playClick();
    this.walletManager.setBet(amount);
    this.errorMessage = null;
    this.persist();
    this.emit();
  }

  public setMaxBet(): void {
    if (this.state !== GameState.IDLE || this.freeSpinManager.isActive()) return;
    this.audioManager?.playClick();
    this.walletManager.setMaxBet();
    this.errorMessage = null;
    this.persist();
    this.emit();
  }

  public toggleTurbo(): void {
    this.audioManager?.playClick();
    this.turbo = !this.turbo;
    this.persist();
    this.emit();
  }

  public toggleMute(): void {
    this.sound = { ...this.sound, muted: !this.sound.muted };
    this.audioManager?.applySettings(this.sound);
    if (!this.sound.muted) {
      this.audioManager?.unlockAndStartMusic();
      this.audioManager?.playClick();
    }
    this.persist();
    this.emit();
  }

  public setMusicVolume(volume: number): void {
    this.sound = { ...this.sound, musicVolume: Math.max(0, Math.min(1, volume)) };
    this.audioManager?.applySettings(this.sound);
    this.persist();
    this.emit();
  }

  public setSfxVolume(volume: number): void {
    this.sound = { ...this.sound, sfxVolume: Math.max(0, Math.min(1, volume)) };
    this.audioManager?.applySettings(this.sound);
    this.persist();
    this.emit();
  }

  public setPreferredAutoSpinCount(count: number): void {
    this.preferredAutoSpinCount = count;
    this.persist();
    this.emit();
  }

  public startAutoSpin(count?: number): void {
    this.audioManager?.unlockAndStartMusic();
    if (this.freeSpinManager.isActive()) return;
    if (this.autoSpinRemaining > 0) {
      this.stopAutoSpin();
      return;
    }
    const spins = count ?? this.preferredAutoSpinCount;
    this.autoSpinRemaining = spins;
    this.audioManager?.playClick();
    this.emit();
    if (this.state === GameState.IDLE) {
      this.spin();
    }
  }

  public stopAutoSpin(): void {
    this.autoSpinRemaining = 0;
    this.emit();
  }

  public refillVirtualBalance(): void {
    if (this.freeSpinManager.isActive() || this.isBusy()) return;
    this.audioManager?.playClick();
    this.walletManager.refillVirtualCredits(STARTING_BALANCE);
    this.errorMessage = null;
    this.persist();
    this.emit();
  }

  public resetSession(): void {
    if (this.isBusy()) return;
    this.clearAllTimers();
    this.autoSpinRemaining = 0;
    this.freeSpinManager.reset();
    this.walletManager.resetWallet();
    this.jackpotManager.resetAll();
    this.stats = createDefaultStats();
    this.history = [];
    this.lastResult = null;
    this.lastWin = 0;
    this.pendingSpin = null;
    this.activeMultiplierBanner = null;
    this.errorMessage = null;
    this.recoveredNotice = null;
    this.grid = createShowcaseGrid();
    this.reelSpinning = [false, false, false, false, false];
    this.state = GameState.IDLE;
    if (!this.disablePersistence) {
      this.saveManager.clear();
    }
    this.persist();
    this.emit();
  }

  /**
   * Pure deterministic evaluation of a generated grid — separated cleanly from animations
   * and directly testable in automated unit tests and Monte Carlo simulations.
   */
  public evaluateSpinOutcome(
    grid: ReelGrid,
    bet: number,
    isFreeSpin: boolean,
    explicitMultiplier?: MultiplierValue | null,
    spinId?: string,
  ): SpinCalculationResult {
    const id = spinId ?? generateUniqueId('spin');
    const lineWins = this.paylineEngine.evaluateLines(grid, bet);
    const bonusEval = this.bonusManager.evaluate(grid, bet, isFreeSpin);
    const scatterWin = bonusEval.scatterWin;

    const lineTotal = lineWins.reduce((sum, w) => sum + w.basePayout, 0);
    const baseTotalWin = Math.round(lineTotal + scatterWin.basePayout);

    // Multiplier applies ONLY during Free Spins, independently rolled for each Free Spin
    let multiplierApplied: MultiplierValue | null = null;
    let multipliedWin = baseTotalWin;
    if (isFreeSpin) {
      multiplierApplied =
        explicitMultiplier !== undefined && explicitMultiplier !== null
          ? explicitMultiplier
          : this.multiplierEngine.roll(this.rng).value;
      // If baseTotalWin is 0, apply() strictly returns 0 (never creates a phantom win).
      multipliedWin = this.multiplierEngine.apply(baseTotalWin, multiplierApplied);
    }

    const jackpotWin = this.jackpotManager.evaluateJackpot(
      lineWins,
      multiplierApplied,
      baseTotalWin,
    );
    const finalTotalWin = Math.round(multipliedWin + (jackpotWin ? jackpotWin.amount : 0));
    const winTier = this.animationManager.classifyWinTier(finalTotalWin, bet);

    return {
      spinId: id,
      grid,
      lineWins,
      scatterWin,
      jackpotWin,
      baseTotalWin,
      multiplierApplied,
      finalTotalWin,
      winTier,
      bet,
      isFreeSpin,
      timestamp: Date.now(),
    };
  }

  /** Synchronous normal spin step helper for automated unit tests. */
  public executeInstantSpin(forcedGrid?: ReelGrid): SpinCalculationResult | null {
    if (this.state !== GameState.IDLE || this.freeSpinManager.isActive()) return null;
    const bet = this.walletManager.getBet();
    const spinId = generateUniqueId('spin');
    if (!this.walletManager.debit(bet, `bet_${spinId}`)) {
      this.errorMessage = 'Insufficient virtual credits. Lower your bet or refill virtual credits.';
      return null;
    }

    this.jackpotManager.contribute(bet);
    const grid = forcedGrid ?? this.reelController.generateGrid(this.rng, false);
    const result = this.evaluateSpinOutcome(grid, bet, false, null, spinId);

    if (result.finalTotalWin > 0) {
      this.walletManager.credit(result.finalTotalWin, `win_${spinId}`);
    }
    if (result.jackpotWin) {
      this.jackpotManager.resetTier(result.jackpotWin.tier);
    }

    this.recordSpinStatsAndHistory(result);
    this.grid = grid;
    this.lastResult = result;
    this.lastWin = result.finalTotalWin;

    if (result.scatterWin.triggersBonus) {
      this.freeSpinManager.startSession(bet, FREE_SPINS_AWARDED);
      this.stats.bonusRoundsTriggered++;
      this.state = GameState.BONUS_INTRO;
    }
    this.persist();
    return result;
  }

  /** Synchronous free spin step helper for automated unit tests. */
  public executeInstantFreeSpin(
    forcedGrid?: ReelGrid,
    forcedMultiplier?: MultiplierValue,
  ): SpinCalculationResult | null {
    if (!this.freeSpinManager.hasSpinsRemaining()) return null;
    const fs = this.freeSpinManager.getState();
    const spinId = generateUniqueId('fspin');
    const grid = forcedGrid ?? this.reelController.generateGrid(this.rng, true);
    const result = this.evaluateSpinOutcome(grid, fs.lockedBet, true, forcedMultiplier ?? null, spinId);

    this.freeSpinManager.consumeSpin(result.multiplierApplied!);
    if (result.finalTotalWin > 0) {
      this.freeSpinManager.addWin(result.finalTotalWin);
    }
    if (result.jackpotWin) {
      this.jackpotManager.resetTier(result.jackpotWin.tier);
    }

    this.recordSpinStatsAndHistory(result);
    this.grid = grid;
    this.lastResult = result;
    this.lastWin = result.finalTotalWin;

    if (!this.freeSpinManager.hasSpinsRemaining()) {
      this.state = GameState.BONUS_SUMMARY;
    }
    this.persist();
    return result;
  }

  /**
   * Initiates an animated normal spin.
   */
  public spin(): void {
    this.audioManager?.unlockAndStartMusic();
    this.errorMessage = null;

    if (this.freeSpinManager.isActive()) {
      if (this.state === GameState.BONUS_INTRO) {
        this.startBonusRound();
      }
      return;
    }

    if (this.state !== GameState.IDLE) {
      // If user clicks during non-bonus WIN_PRESENTATION, allow snappy skip to IDLE then keep responsive
      return;
    }

    const bet = this.walletManager.getBet();
    const spinId = generateUniqueId('spin');
    if (!this.walletManager.debit(bet, `bet_${spinId}`)) {
      this.autoSpinRemaining = 0;
      this.errorMessage = 'Not enough virtual credits. Lower your bet or refill credits.';
      this.emit();
      return;
    }

    if (this.autoSpinRemaining > 0) {
      this.autoSpinRemaining = Math.max(0, this.autoSpinRemaining - 1);
    }

    this.stopPaylineCycle();
    this.activeMultiplierBanner = null;
    this.lastWin = 0;
    this.lastResult = null;
    this.jackpotManager.contribute(bet);

    // Generate the complete spin result BEFORE animation begins
    const grid = this.reelController.generateGrid(this.rng, false);
    const result = this.evaluateSpinOutcome(grid, bet, false, null, spinId);

    this.pendingSpin = { spinId, bet, result, credited: false };
    this.persist();

    this.transitionTo(GameState.SPINNING);
    this.reelSpinning = [true, true, true, true, true];
    this.pendingNormalResult = result;
    this.audioManager?.playSpinStart(false);
    this.emit();

    if (this.reelAnimator) {
      let stoppingEntered = false;
      this.reelAnimator.startSpin(result.grid, this.turbo, {
        onCabinetImpulse: (strength) => this.cabinetImpulseHandler?.(strength),
        onSymbolTick: (_reelIdx, speedNorm) => {
          this.audioManager?.playReelTick(speedNorm);
        },
        onAnticipationStart: (reelIdx) => {
          this.audioManager?.playAnticipation(reelIdx);
        },
        onReelLanded: (reelIdx, hasTrigger) => {
          if (!stoppingEntered) {
            stoppingEntered = true;
            this.transitionTo(GameState.REEL_STOPPING);
          }
          const nextGrid = this.grid.map((col) => [...col]) as ReelGrid;
          nextGrid[reelIdx] = [...result.grid[reelIdx]] as [SymbolId, SymbolId, SymbolId];
          this.grid = nextGrid;
          this.reelSpinning[reelIdx] = false;
          this.audioManager?.playReelStop(reelIdx, hasTrigger);
          this.emit();
        },
        onAllReelsStopped: () => {
          const finalRes = this.pendingNormalResult;
          this.pendingNormalResult = null;
          if (finalRes) {
            this.completeNormalSpin(finalRes);
          }
        },
      });
      return;
    }

    // Headless fallback schedule (when no Canvas animator is attached)
    const triggerCount = result.scatterWin.totalTriggerCount;
    const schedule = this.reelController.getStopSchedule(this.turbo, triggerCount >= 3);

    this.scheduleTimer(() => {
      this.transitionTo(GameState.REEL_STOPPING);
      this.emit();
    }, schedule.startDelayMs);

    schedule.stopTimesMs.forEach((timeMs, reelIdx) => {
      this.scheduleTimer(() => {
        const nextGrid = this.grid.map((col) => [...col]) as ReelGrid;
        nextGrid[reelIdx] = [...result.grid[reelIdx]] as [SymbolId, SymbolId, SymbolId];
        this.grid = nextGrid;
        this.reelSpinning[reelIdx] = false;
        const hasTrigger = result.grid[reelIdx].some((s) => this.symbolManager.isBonusTrigger(s));
        this.audioManager?.playReelStop(reelIdx, hasTrigger);
        this.emit();
      }, timeMs);
    });

    this.scheduleTimer(() => {
      this.pendingNormalResult = null;
      this.completeNormalSpin(result);
    }, schedule.totalDurationMs);
  }

  private completeNormalSpin(result: SpinCalculationResult): void {
    this.transitionTo(GameState.CALCULATING);
    this.reelSpinning = [false, false, false, false, false];
    this.grid = result.grid;
    this.lastResult = result;
    this.lastWin = result.finalTotalWin;

    // Credit normal win strictly once
    if (result.finalTotalWin > 0) {
      this.walletManager.credit(result.finalTotalWin, `win_${result.spinId}`);
    }
    if (result.jackpotWin) {
      this.jackpotManager.resetTier(result.jackpotWin.tier);
    }
    if (this.pendingSpin) {
      this.pendingSpin.credited = true;
      this.pendingSpin = null;
    }

    this.recordSpinStatsAndHistory(result);

    if (result.lineWins.length > 0) {
      this.startPaylineCycle(result.lineWins.length);
    }

    if (result.scatterWin.triggersBonus) {
      this.autoSpinRemaining = 0; // Pause auto-spin when Bonus activates
      this.freeSpinManager.startSession(result.bet, FREE_SPINS_AWARDED);
      this.stats.bonusRoundsTriggered++;
      this.transitionTo(GameState.BONUS_TRIGGERED);
      this.audioManager?.playBonusActivated();
      this.persist();
      this.emit();

      // Transition into Bonus Intro cinematic card
      this.scheduleTimer(() => {
        if (this.state === GameState.BONUS_TRIGGERED) {
          this.transitionTo(GameState.BONUS_INTRO);
          this.persist();
          this.emit();
        }
      }, 2200);
      return;
    }

    this.persist();

    if (result.finalTotalWin > 0) {
      this.transitionTo(GameState.WIN_PRESENTATION);
      this.audioManager?.playWin(result.winTier);
      this.emit();

      const waitMs = this.animationManager.getWinPresentationDuration(result.winTier, this.turbo);
      this.scheduleTimer(() => {
        if (this.state === GameState.WIN_PRESENTATION) {
          this.transitionTo(GameState.IDLE);
          this.emit();
          if (this.autoSpinRemaining > 0) {
            this.scheduleTimer(() => {
              if (this.state === GameState.IDLE && this.autoSpinRemaining > 0) {
                this.spin();
              }
            }, 220);
          }
        }
      }, waitMs);
    } else {
      this.transitionTo(GameState.IDLE);
      this.emit();
      if (this.autoSpinRemaining > 0) {
        this.scheduleTimer(() => {
          if (this.state === GameState.IDLE && this.autoSpinRemaining > 0) {
            this.spin();
          }
        }, this.turbo ? 160 : 320);
      }
    }
  }

  /** Called by the "START 15 FREE SPINS" button in BONUS_INTRO */
  public startBonusRound(): void {
    this.audioManager?.unlockAndStartMusic();
    if (this.state !== GameState.BONUS_INTRO && this.state !== GameState.BONUS_TRIGGERED) return;
    if (!this.freeSpinManager.hasSpinsRemaining()) {
      this.transitionTo(GameState.BONUS_SUMMARY);
      this.emit();
      return;
    }
    this.audioManager?.playClick();
    this.runNextFreeSpin();
  }

  private runNextFreeSpin(): void {
    if (!this.freeSpinManager.hasSpinsRemaining()) {
      this.transitionTo(GameState.BONUS_SUMMARY);
      this.audioManager?.playBonusComplete();
      this.persist();
      this.emit();
      return;
    }

    const fs = this.freeSpinManager.getState();
    const spinId = generateUniqueId('fspin');
    this.stopPaylineCycle();
    this.lastWin = 0;
    this.lastResult = null;
    this.activeMultiplierBanner = null;

    // Independent unbiased multiplier & grid drawn BEFORE animation
    const grid = this.reelController.generateGrid(this.rng, true);
    const rolledMultiplier = this.multiplierEngine.roll(this.rng);
    const result = this.evaluateSpinOutcome(
      grid,
      fs.lockedBet,
      true,
      rolledMultiplier.value,
      spinId,
    );

    // Deduct 1 Free Spin (NEVER deducts from normal virtual balance!)
    this.freeSpinManager.consumeSpin(rolledMultiplier.value);
    this.persist();

    this.state = GameState.BONUS_SPINNING;
    this.reelSpinning = [true, true, true, true, true];
    this.pendingFreeResult = result;
    this.audioManager?.playSpinStart(true);
    this.emit();

    if (this.reelAnimator) {
      this.reelAnimator.startSpin(result.grid, this.turbo, {
        onCabinetImpulse: (strength) => this.cabinetImpulseHandler?.(strength),
        onSymbolTick: (_reelIdx, speedNorm) => {
          this.audioManager?.playReelTick(speedNorm);
        },
        onReelLanded: (reelIdx) => {
          const nextGrid = this.grid.map((col) => [...col]) as ReelGrid;
          nextGrid[reelIdx] = [...result.grid[reelIdx]] as [SymbolId, SymbolId, SymbolId];
          this.grid = nextGrid;
          this.reelSpinning[reelIdx] = false;
          this.audioManager?.playReelStop(reelIdx, false);
          this.emit();
        },
        onAllReelsStopped: () => {
          const finalRes = this.pendingFreeResult;
          this.pendingFreeResult = null;
          if (finalRes) {
            this.completeFreeSpin(finalRes);
          }
        },
      });
      return;
    }

    const schedule = this.reelController.getStopSchedule(this.turbo, false);

    schedule.stopTimesMs.forEach((timeMs, reelIdx) => {
      this.scheduleTimer(() => {
        const nextGrid = this.grid.map((col) => [...col]) as ReelGrid;
        nextGrid[reelIdx] = [...result.grid[reelIdx]] as [SymbolId, SymbolId, SymbolId];
        this.grid = nextGrid;
        this.reelSpinning[reelIdx] = false;
        this.audioManager?.playReelStop(reelIdx, false);
        this.emit();
      }, timeMs);
    });

    this.scheduleTimer(() => {
      this.pendingFreeResult = null;
      this.completeFreeSpin(result);
    }, schedule.totalDurationMs);
  }

  private completeFreeSpin(result: SpinCalculationResult): void {
    this.transitionTo(GameState.CALCULATING);
    this.reelSpinning = [false, false, false, false, false];
    this.grid = result.grid;
    this.lastResult = result;
    this.lastWin = result.finalTotalWin;

    // Accumulate strictly into separate Bonus Win counter (credited once at Bonus Summary)
    if (result.finalTotalWin > 0) {
      this.freeSpinManager.addWin(result.finalTotalWin);
    }
    if (result.jackpotWin) {
      this.jackpotManager.resetTier(result.jackpotWin.tier);
    }
    this.recordSpinStatsAndHistory(result);

    if (result.lineWins.length > 0) {
      this.startPaylineCycle(result.lineWins.length);
    }

    const multValue = result.multiplierApplied!;
    const multConfig = this.multiplierEngine.getConfig(multValue);
    const multVisual = this.animationManager.getMultiplierVisual(multValue);

    this.bannerKeyCounter++;
    this.activeMultiplierBanner = {
      value: multValue,
      rarity: multConfig.rarity,
      hadWin: result.baseTotalWin > 0,
      baseWin: result.baseTotalWin,
      finalWin: result.finalTotalWin,
      key: this.bannerKeyCounter,
    };

    this.audioManager?.playMultiplier(multValue);
    if (result.finalTotalWin > 0) {
      this.audioManager?.playWin(result.winTier);
    }

    this.persist();
    this.emit();

    const basePause = result.finalTotalWin > 0 ? multVisual.durationMs : (this.turbo ? 650 : 950);
    const waitMs = Math.max(basePause, result.finalTotalWin > 0 ? 1100 : 650);

    this.scheduleTimer(() => {
      this.activeMultiplierBanner = null;
      if (this.freeSpinManager.hasSpinsRemaining()) {
        this.runNextFreeSpin();
      } else {
        this.transitionTo(GameState.BONUS_SUMMARY);
        this.audioManager?.playBonusComplete();
        this.persist();
        this.emit();
      }
    }, waitMs);
  }

  /**
   * Collects the completed Bonus Round winnings strictly once and returns to normal game.
   */
  public collectBonusAndReturn(): void {
    if (this.state !== GameState.BONUS_SUMMARY) return;
    this.audioManager?.playClick();

    const settlement = this.freeSpinManager.claimSettlement();
    if (settlement.amount > 0 && settlement.sessionId) {
      this.walletManager.credit(settlement.amount, `bonus_settle_${settlement.sessionId}`);
    }

    this.transitionTo(GameState.RETURN_TO_NORMAL);
    this.freeSpinManager.reset();
    this.activeMultiplierBanner = null;
    this.stopPaylineCycle();
    this.persist();
    this.emit();

    this.scheduleTimer(() => {
      if (this.state === GameState.RETURN_TO_NORMAL) {
        this.transitionTo(GameState.IDLE);
        this.emit();
      }
    }, 350);
  }

  private recordSpinStatsAndHistory(result: SpinCalculationResult): void {
    if (result.isFreeSpin) {
      this.stats.totalFreeSpinsPlayed++;
      if (result.multiplierApplied) {
        this.stats.multiplierHits[result.multiplierApplied] =
          (this.stats.multiplierHits[result.multiplierApplied] ?? 0) + 1;
      }
    } else {
      this.stats.totalSpins++;
      this.stats.totalWagered += result.bet;
    }

    if (result.finalTotalWin > 0) {
      this.stats.totalWon += result.finalTotalWin;
      if (result.finalTotalWin > this.stats.biggestWin) {
        this.stats.biggestWin = result.finalTotalWin;
      }
    }
    if (result.jackpotWin) {
      this.stats.jackpotsWon++;
    }

    this.history.unshift({
      spinId: result.spinId,
      timestamp: result.timestamp,
      bet: result.bet,
      baseWin: result.baseTotalWin,
      multiplier: result.multiplierApplied,
      finalWin: result.finalTotalWin,
      isFreeSpin: result.isFreeSpin,
      triggeredBonus: result.scatterWin.triggersBonus,
      jackpotTier: result.jackpotWin?.tier ?? null,
    });
    if (this.history.length > 60) {
      this.history.length = 60;
    }
  }

  public destroy(): void {
    this.clearAllTimers();
    this.listeners.clear();
  }
}
