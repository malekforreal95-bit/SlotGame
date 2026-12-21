/**
 * Explicit game state machine enforcing valid transitions and preventing invalid overlaps.
 */
export enum EngineState {
  IDLE = 'IDLE',
  SPINNING = 'SPINNING',
  CHECKING_WIN = 'CHECKING_WIN',
  REMOVING_SYMBOLS = 'REMOVING_SYMBOLS',
  TUMBLING = 'TUMBLING',
  COLLECTING_MULTIPLIERS = 'COLLECTING_MULTIPLIERS',
  BONUS_START = 'BONUS_START',
  FREE_SPINS = 'FREE_SPINS',
  BONUS_END = 'BONUS_END',
  WIN_PRESENTATION = 'WIN_PRESENTATION',
}

const VALID_TRANSITIONS: Record<EngineState, ReadonlySet<EngineState>> = {
  [EngineState.IDLE]: new Set([
    EngineState.SPINNING,
    EngineState.BONUS_START,
  ]),
  [EngineState.SPINNING]: new Set([
    EngineState.CHECKING_WIN,
    EngineState.WIN_PRESENTATION,
    EngineState.BONUS_START,
    EngineState.FREE_SPINS,
    EngineState.BONUS_END,
    EngineState.IDLE,
  ]),
  [EngineState.CHECKING_WIN]: new Set([
    EngineState.REMOVING_SYMBOLS,
    EngineState.COLLECTING_MULTIPLIERS,
    EngineState.WIN_PRESENTATION,
    EngineState.BONUS_START,
    EngineState.FREE_SPINS,
    EngineState.BONUS_END,
    EngineState.IDLE,
  ]),
  [EngineState.REMOVING_SYMBOLS]: new Set([
    EngineState.TUMBLING,
    EngineState.IDLE,
  ]),
  [EngineState.TUMBLING]: new Set([
    EngineState.CHECKING_WIN,
    EngineState.COLLECTING_MULTIPLIERS,
    EngineState.WIN_PRESENTATION,
    EngineState.BONUS_START,
    EngineState.FREE_SPINS,
    EngineState.BONUS_END,
    EngineState.IDLE,
  ]),
  [EngineState.COLLECTING_MULTIPLIERS]: new Set([
    EngineState.WIN_PRESENTATION,
    EngineState.FREE_SPINS,
    EngineState.BONUS_END,
    EngineState.IDLE,
  ]),
  [EngineState.WIN_PRESENTATION]: new Set([
    EngineState.BONUS_START,
    EngineState.FREE_SPINS,
    EngineState.BONUS_END,
    EngineState.IDLE,
  ]),
  [EngineState.BONUS_START]: new Set([
    EngineState.FREE_SPINS,
    EngineState.SPINNING,
    EngineState.IDLE,
  ]),
  [EngineState.FREE_SPINS]: new Set([
    EngineState.SPINNING,
    EngineState.BONUS_END,
    EngineState.IDLE,
  ]),
  [EngineState.BONUS_END]: new Set([
    EngineState.IDLE,
  ]),
};

export interface DiagnosticsSnapshot {
  fps: number;
  activeAnimations: number;
  activeParticles: number;
  loadedAssets: number;
  gameState: EngineState;
  lastSpinDurationMs: number;
  jsErrors: string[];
  isPaused: boolean;
  timestamp: number;
}

/**
 * Internal performance & reliability manager (not rendered in player UI).
 * Tracks FPS, particle counts, asset loads, spin processing time, state transitions, and errors.
 */
class PerformanceDiagnosticsManager {
  private state: EngineState = EngineState.IDLE;
  private fps = 60;
  private frameCounter = 0;
  private lastFpsSample = 0;
  private activeAnimations = 0;
  private activeParticles = 0;
  private loadedAssets = 0;
  private lastSpinDurationMs = 0;
  private errors: string[] = [];
  private isPaused = false;

  getState(): EngineState {
    return this.state;
  }

  transitionTo(next: EngineState): boolean {
    if (this.state === next) return true;
    const allowed = VALID_TRANSITIONS[this.state];
    if (!allowed.has(next)) {
      this.recordError(`Blocked invalid state transition: ${this.state} -> ${next}`);
      return false;
    }
    this.state = next;
    return true;
  }

  forceRecoverTo(target: EngineState = EngineState.IDLE): void {
    this.state = target;
    this.activeAnimations = 0;
  }

  recordFrame(now: number): void {
    if (this.lastFpsSample === 0) {
      this.lastFpsSample = now;
      return;
    }
    this.frameCounter++;
    const elapsed = now - this.lastFpsSample;
    if (elapsed >= 500) {
      this.fps = Math.round((this.frameCounter * 1000) / elapsed);
      this.frameCounter = 0;
      this.lastFpsSample = now;
    }
  }

  setActiveAnimations(count: number): void {
    this.activeAnimations = Math.max(0, count);
  }

  setActiveParticles(count: number): void {
    this.activeParticles = Math.max(0, count);
  }

  setLoadedAssets(count: number): void {
    this.loadedAssets = Math.max(0, count);
  }

  recordSpinDuration(ms: number): void {
    this.lastSpinDurationMs = Math.round(ms * 100) / 100;
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  getPaused(): boolean {
    return this.isPaused;
  }

  recordError(err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    this.errors.push(msg);
    if (this.errors.length > 20) {
      this.errors.shift();
    }
  }

  getSnapshot(): DiagnosticsSnapshot {
    return {
      fps: this.fps,
      activeAnimations: this.activeAnimations,
      activeParticles: this.activeParticles,
      loadedAssets: this.loadedAssets,
      gameState: this.state,
      lastSpinDurationMs: this.lastSpinDurationMs,
      jsErrors: [...this.errors],
      isPaused: this.isPaused,
      timestamp: Date.now(),
    };
  }
}

export interface DeviceProfile {
  isLowEnd: boolean;
  saveData: boolean;
  maxDpr: number;
  particleScale: number;
}

let cachedProfile: DeviceProfile | null = null;

/**
 * Lightweight, read-only device capability detector for adaptive mobile polish.
 * Scales only non-essential visual effects (DPR cap, particle count, heavy shadows)
 * without ever altering game rules, RNG, payouts, or core symbol clarity.
 */
export function detectDeviceProfile(): DeviceProfile {
  if (cachedProfile) return cachedProfile;
  if (typeof navigator === 'undefined') {
    return { isLowEnd: false, saveData: false, maxDpr: 2, particleScale: 1 };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined;
  const saveData = Boolean(nav.connection?.saveData);
  const effType = nav.connection?.effectiveType;
  const slowNet = effType === 'slow-2g' || effType === '2g';

  const isLowEnd =
    saveData ||
    slowNet ||
    (mem !== undefined && mem <= 3) ||
    (cores !== undefined && cores <= 4);

  cachedProfile = {
    isLowEnd,
    saveData: saveData || slowNet,
    maxDpr: isLowEnd ? 1.5 : 2,
    particleScale: isLowEnd ? 0.55 : 1,
  };
  return cachedProfile;
}

export const perfManager = new PerformanceDiagnosticsManager();

