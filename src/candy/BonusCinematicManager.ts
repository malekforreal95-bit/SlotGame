export type BonusCinematicKind = 'activation' | 'retrigger';

export type BonusCinematicPhase =
  | 'IDLE'
  | 'DISCOVER'
  | 'ORBIT_BURST'
  | 'ANNOUNCEMENT'
  | 'WORLD_TRANSITION'
  | 'RETRIGGER_GATHER'
  | 'RETRIGGER_BURST'
  | 'RETRIGGER_ANNOUNCE'
  | 'DONE';

export interface ScatterOrigin {
  col: number;
  row: number;
  /** Center X in viewport CSS pixels */
  x: number;
  /** Center Y in viewport CSS pixels */
  y: number;
  /** Rendered width/height in viewport CSS pixels */
  size: number;
}

export interface BonusCinematicTimeline {
  kind: BonusCinematicKind;
  totalMs: number;
  /** Normalized phase boundaries in ms */
  phase1EndMs: number; // DISCOVER or RETRIGGER_GATHER
  phase2EndMs: number; // ORBIT_BURST or RETRIGGER_BURST
  phase3EndMs: number; // ANNOUNCEMENT or RETRIGGER_ANNOUNCE
  /** Exact moment background/counter switches to Bonus World */
  worldSwitchMs: number;
  reducedMotion: boolean;
}

export interface BonusCinematicRequest {
  id: string;
  kind: BonusCinematicKind;
  spinsAwarded: number;
  origins: ScatterOrigin[];
  reducedMotion: boolean;
}

export interface PhaseSnapshot {
  phase: BonusCinematicPhase;
  elapsedMs: number;
  totalProgress: number;
  phaseProgress: number;
  shouldSwitchWorld: boolean;
}

export function getSceneTimeline(
  kind: BonusCinematicKind,
  reducedMotion: boolean,
): BonusCinematicTimeline {
  if (kind === 'retrigger') {
    if (reducedMotion) {
      return {
        kind,
        totalMs: 950,
        phase1EndMs: 250,
        phase2EndMs: 450,
        phase3EndMs: 950,
        worldSwitchMs: 450,
        reducedMotion: true,
      };
    }
    return {
      kind,
      totalMs: 2250,
      phase1EndMs: 520,
      phase2EndMs: 1080,
      phase3EndMs: 2250,
      worldSwitchMs: 1050,
      reducedMotion: false,
    };
  }

  // Base Game 4-Lollipop Activation
  if (reducedMotion) {
    return {
      kind,
      totalMs: 1350,
      phase1EndMs: 320,
      phase2EndMs: 620,
      phase3EndMs: 1020,
      worldSwitchMs: 1020,
      reducedMotion: true,
    };
  }

  return {
    kind,
    totalMs: 4650,
    phase1EndMs: 1150,   // Phase 1: Discovery (shake, bounce, glow, dim)
    phase2EndMs: 2480,   // Phase 2: Orbit & Candy Burst explosion
    phase3EndMs: 3780,   // Phase 3: 3D BONUS ACTIVATED + 10 FREE SPINS
    worldSwitchMs: 4160, // Phase 4 midpoint: seamless switch into Free Spins world
    reducedMotion: false,
  };
}

export function getPhaseAtTime(
  timeline: BonusCinematicTimeline,
  elapsedMs: number,
): PhaseSnapshot {
  const clamped = Math.max(0, Math.min(timeline.totalMs, elapsedMs));
  const totalProgress = timeline.totalMs > 0 ? clamped / timeline.totalMs : 1;
  const shouldSwitchWorld = clamped >= timeline.worldSwitchMs;

  if (clamped >= timeline.totalMs) {
    return {
      phase: 'DONE',
      elapsedMs: clamped,
      totalProgress: 1,
      phaseProgress: 1,
      shouldSwitchWorld: true,
    };
  }

  if (timeline.kind === 'retrigger') {
    if (clamped < timeline.phase1EndMs) {
      return {
        phase: 'RETRIGGER_GATHER',
        elapsedMs: clamped,
        totalProgress,
        phaseProgress: clamped / Math.max(1, timeline.phase1EndMs),
        shouldSwitchWorld,
      };
    }
    if (clamped < timeline.phase2EndMs) {
      return {
        phase: 'RETRIGGER_BURST',
        elapsedMs: clamped,
        totalProgress,
        phaseProgress:
          (clamped - timeline.phase1EndMs) /
          Math.max(1, timeline.phase2EndMs - timeline.phase1EndMs),
        shouldSwitchWorld,
      };
    }
    return {
      phase: 'RETRIGGER_ANNOUNCE',
      elapsedMs: clamped,
      totalProgress,
      phaseProgress:
        (clamped - timeline.phase2EndMs) /
        Math.max(1, timeline.phase3EndMs - timeline.phase2EndMs),
      shouldSwitchWorld,
    };
  }

  if (clamped < timeline.phase1EndMs) {
    return {
      phase: 'DISCOVER',
      elapsedMs: clamped,
      totalProgress,
      phaseProgress: clamped / Math.max(1, timeline.phase1EndMs),
      shouldSwitchWorld,
    };
  }
  if (clamped < timeline.phase2EndMs) {
    return {
      phase: 'ORBIT_BURST',
      elapsedMs: clamped,
      totalProgress,
      phaseProgress:
        (clamped - timeline.phase1EndMs) /
        Math.max(1, timeline.phase2EndMs - timeline.phase1EndMs),
      shouldSwitchWorld,
    };
  }
  if (clamped < timeline.phase3EndMs) {
    return {
      phase: 'ANNOUNCEMENT',
      elapsedMs: clamped,
      totalProgress,
      phaseProgress:
        (clamped - timeline.phase2EndMs) /
        Math.max(1, timeline.phase3EndMs - timeline.phase2EndMs),
      shouldSwitchWorld,
    };
  }
  return {
    phase: 'WORLD_TRANSITION',
    elapsedMs: clamped,
    totalProgress,
    phaseProgress:
      (clamped - timeline.phase3EndMs) /
      Math.max(1, timeline.totalMs - timeline.phase3EndMs),
    shouldSwitchWorld,
  };
}

/**
 * Generates clean fallback viewport origins if canvas bounding rects are unavailable
 * (e.g., orientation switch or delayed render frame).
 */
export function normalizeScatterOrigins(
  origins: ScatterOrigin[],
  countFallback: number,
  viewportW: number,
  viewportH: number,
): ScatterOrigin[] {
  if (origins.length > 0) {
    return origins.map((o) => ({ ...o }));
  }
  const n = Math.max(1, countFallback);
  const spreadX = Math.min(viewportW * 0.62, 260);
  const centerY = viewportH * 0.44;
  const baseSize = Math.max(54, Math.min(76, viewportW * 0.16));
  return Array.from({ length: n }, (_, i) => {
    const frac = n === 1 ? 0 : i / (n - 1) - 0.5;
    return {
      col: i,
      row: i % 2 === 0 ? 1 : 3,
      x: viewportW * 0.5 + frac * spreadX,
      y: centerY + (i % 2 === 0 ? -38 : 38),
      size: baseSize,
    };
  });
}

/**
 * Unified singleton-compatible JavaScript Animation Manager guaranteeing:
 * - Strictly ONE bonus cinematic scene at a time (blocks concurrent / duplicate triggers)
 * - Deterministic phase progression and safe timeout fallback
 * - Clean completion & cancellation lifecycle
 */
export class BonusCinematicManager {
  private activeId: string | null = null;
  private activeRequest: BonusCinematicRequest | null = null;
  private activeTimeline: BonusCinematicTimeline | null = null;
  private currentPhase: BonusCinematicPhase = 'IDLE';
  private startedAt = 0;
  private worldSwitched = false;
  private completedIds = new Set<string>();
  private maxCompletedHistory = 64;

  isActive(): boolean {
    return this.activeRequest !== null;
  }

  getActiveId(): string | null {
    return this.activeId;
  }

  getPhase(): BonusCinematicPhase {
    return this.currentPhase;
  }

  getActiveTimeline(): BonusCinematicTimeline | null {
    return this.activeTimeline;
  }

  hasCompleted(id: string): boolean {
    return this.completedIds.has(id);
  }

  canStart(id: string): boolean {
    if (!id) return false;
    if (this.activeRequest !== null) return false;
    if (this.completedIds.has(id)) return false;
    return true;
  }

  start(req: BonusCinematicRequest, nowMs: number): boolean {
    if (!this.canStart(req.id)) {
      return false;
    }
    this.activeId = req.id;
    this.activeRequest = {
      ...req,
      origins: req.origins.map((o) => ({ ...o })),
    };
    this.activeTimeline = getSceneTimeline(req.kind, req.reducedMotion);
    this.startedAt = nowMs;
    this.worldSwitched = false;
    this.currentPhase =
      req.kind === 'retrigger' ? 'RETRIGGER_GATHER' : 'DISCOVER';
    return true;
  }

  update(nowMs: number): PhaseSnapshot | null {
    if (!this.activeTimeline || !this.activeRequest) return null;
    const snap = getPhaseAtTime(this.activeTimeline, nowMs - this.startedAt);
    this.currentPhase = snap.phase;
    return snap;
  }

  markWorldSwitched(): boolean {
    if (this.worldSwitched) return false;
    this.worldSwitched = true;
    return true;
  }

  finish(): BonusCinematicRequest | null {
    const done = this.activeRequest;
    if (done) {
      this.completedIds.add(done.id);
      if (this.completedIds.size > this.maxCompletedHistory) {
        const first = this.completedIds.values().next().value;
        if (first !== undefined) this.completedIds.delete(first);
      }
    }
    this.activeId = null;
    this.activeRequest = null;
    this.activeTimeline = null;
    this.currentPhase = 'IDLE';
    this.worldSwitched = false;
    return done;
  }

  forceReset(): void {
    this.activeId = null;
    this.activeRequest = null;
    this.activeTimeline = null;
    this.currentPhase = 'IDLE';
    this.worldSwitched = false;
  }
}

export const bonusCinematicManager = new BonusCinematicManager();
