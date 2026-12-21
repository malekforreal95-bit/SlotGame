/**
 * ReelAnimationEngine — Commercial-grade 60fps HTML5 Canvas 2D slot reel physics & renderer.
 *
 * Strictly visual/kinematic: NEVER alters RNG results, payouts, multipliers, or game state math.
 * Features:
 *  - 5 independent cylindrical reel drums with real continuous strip scrolling
 *  - Pre-spin mechanical pullback -> cubic ease-in acceleration -> full-speed cruise ->
 *    real target-symbol splicing -> cubic ease-out deceleration -> underdamped spring settle
 *  - Speed-proportional directional vertical motion blur (multi-tap offscreen smear)
 *  - Subtle 3D cylindrical curvature foreshortening, top/bottom velvet shadows, metallic dividers
 *  - Bonus/Scatter anticipation mode (golden-magenta spotlight + extended high-tension spin)
 *  - Frame-accurate audio & landing event callbacks
 *  - Adaptive visual quality for weaker Android devices & prefers-reduced-motion compliance
 */
import { ReelGrid, SymbolId } from './types';
import { ALL_SYMBOLS, SYMBOL_DEFINITIONS } from './SymbolManager';
import { PAYLINES, PAYLINE_COLORS } from './PaylineEngine';

export type ReelPhase =
  | 'IDLE'
  | 'PULLBACK'
  | 'ACCELERATING'
  | 'CRUISING'
  | 'ANTICIPATION'
  | 'DECELERATING'
  | 'SETTLING';

export interface SpinVisualCallbacks {
  onReelStart?: (reelIndex: number) => void;
  onSymbolTick?: (reelIndex: number, speedNorm: number) => void;
  onAnticipationStart?: (reelIndex: number) => void;
  onReelLanded?: (reelIndex: number, hasTrigger: boolean, triggerTotalSoFar: number) => void;
  onCabinetImpulse?: (strength: number) => void;
  onAllReelsStopped?: () => void;
}

export interface QualityProfile {
  maxDpr: number;
  blurTaps: number;
  enableCylinderWarp: boolean;
  reducedMotion: boolean;
}

export function detectQualityProfile(): QualityProfile {
  if (typeof window === 'undefined') {
    return { maxDpr: 1, blurTaps: 2, enableCylinderWarp: true, reducedMotion: false };
  }
  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  if (reducedMotion) {
    return { maxDpr: 1.5, blurTaps: 0, enableCylinderWarp: false, reducedMotion: true };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 3;
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  if (lowMem || lowCores) {
    return { maxDpr: 1.5, blurTaps: 3, enableCylinderWarp: true, reducedMotion: false };
  }
  return { maxDpr: 2, blurTaps: 6, enableCylinderWarp: true, reducedMotion: false };
}

/** Smooth continuous symbol sequence used while scrolling before splicing final target symbols */
const BASE_FILLER_STRIP: SymbolId[] = [
  SymbolId.CHERRY,
  SymbolId.CROWN,
  SymbolId.BELL,
  SymbolId.PLUM,
  SymbolId.SEVEN,
  SymbolId.GRAPES,
  SymbolId.DIAMOND,
  SymbolId.BAR,
  SymbolId.WATERMELON,
  SymbolId.WILD,
  SymbolId.CHERRY,
  SymbolId.BELL,
  SymbolId.BONUS,
  SymbolId.PLUM,
  SymbolId.DIAMOND,
  SymbolId.GRAPES,
  SymbolId.CROWN,
  SymbolId.SCATTER,
  SymbolId.WATERMELON,
  SymbolId.SEVEN,
  SymbolId.BAR,
];

interface ReelDrumState {
  index: number;
  phase: ReelPhase;
  /** Monotonic position in symbol units; visible top row is at strip[floor(pos)], mid +1, bot +2 */
  position: number;
  /** Virtual strip array indexed by positive integer slot */
  strip: SymbolId[];
  /** Current velocity in symbols/sec (positive = symbols scrolling downward) */
  velocity: number;
  cruiseVelocity: number;
  elapsed: number;
  phaseElapsed: number;
  pullbackDuration: number;
  accelDuration: number;
  cruiseDuration: number;
  decelDuration: number;
  startDecelPos: number;
  targetPos: number;
  targetSymbols: [SymbolId, SymbolId, SymbolId];
  /** Spring state for settling after reaching targetPos */
  springOffset: number;
  springVelocity: number;
  /** Last integer symbol crossed (for synchronized mechanical click audio) */
  lastCrossedSlot: number;
  /** Flash intensity 0..1 on landing */
  landFlash: number;
  /** Anticipation spotlight intensity 0..1 */
  anticipationGlow: number;
  /** Whether this reel gets extended anticipation tease */
  isAnticipationReel: boolean;
  /** Stagger start offset in seconds */
  startDelay: number;
  /** True once landed callback has been fired for the current spin */
  reportedLanded: boolean;
  /** Random strip cursor seed so reels never show identical loops */
  fillerCursor: number;
}

export interface HighlightOverlayState {
  winCells: Set<string>;
  triggerCells: Set<string>;
  hasHighlight: boolean;
  activePaylineIndex: number | null;
  isBonusTriggered: boolean;
  isBonusMode: boolean;
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeOutQuint(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv * inv * inv;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function isTriggerSymbol(id: SymbolId): boolean {
  return id === SymbolId.SCATTER || id === SymbolId.BONUS;
}

export class ReelAnimationEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private quality: QualityProfile;
  private sprites: Map<SymbolId, HTMLCanvasElement> = new Map();
  private blurredSprites: Map<SymbolId, HTMLCanvasElement> = new Map();
  private destroyed = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private timeSec = 0;
  private spinActive = false;
  private currentCallbacks: SpinVisualCallbacks | null = null;
  private triggerCountSoFar = 0;
  private reels: ReelDrumState[] = [];
  private highlight: HighlightOverlayState = {
    winCells: new Set(),
    triggerCells: new Set(),
    hasHighlight: false,
    activePaylineIndex: null,
    isBonusTriggered: false,
    isBonusMode: false,
  };
  private paylineRevealProgress = 1;
  private lastPaylineKey: number | null = null;
  private glassSweepTimer = 0;
  private spriteLoadPromise: Promise<void> | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, initialGrid: ReelGrid) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      throw new Error('Could not acquire 2D canvas context for ReelAnimationEngine');
    }
    this.ctx = context;
    this.quality = detectQualityProfile();
    this.initReels(initialGrid);
    this.handleResize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      if (canvas.parentElement) {
        this.resizeObserver.observe(canvas.parentElement);
      }
    }

    this.spriteLoadPromise = this.preloadSprites();
    this.startLoop();
  }

  private initReels(grid: ReelGrid): void {
    this.reels = [0, 1, 2, 3, 4].map((index) => {
      const strip: SymbolId[] = [];
      // Build initial visible buffer around position 10
      for (let i = 0; i < 40; i++) {
        strip.push(BASE_FILLER_STRIP[(i + index * 5) % BASE_FILLER_STRIP.length]);
      }
      const pos = 10;
      strip[pos] = grid[index][0];
      strip[pos + 1] = grid[index][1];
      strip[pos + 2] = grid[index][2];
      return {
        index,
        phase: 'IDLE',
        position: pos,
        strip,
        velocity: 0,
        cruiseVelocity: 24,
        elapsed: 0,
        phaseElapsed: 0,
        pullbackDuration: 0.085,
        accelDuration: 0.24,
        cruiseDuration: 0.35 + index * 0.22,
        decelDuration: 0.48,
        startDecelPos: pos,
        targetPos: pos,
        targetSymbols: [...grid[index]] as [SymbolId, SymbolId, SymbolId],
        springOffset: 0,
        springVelocity: 0,
        lastCrossedSlot: pos,
        landFlash: 0,
        anticipationGlow: 0,
        isAnticipationReel: false,
        startDelay: index * 0.045,
        reportedLanded: true,
        fillerCursor: index * 7,
      };
    });
  }

  /**
   * Pre-renders all 12 symbols into offscreen crisp canvas sprites (with radial velvet masking
   * already baked in so every frame blits at blazing 60fps with ZERO GC or runtime masking cost).
   */
  private preloadSprites(): Promise<void> {
    const SIZE = 256;
    const loadOne = (id: SymbolId): Promise<void> =>
      new Promise((resolve) => {
        const def = SYMBOL_DEFINITIONS[id];
        const img = new Image();
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.onload = () => {
          if (this.destroyed) {
            resolve();
            return;
          }
          const off = document.createElement('canvas');
          off.width = SIZE;
          off.height = SIZE;
          const octx = off.getContext('2d');
          if (octx) {
            if (def.isRaster) {
              // Fit image cleanly and softly feather edges into transparent/velvet blend
              const scale = 1.06;
              const drawSize = SIZE * scale;
              const offset = (SIZE - drawSize) / 2;
              octx.drawImage(img, offset, offset, drawSize, drawSize);
              octx.globalCompositeOperation = 'destination-in';
              const mask = octx.createRadialGradient(
                SIZE / 2,
                SIZE / 2,
                SIZE * 0.31,
                SIZE / 2,
                SIZE / 2,
                SIZE * 0.49,
              );
              mask.addColorStop(0, 'rgba(0,0,0,1)');
              mask.addColorStop(0.75, 'rgba(0,0,0,0.92)');
              mask.addColorStop(1, 'rgba(0,0,0,0)');
              octx.fillStyle = mask;
              octx.fillRect(0, 0, SIZE, SIZE);
              octx.globalCompositeOperation = 'source-over';
            } else {
              const pad = SIZE * 0.04;
              octx.drawImage(img, pad, pad, SIZE - pad * 2, SIZE - pad * 2);
            }
            this.sprites.set(id, off);

            // Pre-bake taller Gaussian-weighted directional vertical motion blur sprite (no hard edge clipping!)
            const BLUR_H = 384;
            const bOff = document.createElement('canvas');
            bOff.width = SIZE;
            bOff.height = BLUR_H;
            const bctx = bOff.getContext('2d');
            if (bctx) {
              const offsets = [-46, -34, -22, -11, 0, 11, 22, 34, 46];
              const weights = [0.05, 0.08, 0.12, 0.16, 0.22, 0.16, 0.12, 0.08, 0.05];
              const baseY = (BLUR_H - SIZE) / 2;
              for (let k = 0; k < offsets.length; k++) {
                bctx.globalAlpha = weights[k];
                bctx.drawImage(off, 0, baseY + offsets[k], SIZE, SIZE);
              }
              bctx.globalAlpha = 1;
              this.blurredSprites.set(id, bOff);
            }
          }
          resolve();
        };
        img.onerror = () => {
          // Styled fallback sprite so a broken asset never leaves a blank cell
          const off = document.createElement('canvas');
          off.width = SIZE;
          off.height = SIZE;
          const octx = off.getContext('2d');
          if (octx) {
            octx.fillStyle = '#24083d';
            this.roundRectPath(octx, 24, 24, SIZE - 48, SIZE - 48, 28);
            octx.fill();
            octx.strokeStyle = def.accentColor;
            octx.lineWidth = 6;
            octx.stroke();
            octx.fillStyle = def.accentColor;
            octx.font = 'bold 48px Cinzel, serif';
            octx.textAlign = 'center';
            octx.textBaseline = 'middle';
            octx.fillText(def.shortLabel, SIZE / 2, SIZE / 2);
            this.sprites.set(id, off);
            this.blurredSprites.set(id, off);
          }
          resolve();
        };
        img.src = def.assetPath;
      });

    return Promise.all(ALL_SYMBOLS.map(loadOne)).then(() => undefined);
  }

  public handleResize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(180, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr);

    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
  }

  public setHighlightState(next: HighlightOverlayState): void {
    if (next.activePaylineIndex !== this.lastPaylineKey) {
      this.lastPaylineKey = next.activePaylineIndex;
      this.paylineRevealProgress = 0;
    }
    this.highlight = next;
  }

  /** Immediately aligns idle reels to a given grid (e.g. session recovery or reset). */
  public snapToGrid(grid: ReelGrid): void {
    if (this.spinActive) return;
    for (let i = 0; i < 5; i++) {
      const reel = this.reels[i];
      const basePos = Math.round(reel.position);
      reel.position = basePos;
      reel.velocity = 0;
      reel.springOffset = 0;
      reel.springVelocity = 0;
      reel.phase = 'IDLE';
      reel.strip[basePos] = grid[i][0];
      reel.strip[basePos + 1] = grid[i][1];
      reel.strip[basePos + 2] = grid[i][2];
      reel.targetSymbols = [...grid[i]] as [SymbolId, SymbolId, SymbolId];
    }
  }

  public isSpinning(): boolean {
    return this.spinActive;
  }

  /**
   * Launches a physically animated 5-reel spin displaying the ALREADY generated targetGrid.
   * Symbols scroll continuously downward (position decreases!) so rows move top-to-bottom.
   */
  public startSpin(
    targetGrid: ReelGrid,
    turbo: boolean,
    callbacks: SpinVisualCallbacks,
  ): void {
    if (this.destroyed) return;
    this.currentCallbacks = callbacks;
    this.spinActive = true;
    this.triggerCountSoFar = 0;

    // Count cumulative triggers on earlier reels to schedule realistic anticipation tease
    let runningTriggers = 0;
    const anticipationFlags: boolean[] = [false, false, false, false, false];
    for (let i = 0; i < 5; i++) {
      if (!turbo && i >= 2 && runningTriggers >= 2) {
        anticipationFlags[i] = true;
      }
      for (const s of targetGrid[i]) {
        if (isTriggerSymbol(s)) runningTriggers++;
      }
    }

    // Wait-safe: even if images are still finishing decode, reel physics begins immediately
    void this.spriteLoadPromise;

    let cumulativeAnticipationExtra = 0;
    for (let i = 0; i < 5; i++) {
      const reel = this.reels[i];
      const currentInt = Math.floor(reel.position);
      // Capture currently visible symbols at integer slots so there is zero frame jump on launch
      const vis0 = reel.strip[currentInt] ?? SymbolId.SEVEN;
      const vis1 = reel.strip[currentInt + 1] ?? SymbolId.CROWN;
      const vis2 = reel.strip[currentInt + 2] ?? SymbolId.DIAMOND;

      // Reset strip buffer cleanly around index 64 so downward travel (decreasing position) stays positive
      const startPos = 64;
      const newStrip: SymbolId[] = new Array(startPos + 12);
      for (let k = 0; k < newStrip.length; k++) {
        newStrip[k] = BASE_FILLER_STRIP[(k + reel.fillerCursor) % BASE_FILLER_STRIP.length];
      }
      reel.fillerCursor = (reel.fillerCursor + 11) % BASE_FILLER_STRIP.length;
      // Preserve exact currently visible symbols seamlessly at startPos!
      newStrip[startPos] = vis0;
      newStrip[startPos + 1] = vis1;
      newStrip[startPos + 2] = vis2;

      reel.strip = newStrip;
      reel.position = startPos;
      reel.lastCrossedSlot = startPos;
      reel.velocity = 0;
      reel.springOffset = 0;
      reel.springVelocity = 0;
      reel.landFlash = 0;
      reel.anticipationGlow = 0;
      reel.reportedLanded = false;
      reel.elapsed = 0;
      reel.phaseElapsed = 0;
      reel.targetSymbols = [...targetGrid[i]] as [SymbolId, SymbolId, SymbolId];
      reel.isAnticipationReel = anticipationFlags[i];

      if (this.quality.reducedMotion) {
        reel.startDelay = i * 0.03;
        reel.pullbackDuration = 0;
        reel.accelDuration = 0.06;
        reel.cruiseVelocity = 18;
        reel.cruiseDuration = 0.14 + i * 0.09;
        reel.decelDuration = 0.16;
      } else if (turbo) {
        reel.startDelay = i * 0.022;
        reel.pullbackDuration = 0.04;
        reel.accelDuration = 0.1;
        reel.cruiseVelocity = 34;
        reel.cruiseDuration = 0.14 + i * 0.075;
        reel.decelDuration = 0.22;
      } else {
        if (anticipationFlags[i]) {
          cumulativeAnticipationExtra += 0.62;
        }
        reel.startDelay = i * 0.055;
        reel.pullbackDuration = 0.085;
        reel.accelDuration = 0.24;
        reel.cruiseVelocity = anticipationFlags[i] ? 29 : 25;
        reel.cruiseDuration = 0.42 + i * 0.26 + cumulativeAnticipationExtra;
        reel.decelDuration = anticipationFlags[i] ? 0.72 : 0.52;
      }

      reel.phase = 'PULLBACK';
    }

    callbacks.onCabinetImpulse?.(0.55);
  }

  private beginDeceleration(reel: ReelDrumState): void {
    reel.phase = 'DECELERATING';
    reel.phaseElapsed = 0;
    reel.startDecelPos = reel.position;
    // Choose an integer target position ahead in the downward scroll direction (-direction)
    // Travel distance is proportional to speed so deceleration feels silky & weighted
    const decelTravel = Math.max(5, Math.round(reel.velocity * reel.decelDuration * 0.42));
    const target = Math.floor(reel.position) - decelTravel;
    reel.targetPos = target;

    // Ensure array indices >= 0 exist for the final target and surrounding buffer
    if (target < 4) {
      const shift = 8 - target;
      const prefix: SymbolId[] = new Array(shift);
      for (let k = 0; k < shift; k++) {
        prefix[k] = BASE_FILLER_STRIP[(k + reel.fillerCursor) % BASE_FILLER_STRIP.length];
      }
      reel.strip = [...prefix, ...reel.strip];
      reel.position += shift;
      reel.startDecelPos += shift;
      reel.targetPos += shift;
      reel.lastCrossedSlot += shift;
    }

    // Splice the REAL pre-generated target symbols seamlessly into the exact stopping slots!
    reel.strip[reel.targetPos] = reel.targetSymbols[0];
    reel.strip[reel.targetPos + 1] = reel.targetSymbols[1];
    reel.strip[reel.targetPos + 2] = reel.targetSymbols[2];
    // Guarantee realistic neighbor symbol peeking just above/below during overshoot bounce
    if (reel.targetPos - 1 >= 0 && !reel.strip[reel.targetPos - 1]) {
      reel.strip[reel.targetPos - 1] = SymbolId.PLUM;
    }
  }

  private getSymbolAt(reel: ReelDrumState, slotIndex: number): SymbolId {
    if (slotIndex >= 0 && slotIndex < reel.strip.length) {
      return reel.strip[slotIndex];
    }
    const len = BASE_FILLER_STRIP.length;
    const wrapped = (((slotIndex + reel.fillerCursor) % len) + len) % len;
    return BASE_FILLER_STRIP[wrapped];
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      // Clamp frame delta time to prevent physics tunneling when tab switches
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    this.timeSec += dt;
    this.glassSweepTimer = (this.glassSweepTimer + dt * 0.22) % 1;
    if (this.paylineRevealProgress < 1) {
      this.paylineRevealProgress = Math.min(1, this.paylineRevealProgress + dt * 2.8);
    }

    let anyActive = false;

    for (const reel of this.reels) {
      if (reel.landFlash > 0) {
        reel.landFlash = Math.max(0, reel.landFlash - dt * 2.6);
      }

      if (reel.phase === 'IDLE') {
        reel.anticipationGlow = Math.max(0, reel.anticipationGlow - dt * 2.5);
        continue;
      }

      anyActive = true;
      reel.elapsed += dt;
      if (reel.elapsed < reel.startDelay) {
        continue;
      }
      if (reel.elapsed - dt < reel.startDelay) {
        this.currentCallbacks?.onReelStart?.(reel.index);
      }

      reel.phaseElapsed += dt;

      if (reel.phase === 'PULLBACK') {
        if (reel.pullbackDuration <= 0.001) {
          reel.phase = 'ACCELERATING';
          reel.phaseElapsed = 0;
        } else {
          const p = Math.min(1, reel.phaseElapsed / reel.pullbackDuration);
          // Subtle physical upward catch (negative scroll = symbols nudge slightly UP)
          const pullAmount = Math.sin(p * Math.PI) * 0.14;
          reel.position = Math.round(reel.position) + pullAmount;
          reel.velocity = 0;
          if (p >= 1) {
            reel.position = Math.round(reel.position);
            reel.phase = 'ACCELERATING';
            reel.phaseElapsed = 0;
          }
        }
      } else if (reel.phase === 'ACCELERATING') {
        const p = Math.min(1, reel.phaseElapsed / reel.accelDuration);
        reel.velocity = reel.cruiseVelocity * easeInCubic(p);
        reel.position -= reel.velocity * dt;
        if (p >= 1) {
          reel.phase = reel.isAnticipationReel ? 'ANTICIPATION' : 'CRUISING';
          reel.phaseElapsed = 0;
          if (reel.isAnticipationReel) {
            this.currentCallbacks?.onAnticipationStart?.(reel.index);
          }
        }
      } else if (reel.phase === 'CRUISING' || reel.phase === 'ANTICIPATION') {
        if (reel.phase === 'ANTICIPATION') {
          reel.anticipationGlow = Math.min(1, reel.anticipationGlow + dt * 4.5);
          // Slightly surge speed for dramatic tension
          const targetV = reel.cruiseVelocity * 1.16;
          reel.velocity += (targetV - reel.velocity) * Math.min(1, dt * 6);
        } else {
          reel.velocity = reel.cruiseVelocity;
        }
        reel.position -= reel.velocity * dt;

        // Loop virtual cursor seamlessly while far from stop
        if (reel.position < 20) {
          const shift = 48;
          const prefix: SymbolId[] = new Array(shift);
          for (let k = 0; k < shift; k++) {
            prefix[k] = BASE_FILLER_STRIP[(k + reel.fillerCursor) % BASE_FILLER_STRIP.length];
          }
          reel.fillerCursor = (reel.fillerCursor + shift) % BASE_FILLER_STRIP.length;
          reel.strip = [...prefix, ...reel.strip];
          reel.position += shift;
          reel.lastCrossedSlot += shift;
        }

        if (reel.phaseElapsed >= reel.cruiseDuration) {
          this.beginDeceleration(reel);
        }
      } else if (reel.phase === 'DECELERATING') {
        reel.anticipationGlow = Math.max(0, reel.anticipationGlow - dt * 2.2);
        const p = Math.min(1, reel.phaseElapsed / reel.decelDuration);
        // Smooth high-order deceleration curve with slight controlled overshoot past target
        const eased = easeOutQuint(p);
        const prevPos = reel.position;
        reel.position = reel.startDecelPos + (reel.targetPos - reel.startDecelPos) * eased;
        reel.velocity = Math.max(0, (prevPos - reel.position) / dt);

        if (p >= 1) {
          reel.position = reel.targetPos;
          // C1-continuous downward momentum transferred straight into damped spring (zero snap!)
          reel.springOffset = 0;
          reel.springVelocity = this.quality.reducedMotion ? 0 : -3.4;
          reel.velocity = 0;
          reel.landFlash = 1;
          reel.phase = this.quality.reducedMotion ? 'IDLE' : 'SETTLING';
          reel.phaseElapsed = 0;

          if (!reel.reportedLanded) {
            reel.reportedLanded = true;
            const hasTrigger = reel.targetSymbols.some(isTriggerSymbol);
            const trigInReel = reel.targetSymbols.filter(isTriggerSymbol).length;
            this.triggerCountSoFar += trigInReel;
            this.currentCallbacks?.onCabinetImpulse?.(hasTrigger ? 0.65 : 0.25);
            this.currentCallbacks?.onReelLanded?.(reel.index, hasTrigger, this.triggerCountSoFar);
          }
        }
      } else if (reel.phase === 'SETTLING') {
        // Underdamped harmonic spring: F = -k*x - c*v
        const stiffness = 360;
        const damping = 22;
        const accel = -stiffness * reel.springOffset - damping * reel.springVelocity;
        reel.springVelocity += accel * dt;
        reel.springOffset += reel.springVelocity * dt;
        reel.anticipationGlow = Math.max(0, reel.anticipationGlow - dt * 3.5);

        if (
          reel.phaseElapsed > 0.36 ||
          (Math.abs(reel.springOffset) < 0.002 && Math.abs(reel.springVelocity) < 0.01)
        ) {
          reel.springOffset = 0;
          reel.springVelocity = 0;
          reel.position = reel.targetPos;
          reel.phase = 'IDLE';
        }
      }

      // Emit synchronized symbol-pass mechanical tick audio when crossing integer slots
      if (reel.velocity > 2) {
        const crossed = Math.floor(reel.position);
        if (crossed < reel.lastCrossedSlot) {
          reel.lastCrossedSlot = crossed;
          this.currentCallbacks?.onSymbolTick?.(
            reel.index,
            Math.min(1, reel.velocity / Math.max(1, reel.cruiseVelocity)),
          );
        }
      }
    }

    if (this.spinActive && !anyActive) {
      this.spinActive = false;
      const cb = this.currentCallbacks;
      this.currentCallbacks = null;
      cb?.onAllReelsStopped?.();
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    if (W <= 0 || H <= 0) return;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const gap = Math.max(4, Math.min(10, W * 0.01));
    const reelW = (W - gap * 4) / 5;
    const cellH = H / 3;
    const isBonus = this.highlight.isBonusMode;

    for (let r = 0; r < 5; r++) {
      const reel = this.reels[r];
      const rx = r * (reelW + gap);

      // Clip precisely to each individual reel window
      ctx.save();
      this.roundRectPath(ctx, rx, 0, reelW, H, Math.min(10, reelW * 0.08));
      ctx.clip();

      // Deep velvet cylindrical backing gradient
      const bgGrad = ctx.createLinearGradient(rx, 0, rx, H);
      if (isBonus) {
        bgGrad.addColorStop(0, '#14031c');
        bgGrad.addColorStop(0.18, '#280736');
        bgGrad.addColorStop(0.5, '#190424');
        bgGrad.addColorStop(0.82, '#280736');
        bgGrad.addColorStop(1, '#12021a');
      } else {
        bgGrad.addColorStop(0, '#090212');
        bgGrad.addColorStop(0.18, '#1b0531');
        bgGrad.addColorStop(0.5, '#110322');
        bgGrad.addColorStop(0.82, '#1b0531');
        bgGrad.addColorStop(1, '#090212');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(rx, 0, reelW, H);

      // Subtle side bevel shadow inside reel cylinder
      const sideGrad = ctx.createLinearGradient(rx, 0, rx + reelW, 0);
      sideGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
      sideGrad.addColorStop(0.12, 'rgba(255,255,255,0.03)');
      sideGrad.addColorStop(0.88, 'rgba(255,255,255,0.02)');
      sideGrad.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.fillStyle = sideGrad;
      ctx.fillRect(rx, 0, reelW, H);

      // Draw subtle horizontal row dividers when reel is settled
      if (reel.velocity < 3) {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.14)';
        ctx.lineWidth = 1;
        for (let row = 1; row < 3; row++) {
          const ly = row * cellH - reel.springOffset * cellH;
          ctx.beginPath();
          ctx.moveTo(rx + 6, ly);
          ctx.lineTo(rx + reelW - 6, ly);
          ctx.stroke();
        }
      }

      // Compute visible symbols including 1 padding row above and below for seamless scrolling
      const renderPos = reel.position + reel.springOffset;
      const baseSlot = Math.floor(renderPos);
      const frac = renderPos - baseSlot;
      const speedNorm = Math.min(1, reel.velocity / Math.max(1, reel.cruiseVelocity));

      for (let offset = -1; offset <= 3; offset++) {
        const slotIndex = baseSlot + offset;
        const symId = this.getSymbolAt(reel, slotIndex);
        // Center Y in canvas coordinates
        let drawCenterY = (offset - frac + 0.5) * cellH;
        const normFromCenter = (drawCenterY - H / 2) / (H / 2); // -1..+1 inside window

        // 3D cylindrical foreshortening near top/bottom drum edges
        let scaleY = 1;
        let scaleX = 1;
        let depthAlpha = 1;
        if (this.quality.enableCylinderWarp && Math.abs(normFromCenter) > 0.35) {
          const clamped = Math.max(-1.18, Math.min(1.18, normFromCenter));
          const angle = clamped * 0.72; // radians
          scaleY = Math.max(0.68, Math.cos(angle));
          scaleX = 0.94 + 0.06 * Math.cos(angle);
          depthAlpha = Math.max(0.45, 0.52 + 0.48 * Math.cos(angle));
          // Slight curved pull toward center simulates drum surface
          drawCenterY = H / 2 + Math.sin(angle) * (H / 2) / Math.sin(0.72);
        }

        const key = `${r}-${offset}`;
        const isIdle = reel.phase === 'IDLE' && !this.spinActive;
        const isTrig = isIdle && this.highlight.triggerCells.has(key);
        const isWin = isIdle && this.highlight.winCells.has(key);
        const isDimmed = isIdle && this.highlight.hasHighlight && !isWin && !isTrig;

        // Animated highlight scale pulse for winning & trigger symbols
        let winScale = 1;
        if (isTrig) {
          winScale = 1.07 + 0.065 * Math.sin(this.timeSec * 8.5 + r * 0.6);
        } else if (isWin) {
          winScale = 1.04 + 0.05 * Math.sin(this.timeSec * 6.2);
        }

        // Glow plate behind winning / bonus-trigger symbols
        if (isWin || isTrig) {
          ctx.save();
          const pad = Math.max(4, reelW * 0.05);
          const plateW = reelW - pad * 2;
          const plateH = cellH * scaleY - pad * 1.4;
          this.roundRectPath(
            ctx,
            rx + pad,
            drawCenterY - plateH / 2,
            plateW,
            plateH,
            10,
          );
          const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * (isTrig ? 10 : 7));
          ctx.fillStyle = isTrig
            ? `rgba(251, 191, 36, ${0.18 + pulse * 0.16})`
            : `rgba(192, 132, 252, ${0.14 + pulse * 0.14})`;
          ctx.fill();
          ctx.lineWidth = isTrig ? 2.5 : 2;
          ctx.strokeStyle = isTrig
            ? `rgba(253, 224, 71, ${0.78 + pulse * 0.22})`
            : `rgba(250, 204, 21, ${0.7 + pulse * 0.28})`;
          ctx.stroke();
          ctx.restore();
        }

        const baseDrawSize = Math.min(reelW * 0.9, cellH * 0.92);
        const drawW = baseDrawSize * scaleX * winScale;
        const drawH = baseDrawSize * scaleY * winScale;

        // Directional velocity motion blur vs crisp symbol rendering
        const useBlur = speedNorm > 0.32 && this.quality.blurTaps > 0;
        const sprite = useBlur
          ? this.blurredSprites.get(symId) ?? this.sprites.get(symId)
          : this.sprites.get(symId);

        if (sprite) {
          ctx.save();
          ctx.globalAlpha = depthAlpha * (isDimmed ? 0.34 : 1);
          if (useBlur) {
            const blurAspect = sprite.height / Math.max(1, sprite.width); // 1.5 for taller non-clipped blur
            const stretchY = (1 + speedNorm * 0.28) * blurAspect;
            const blurH = drawH * stretchY;
            ctx.drawImage(sprite, rx + (reelW - drawW) / 2, drawCenterY - blurH / 2, drawW, blurH);
            // Crisp ghost center core so high-speed silhouettes stay vibrant and recognizable
            const crisp = this.sprites.get(symId);
            if (crisp) {
              ctx.globalAlpha = depthAlpha * Math.max(0.24, 0.7 - speedNorm * 0.44);
              ctx.drawImage(crisp, rx + (reelW - drawW) / 2, drawCenterY - drawH / 2, drawW, drawH);
            }
          } else {
            ctx.drawImage(sprite, rx + (reelW - drawW) / 2, drawCenterY - drawH / 2, drawW, drawH);
          }

          // Extra radiant aura on trigger symbols when bonus activates
          if (isTrig) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.22 + 0.14 * Math.sin(this.timeSec * 12);
            ctx.drawImage(sprite, rx + (reelW - drawW * 1.06) / 2, drawCenterY - (drawH * 1.06) / 2, drawW * 1.06, drawH * 1.06);
          }
          ctx.restore();
        } else {
          // Ultra-fast placeholder before image decode completes (rare <50ms)
          ctx.save();
          ctx.globalAlpha = depthAlpha;
          ctx.fillStyle = SYMBOL_DEFINITIONS[symId].accentColor;
          ctx.font = `bold ${Math.round(reelW * 0.2)}px Cinzel, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(SYMBOL_DEFINITIONS[symId].shortLabel, rx + reelW / 2, drawCenterY);
          ctx.restore();
        }

        // Crisp subtle badge for Bonus/Scatter recognition clarity when stopped
        if (isIdle && isTriggerSymbol(symId)) {
          ctx.save();
          const label = symId === SymbolId.BONUS ? 'BONUS' : 'SCAT';
          const bw = Math.max(32, reelW * 0.34);
          const bh = 13;
          const bx = rx + reelW - bw - 5;
          const by = drawCenterY + cellH * 0.31;
          ctx.globalAlpha = isDimmed ? 0.35 : 0.92;
          ctx.fillStyle = 'rgba(10, 2, 20, 0.85)';
          this.roundRectPath(ctx, bx, by, bw, bh, 3);
          ctx.fill();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 8px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
          ctx.restore();
        }
      }

      // Anticipation high-tension golden/magenta light columns
      if (reel.anticipationGlow > 0.02) {
        const g = reel.anticipationGlow;
        const pulse = 0.55 + 0.45 * Math.sin(this.timeSec * 16);
        const edgeGrad = ctx.createLinearGradient(rx, 0, rx + reelW, 0);
        edgeGrad.addColorStop(0, `rgba(253, 224, 71, ${0.42 * g * pulse})`);
        edgeGrad.addColorStop(0.14, 'rgba(232, 121, 249, 0)');
        edgeGrad.addColorStop(0.86, 'rgba(232, 121, 249, 0)');
        edgeGrad.addColorStop(1, `rgba(253, 224, 71, ${0.42 * g * pulse})`);
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(rx, 0, reelW, H);

        ctx.strokeStyle = `rgba(253, 224, 71, ${0.85 * g})`;
        ctx.lineWidth = 3;
        this.roundRectPath(ctx, rx + 1.5, 1.5, reelW - 3, H - 3, Math.min(10, reelW * 0.08));
        ctx.stroke();
      }

      // Subtle landing impact rim flash
      if (reel.landFlash > 0.01) {
        const flashGrad = ctx.createLinearGradient(rx, 0, rx, H);
        flashGrad.addColorStop(0, `rgba(254, 240, 138, ${reel.landFlash * 0.24})`);
        flashGrad.addColorStop(0.5, `rgba(255, 255, 255, ${reel.landFlash * 0.06})`);
        flashGrad.addColorStop(1, `rgba(254, 240, 138, ${reel.landFlash * 0.24})`);
        ctx.fillStyle = flashGrad;
        ctx.fillRect(rx, 0, reelW, H);
      }

      // Deep top & bottom drum curvature shading (makes symbols sit INSIDE the cabinet!)
      const topShadow = ctx.createLinearGradient(rx, 0, rx, cellH * 0.56);
      topShadow.addColorStop(0, 'rgba(4, 1, 10, 0.9)');
      topShadow.addColorStop(0.55, 'rgba(8, 2, 18, 0.38)');
      topShadow.addColorStop(1, 'rgba(8, 2, 18, 0)');
      ctx.fillStyle = topShadow;
      ctx.fillRect(rx, 0, reelW, cellH * 0.56);

      const botShadow = ctx.createLinearGradient(rx, H - cellH * 0.56, rx, H);
      botShadow.addColorStop(0, 'rgba(8, 2, 18, 0)');
      botShadow.addColorStop(0.45, 'rgba(8, 2, 18, 0.38)');
      botShadow.addColorStop(1, 'rgba(4, 1, 10, 0.92)');
      ctx.fillStyle = botShadow;
      ctx.fillRect(rx, H - cellH * 0.56, reelW, cellH * 0.56);

      // Glass bezel highlight streak at upper left corner
      const sheen = ctx.createLinearGradient(rx, 0, rx + reelW * 0.7, H * 0.45);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.015)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(rx, 0, reelW, H * 0.5);

      // Crisp metallic gold inner border per reel window
      ctx.strokeStyle = isBonus ? 'rgba(253, 224, 71, 0.42)' : 'rgba(245, 158, 11, 0.28)';
      ctx.lineWidth = 1.25;
      this.roundRectPath(ctx, rx + 0.6, 0.6, reelW - 1.2, H - 1.2, Math.min(10, reelW * 0.08));
      ctx.stroke();

      ctx.restore();

      // Metallic divider pillar between adjacent reels
      if (r < 4) {
        const px = rx + reelW + 1;
        const pw = Math.max(2, gap - 2);
        const pillarGrad = ctx.createLinearGradient(px, 0, px + pw, 0);
        pillarGrad.addColorStop(0, '#451a03');
        pillarGrad.addColorStop(0.35, '#facc15');
        pillarGrad.addColorStop(0.5, '#fef9c3');
        pillarGrad.addColorStop(0.7, '#b45309');
        pillarGrad.addColorStop(1, '#290f02');
        ctx.fillStyle = pillarGrad;
        ctx.fillRect(px, 6, pw, H - 12);
      }
    }

    // Occasional soft diagonal glass reflection sweep across the whole viewport
    if (!this.quality.reducedMotion && this.glassSweepTimer < 0.28) {
      const p = this.glassSweepTimer / 0.28;
      const sx = -W * 0.3 + p * W * 1.6;
      const sweepGrad = ctx.createLinearGradient(sx, 0, sx + 90, 0);
      sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
      sweepGrad.addColorStop(0.5, 'rgba(255,248,220,0.05)');
      sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.save();
      ctx.transform(1, 0, -0.25, 1, 0, 0);
      ctx.fillStyle = sweepGrad;
      ctx.fillRect(sx, 0, 90, H);
      ctx.restore();
    }

    // Draw animated winning payline laser path on top when stopped
    if (!this.spinActive && this.highlight.activePaylineIndex !== null) {
      const idx = this.highlight.activePaylineIndex;
      const pattern = PAYLINES[idx];
      const color = PAYLINE_COLORS[idx % PAYLINE_COLORS.length];
      if (pattern) {
        const pts = pattern.map((row, r) => ({
          x: r * (reelW + gap) + reelW / 2,
          y: row * cellH + cellH / 2,
        }));
        const easeP = easeOutCubic(this.paylineRevealProgress);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Glow halo
        this.strokePartialPolyline(ctx, pts, easeP, color, 11, 0.34);
        // Core bright line
        this.strokePartialPolyline(ctx, pts, easeP, color, 4.5, 0.96);
        // Hot white inner filament
        this.strokePartialPolyline(ctx, pts, easeP, '#ffffff', 1.6, 0.85);

        // Glowing node beads at each reel intersection
        const visibleNodes = Math.floor(easeP * 4) + 1;
        for (let i = 0; i < Math.min(visibleNodes, pts.length); i++) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private strokePartialPolyline(
    ctx: CanvasRenderingContext2D,
    pts: Array<{ x: number; y: number }>,
    progress: number,
    color: string,
    lineWidth: number,
    alpha: number,
  ): void {
    const totalSegments = pts.length - 1;
    const drawSegs = totalSegments * Math.max(0.02, progress);
    const fullSegs = Math.floor(drawSegs);
    const segFrac = drawSegs - fullSegs;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < fullSegs && i < totalSegments; i++) {
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    }
    if (fullSegs < totalSegments && segFrac > 0) {
      const a = pts[fullSegs];
      const b = pts[fullSegs + 1];
      ctx.lineTo(a.x + (b.x - a.x) * segFrac, a.y + (b.y - a.y) * segFrac);
    }
    ctx.stroke();
    ctx.restore();
  }

  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  public getQualityProfile(): QualityProfile {
    return this.quality;
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.sprites.clear();
    this.blurredSprites.clear();
    this.currentCallbacks = null;
  }
}
