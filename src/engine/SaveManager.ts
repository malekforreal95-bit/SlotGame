/**
 * SaveManager — Persists virtual balance, bet, settings, jackpots, stats, history,
 * active Bonus Round, and pending spin state to localStorage with safe recovery.
 */
import { MultiplierValue, SavedGameData, SpinStatistics } from './types';
import { DEFAULT_BET, STARTING_BALANCE } from './PaytableManager';
import { BASE_JACKPOT_SEEDS } from './JackpotManager';

const STORAGE_KEY = 'velora_slots_x1000_save_v1';
const SAVE_VERSION = 1;

export function createDefaultStats(): SpinStatistics {
  return {
    totalSpins: 0,
    totalFreeSpinsPlayed: 0,
    totalWagered: 0,
    totalWon: 0,
    biggestWin: 0,
    bonusRoundsTriggered: 0,
    jackpotsWon: 0,
    multiplierHits: {
      3: 0,
      5: 0,
      10: 0,
      20: 0,
      50: 0,
      100: 0,
      1000: 0,
    } as Record<MultiplierValue, number>,
  };
}

export function createDefaultSave(): SavedGameData {
  return {
    version: SAVE_VERSION,
    balance: STARTING_BALANCE,
    bet: DEFAULT_BET,
    turbo: false,
    autoSpinCount: 10,
    sound: {
      muted: false,
      musicVolume: 0.35,
      sfxVolume: 0.75,
    },
    jackpots: { ...BASE_JACKPOT_SEEDS },
    stats: createDefaultStats(),
    history: [],
    processedTransactionIds: [],
    activeBonus: null,
    pendingSpin: null,
    lastSavedAt: Date.now(),
  };
}

export class SaveManager {
  private canUseStorage(): boolean {
    try {
      return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
    } catch {
      return false;
    }
  }

  public load(): SavedGameData {
    if (!this.canUseStorage()) {
      return createDefaultSave();
    }
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SavedGameData>;
      const fallback = createDefaultSave();
      return {
        version: SAVE_VERSION,
        balance: typeof parsed.balance === 'number' && parsed.balance >= 0 ? Math.round(parsed.balance) : fallback.balance,
        bet: typeof parsed.bet === 'number' && parsed.bet > 0 ? parsed.bet : fallback.bet,
        turbo: Boolean(parsed.turbo),
        autoSpinCount: typeof parsed.autoSpinCount === 'number' ? parsed.autoSpinCount : fallback.autoSpinCount,
        sound: {
          muted: Boolean(parsed.sound?.muted),
          musicVolume: typeof parsed.sound?.musicVolume === 'number' ? Math.max(0, Math.min(1, parsed.sound.musicVolume)) : fallback.sound.musicVolume,
          sfxVolume: typeof parsed.sound?.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sound.sfxVolume)) : fallback.sound.sfxVolume,
        },
        jackpots: {
          MINI: typeof parsed.jackpots?.MINI === 'number' ? parsed.jackpots.MINI : fallback.jackpots.MINI,
          MINOR: typeof parsed.jackpots?.MINOR === 'number' ? parsed.jackpots.MINOR : fallback.jackpots.MINOR,
          MAJOR: typeof parsed.jackpots?.MAJOR === 'number' ? parsed.jackpots.MAJOR : fallback.jackpots.MAJOR,
          GRAND: typeof parsed.jackpots?.GRAND === 'number' ? parsed.jackpots.GRAND : fallback.jackpots.GRAND,
        },
        stats: {
          ...fallback.stats,
          ...(parsed.stats ?? {}),
          multiplierHits: {
            ...fallback.stats.multiplierHits,
            ...(parsed.stats?.multiplierHits ?? {}),
          },
        },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 60) : [],
        processedTransactionIds: Array.isArray(parsed.processedTransactionIds)
          ? parsed.processedTransactionIds.slice(-250)
          : [],
        activeBonus: parsed.activeBonus && parsed.activeBonus.active ? parsed.activeBonus : null,
        pendingSpin: parsed.pendingSpin ?? null,
        lastSavedAt: typeof parsed.lastSavedAt === 'number' ? parsed.lastSavedAt : Date.now(),
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(data: SavedGameData): void {
    if (!this.canUseStorage()) return;
    try {
      const payload: SavedGameData = {
        ...data,
        version: SAVE_VERSION,
        history: data.history.slice(0, 60),
        processedTransactionIds: data.processedTransactionIds.slice(-250),
        lastSavedAt: Date.now(),
      };
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota or restricted storage errors gracefully
    }
  }

  public clear(): void {
    if (!this.canUseStorage()) return;
    try {
      globalThis.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}
