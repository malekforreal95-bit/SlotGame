import { SaveData, STARTING_CREDITS } from './types';

const STORAGE_KEY = 'sugar_cascade_save_v1';

export const DEFAULT_SAVE_DATA: SaveData = {
  version: 1,
  credits: STARTING_CREDITS,
  betConfig: {
    betLevel: 1,
    coinValue: 0.1, // Base bet = 2.00 credits (1 * 0.10 * 20)
    doubleChance: false,
  },
  settings: {
    soundEnabled: true,
    musicEnabled: true,
    masterVolume: 0.9,
    sfxVolume: 0.85,
    musicVolume: 0.55,
    batterySaver: false,
    vibration: true,
    spinButtonLock: false,
    reducedMotion: false,
    hideSplash: false,
    quickSpin: false,
    turboSpin: false,
  },
  stats: {
    totalSpins: 0,
    totalWagered: 0,
    totalWon: 0,
    biggestWin: 0,
    bonusTriggers: 0,
    bestMultiplier: 0,
  },
  history: [],
  highlights: [],
  activeBonus: null,
};

function hasStorage(): boolean {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage !== null;
  } catch {
    return false;
  }
}

export function loadSaveData(): SaveData {
  if (!hasStorage()) return structuredClone(DEFAULT_SAVE_DATA);
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      version: 1,
      credits: typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) ? Math.max(0, parsed.credits) : DEFAULT_SAVE_DATA.credits,
      betConfig: {
        ...DEFAULT_SAVE_DATA.betConfig,
        ...(parsed.betConfig ?? {}),
      },
      settings: {
        ...DEFAULT_SAVE_DATA.settings,
        ...(parsed.settings ?? {}),
      },
      stats: {
        ...DEFAULT_SAVE_DATA.stats,
        ...(parsed.stats ?? {}),
      },
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 40) : [],
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 10) : [],
      activeBonus: parsed.activeBonus && parsed.activeBonus.active ? parsed.activeBonus : null,
    };
  } catch {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
}

export function persistSaveData(data: SaveData): void {
  if (!hasStorage()) return;
  try {
    const trimmed: SaveData = {
      ...data,
      history: data.history.slice(0, 40),
      highlights: (data.highlights ?? []).slice(0, 10),
    };
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota/privacy errors safely
  }
}

export function resetSaveData(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE_DATA);
  persistSaveData(fresh);
  return fresh;
}
