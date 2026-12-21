import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import {
  ActiveBomb,
  CandySymbol,
  GameMode,
  Grid6x5,
  GridCell,
  GRID_COLS,
  GRID_ROWS,
  SpinSequenceResult,
  WinningCluster,
} from '../../candy/types';
import {
  ALL_SYMBOL_ASSETS,
  resolveMultiplierAsset,
  SYMBOL_REGISTRY,
} from '../../candy/SymbolRegistry';
import { formatCredits } from '../../candy/BetManager';
import { candyAudio } from '../../candy/AudioManager';
import { detectDeviceProfile, EngineState, perfManager } from '../../candy/PerformanceManager';

import { ScatterOrigin } from '../../candy/BonusCinematicManager';

export interface TumbleBoardHandle {
  playSpinSequence: (
    result: SpinSequenceResult,
    callbacks: {
      onStepWin: (stepWin: number, cumulative: number, clusters: WinningCluster[], tumbleStep?: number) => void;
      onMultiplierBombLand?: (bombValue: number, col: number) => void;
      onMultiplierAdd: (runningSum: number, bombValue: number, bombIndex: number, totalBombs: number) => void;
      onFinalMultipliedWin: (baseWin: number, multSum: number, finalWin: number) => void;
      onSequenceComplete: () => void;
    },
  ) => void;
  skipAnimation: () => void;
  setStaticGrid: (grid: Grid6x5) => void;
  getScatterScreenRects: () => ScatterOrigin[];
  setHideScatters: (hidden: boolean) => void;
}

interface TumbleBoardCanvasProps {
  mode: GameMode;
  initialGrid: Grid6x5;
  quickSpin: boolean;
  turboSpin: boolean;
  reducedMotion: boolean;
  batterySaver: boolean;
  onTapBoard?: () => void;
}

interface RenderSprite {
  id: number;
  col: number;
  rowY: number;
  startRowY: number;
  targetRowY: number;
  startTime: number;
  duration: number;
  cell: GridCell;
  scale: number;
  alpha: number;
  isWinning: boolean;
  dimmed: boolean;
  popping: boolean;
  glowIntensity: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'puff' | 'spark' | 'star';
}

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext: string;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface FlyingMultiplierOrb {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  value: number;
  progress: number;
  duration: number;
  arrived: boolean;
}

type AnimState =
  | { kind: 'IDLE' }
  | { kind: 'DROPPING'; startTime: number }
  | { kind: 'HIGHLIGHTING'; stepIndex: number; startTime: number }
  | { kind: 'POPPING'; stepIndex: number; startTime: number }
  | { kind: 'FALLING'; stepIndex: number; startTime: number }
  | {
      kind: 'MULT_FLY';
      phaseStart: number;
      bombIdx: number;
      phaseStep: 'HIGHLIGHT' | 'HOLD';
      runningSum: number;
      bombs: ActiveBomb[];
    }
  | { kind: 'SETTLE_PAUSE'; startTime: number; duration: number };

const MAX_PARTICLES = 120;
const MAX_POPUPS = 16;

const easeOutBounceSoft = (t: number): number => {
  if (t >= 1) return 1;
  if (t < 0.78) {
    const p = t / 0.78;
    return p * p * 1.03;
  }
  const p = (t - 0.78) / 0.22;
  return 1.03 - Math.sin(p * Math.PI * 0.5) * 0.03;
};

const easeInQuad = (t: number): number => t * t;
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

function gridToSprites(grid: Grid6x5): RenderSprite[] {
  const sprites: RenderSprite[] = [];
  for (let col = 0; col < GRID_COLS; col++) {
    for (let row = 0; row < GRID_ROWS; row++) {
      const cell = grid[col][row];
      if (!cell) continue;
      sprites.push({
        id: cell.id,
        col,
        rowY: row,
        startRowY: row,
        targetRowY: row,
        startTime: 0,
        duration: 0,
        cell,
        scale: 1,
        alpha: 1,
        isWinning: false,
        dimmed: false,
        popping: false,
        glowIntensity: 0,
      });
    }
  }
  return sprites;
}

export const TumbleBoardCanvas = forwardRef<TumbleBoardHandle, TumbleBoardCanvasProps>(
  ({ mode, initialGrid, quickSpin, turboSpin, reducedMotion, batterySaver, onTapBoard }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
    const spritesRef = useRef<RenderSprite[]>(gridToSprites(initialGrid));

    // Pre-allocated object pools (anti-GC / anti-lag on Android browsers)
    const particlePoolRef = useRef<Particle[]>(
      Array.from({ length: MAX_PARTICLES }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 0,
        color: '#fff',
        alpha: 0,
        life: 0,
        maxLife: 0.3,
        kind: 'spark',
      })),
    );
    const popupPoolRef = useRef<FloatingPopup[]>(
      Array.from({ length: MAX_POPUPS }, () => ({
        active: false,
        x: 0,
        y: 0,
        vy: -40,
        text: '',
        subtext: '',
        color: '#ffe066',
        alpha: 0,
        life: 0,
        maxLife: 1.08,
        scale: 1,
      })),
    );

    const flyOrbsRef = useRef<FlyingMultiplierOrb[]>([]);
    const activeBombIdRef = useRef<number | null>(null);
    const animRef = useRef<AnimState>({ kind: 'IDLE' });
    const sequenceRef = useRef<SpinSequenceResult | null>(null);
    const callbacksRef = useRef<{
      onStepWin: (stepWin: number, cumulative: number, clusters: WinningCluster[], tumbleStep?: number) => void;
      onMultiplierBombLand?: (bombValue: number, col: number) => void;
      onMultiplierAdd: (runningSum: number, bombValue: number, bombIndex: number, totalBombs: number) => void;
      onFinalMultipliedWin: (baseWin: number, multSum: number, finalWin: number) => void;
      onSequenceComplete: () => void;
    } | null>(null);
    const colSoundPlayedRef = useRef<boolean[]>(Array(GRID_COLS).fill(false));
    const landedBombIdsRef = useRef<Set<number>>(new Set());
    const teaseStartColRef = useRef<number | null>(null);
    const teaseSoundPlayedRef = useRef<boolean[]>(Array(GRID_COLS).fill(false));
    const x1000FanfarePlayedRef = useRef<boolean>(false);
    const fourScatterLockPlayedRef = useRef<boolean>(false);
    const hideScattersRef = useRef<boolean>(false);
    const speedRef = useRef({ quickSpin, turboSpin, reducedMotion, batterySaver });
    const modeRef = useRef(mode);
    const sizeRef = useRef({ width: 360, height: 300, dpr: 1 });
    const rafRef = useRef<number | null>(null);
    const lastFrameRef = useRef<number>(0);
    const deviceProfileRef = useRef(detectDeviceProfile());
    const colLandedRef = useRef<boolean[]>(Array(GRID_COLS).fill(true));
    const scatterScratchRef = useRef<RenderSprite[]>([]);
    const gradCacheRef = useRef<{
      width: number;
      height: number;
      mode: GameMode;
      bgGrad: CanvasGradient;
      sheenGrad: CanvasGradient;
    } | null>(null);
    const lastIdleDrawRef = useRef<number>(0);
    const staticDirtyRef = useRef<boolean>(true);

    speedRef.current = { quickSpin, turboSpin, reducedMotion, batterySaver };
    modeRef.current = mode;

    // Preload & decode all cleaned 3D PNG assets once
    useEffect(() => {
      let loadedCount = 0;
      const total = ALL_SYMBOL_ASSETS.length;
      for (const src of ALL_SYMBOL_ASSETS) {
        if (!imagesRef.current.has(src)) {
          const img = new Image();
          img.decoding = 'async';
          img.referrerPolicy = 'no-referrer';
          img.onload = () => {
            loadedCount++;
            perfManager.setLoadedAssets(loadedCount);
            staticDirtyRef.current = true;
            if (typeof img.decode === 'function') {
              img.decode().catch(() => {});
            }
          };
          img.onerror = () => {
            perfManager.recordError(`Failed to load symbol asset: ${src}`);
          };
          img.src = src;
          imagesRef.current.set(src, img);
        } else if (imagesRef.current.get(src)?.complete) {
          loadedCount++;
        }
      }
      if (loadedCount > 0) perfManager.setLoadedAssets(Math.min(loadedCount, total));
    }, []);

    // Keep ResizeObserver synchronized for crisp high-DPI rendering in portrait & landscape
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const updateSize = () => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const maxDpr = speedRef.current.batterySaver ? 1.25 : deviceProfileRef.current.maxDpr;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        sizeRef.current = { width: rect.width, height: rect.height, dpr };
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        gradCacheRef.current = null;
        staticDirtyRef.current = true;
      };
      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(canvas);
      return () => ro.disconnect();
    }, [batterySaver]);

    // Pause animations cleanly when tab goes to background & resume safely
    useEffect(() => {
      const onVisibility = () => {
        const hidden = document.hidden;
        perfManager.setPaused(hidden);
        if (!hidden) {
          lastFrameRef.current = performance.now();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    const getTimingScale = () => {
      if (speedRef.current.reducedMotion) return 0.32;
      if (speedRef.current.turboSpin) return 0.42;
      if (speedRef.current.quickSpin) return 0.65;
      return 1;
    };

    const allocParticle = (props: Omit<Particle, 'active'>) => {
      const pool = particlePoolRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          p.active = true;
          p.x = props.x;
          p.y = props.y;
          p.vx = props.vx;
          p.vy = props.vy;
          p.size = props.size;
          p.color = props.color;
          p.alpha = props.alpha;
          p.life = 0;
          p.maxLife = props.maxLife;
          p.kind = props.kind;
          return;
        }
      }
    };

    const spawnBurstParticles = (col: number, row: number, accentColor: string, count = 8) => {
      if (speedRef.current.reducedMotion) return;
      const { width, height } = sizeRef.current;
      const cellW = width / GRID_COLS;
      const cellH = height / GRID_ROWS;
      const cx = (col + 0.5) * cellW;
      const cy = (row + 0.5) * cellH;
      const saverScale = speedRef.current.batterySaver ? 0.5 : 1;
      const maxCount = Math.max(
        3,
        Math.ceil(count * saverScale * deviceProfileRef.current.particleScale),
      );

      allocParticle({
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        size: Math.min(cellW, cellH) * 0.58,
        color: '#fff4d4',
        alpha: 0.85,
        life: 0,
        maxLife: 0.25,
        kind: 'puff',
      });

      for (let i = 0; i < maxCount; i++) {
        const angle = (Math.PI * 2 * i) / maxCount + (Math.random() - 0.5) * 0.35;
        const speed = (60 + Math.random() * 135) * (width / 360);
        allocParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          size: 3.5 + Math.random() * 5,
          color: i % 3 === 0 ? '#ffe675' : i % 2 === 0 ? '#ffffff' : accentColor,
          alpha: 1,
          life: 0,
          maxLife: 0.34 + Math.random() * 0.2,
          kind: i % 4 === 0 ? 'star' : 'spark',
        });
      }
    };

    const spawnPopup = (
      centerCol: number,
      centerRow: number,
      text: string,
      color = '#ffe878',
      subtext = '',
    ) => {
      const pool = popupPoolRef.current;
      const { width, height } = sizeRef.current;
      const cellW = width / GRID_COLS;
      const cellH = height / GRID_ROWS;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          p.active = true;
          p.x = Math.max(52, Math.min(width - 52, (centerCol + 0.5) * cellW));
          p.y = Math.max(30, (centerRow + 0.5) * cellH);
          p.vy = -42;
          p.text = text;
          p.subtext = subtext;
          p.color = color;
          p.alpha = 1;
          p.life = 0;
          p.maxLife = 1.12;
          p.scale = 0.55;
          return;
        }
      }
    };

    const clearPools = () => {
      for (const p of particlePoolRef.current) p.active = false;
      for (const pop of popupPoolRef.current) pop.active = false;
      flyOrbsRef.current = [];
      activeBombIdRef.current = null;
      landedBombIdsRef.current.clear();
      fourScatterLockPlayedRef.current = false;
      teaseStartColRef.current = null;
    };

    const finishSequenceImmediately = () => {
      const seq = sequenceRef.current;
      const cb = callbacksRef.current;
      if (!seq || !cb) {
        animRef.current = { kind: 'IDLE' };
        perfManager.setActiveAnimations(0);
        return;
      }
      spritesRef.current = gridToSprites(seq.finalGrid);
      clearPools();
      animRef.current = { kind: 'IDLE' };
      sequenceRef.current = null;
      callbacksRef.current = null;
      perfManager.setActiveAnimations(0);
      if (seq.baseTumbleWin > 0 && seq.activeBombs.length > 0) {
        cb.onFinalMultipliedWin(
          seq.baseTumbleWin,
          seq.totalMultiplierSum,
          Math.max(0, seq.finalWin - seq.scatterWin),
        );
      } else if (seq.steps.length > 0) {
        const last = seq.steps[seq.steps.length - 1];
        cb.onStepWin(0, last.cumulativeWinAfterStep, [], seq.steps.length);
      }
      cb.onSequenceComplete();
    };

    useImperativeHandle(ref, () => ({
      setStaticGrid(grid: Grid6x5) {
        spritesRef.current = gridToSprites(grid);
        hideScattersRef.current = false;
        clearPools();
        animRef.current = { kind: 'IDLE' };
        staticDirtyRef.current = true;
        perfManager.setActiveAnimations(0);
      },
      setHideScatters(hidden: boolean) {
        hideScattersRef.current = hidden;
        staticDirtyRef.current = true;
      },
      getScatterScreenRects(): ScatterOrigin[] {
        const canvas = canvasRef.current;
        if (!canvas) return [];
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return [];
        const cellW = rect.width / GRID_COLS;
        const cellH = rect.height / GRID_ROWS;
        const scatterSprites = spritesRef.current.filter(
          (sp) => sp.cell.symbol === CandySymbol.SCATTER,
        );
        const list: ScatterOrigin[] = [];
        for (const sp of scatterSprites) {
          const hasCloseNeighbor = scatterSprites.some(
            (other) =>
              other.id !== sp.id &&
              Math.abs(other.col - sp.col) <= 1 &&
              Math.abs(other.targetRowY - sp.targetRowY) <= 1,
          );
          const scatterScaleBoost = hasCloseNeighbor ? 0.88 : 1.08;
          const size =
            Math.min(cellW, cellH) *
            SYMBOL_REGISTRY[CandySymbol.SCATTER].renderScale *
            scatterScaleBoost;
          const maxHalf = size * 0.5 + 2;
          const rawX = (sp.col + 0.5) * cellW;
          const rawY = (sp.targetRowY + 0.5) * cellH;
          const clampedX = Math.max(maxHalf, Math.min(rect.width - maxHalf, rawX));
          const clampedY = Math.max(maxHalf, Math.min(rect.height - maxHalf, rawY));
          list.push({
            col: sp.col,
            row: Math.round(sp.targetRowY),
            x: rect.left + clampedX,
            y: rect.top + clampedY,
            size,
          });
        }
        return list;
      },
      skipAnimation() {
        if (animRef.current.kind !== 'IDLE') {
          finishSequenceImmediately();
        }
      },
      playSpinSequence(result, callbacks) {
        sequenceRef.current = result;
        callbacksRef.current = callbacks;
        clearPools();
        hideScattersRef.current = false;
        colSoundPlayedRef.current = Array(GRID_COLS).fill(false);
        teaseSoundPlayedRef.current = Array(GRID_COLS).fill(false);
        x1000FanfarePlayedRef.current = false;

        // Detect Scatter tease threshold (3 Scatters in Base, 2 in Free Spins retrigger)
        const neededScatters = result.mode === GameMode.FREE_SPINS ? 2 : 3;
        let scattersSeen = 0;
        let teaseStartCol: number | null = null;
        if (!speedRef.current.turboSpin && !speedRef.current.reducedMotion) {
          for (let c = 0; c < GRID_COLS - 1; c++) {
            for (let r = 0; r < GRID_ROWS; r++) {
              if (result.initialGrid[c][r]?.symbol === CandySymbol.SCATTER) {
                scattersSeen++;
              }
            }
            if (scattersSeen >= neededScatters) {
              teaseStartCol = c + 1;
              break;
            }
          }
        }
        teaseStartColRef.current = teaseStartCol;

        const now = performance.now();
        const scale = getTimingScale();
        const colStagger = 46 * scale;
        const dropDuration = 280 * scale;

        const nextSprites: RenderSprite[] = [];
        for (let col = 0; col < GRID_COLS; col++) {
          const isTeaseCol = teaseStartCol !== null && col >= teaseStartCol;
          const teaseIdx = isTeaseCol ? col - teaseStartCol! : 0;
          const extraDelay = isTeaseCol ? (teaseIdx + 1) * 320 * scale : 0;
          const colDur = isTeaseCol ? dropDuration * 1.92 : dropDuration;

          for (let row = 0; row < GRID_ROWS; row++) {
            const cell = result.initialGrid[col][row];
            if (!cell) continue;
            const rowDelay = (GRID_ROWS - 1 - row) * (isTeaseCol ? 28 : 16) * scale;
            const startY = row - GRID_ROWS - 1.25;
            nextSprites.push({
              id: cell.id,
              col,
              rowY: startY,
              startRowY: startY,
              targetRowY: row,
              startTime: now + col * colStagger + rowDelay + extraDelay,
              duration: colDur,
              cell,
              scale: 1,
              alpha: 1,
              isWinning: false,
              dimmed: false,
              popping: false,
              glowIntensity: 0,
            });
          }
        }
        spritesRef.current = nextSprites;
        animRef.current = { kind: 'DROPPING', startTime: now };
        perfManager.transitionTo(EngineState.SPINNING);
        perfManager.setActiveAnimations(1);
        candyAudio.playSpinStart();
      },
    }));

    // Centralized single requestAnimationFrame loop with background pause & safe recovery
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const stepFrame = (now: number) => {
        try {
          if (perfManager.getPaused()) {
            rafRef.current = requestAnimationFrame(stepFrame);
            return;
          }

          perfManager.recordFrame(now);
          const dt = lastFrameRef.current ? Math.min(0.05, (now - lastFrameRef.current) / 1000) : 0.016;
          lastFrameRef.current = now;

          const { width, height, dpr } = sizeRef.current;
          const cellW = width / GRID_COLS;
          const cellH = height / GRID_ROWS;
          const scale = getTimingScale();
          const anim = animRef.current;
          const seq = sequenceRef.current;
          const cb = callbacksRef.current;

          if (anim.kind === 'IDLE') {
            let hasActiveFx = flyOrbsRef.current.length > 0;
            if (!hasActiveFx) {
              const pCheck = particlePoolRef.current;
              for (let i = 0; i < pCheck.length; i++) {
                if (pCheck[i].active) { hasActiveFx = true; break; }
              }
            }
            if (!hasActiveFx) {
              const popCheck = popupPoolRef.current;
              for (let i = 0; i < popCheck.length; i++) {
                if (popCheck[i].active) { hasActiveFx = true; break; }
              }
            }
            if (!hasActiveFx) {
              if (speedRef.current.reducedMotion && !staticDirtyRef.current) {
                rafRef.current = requestAnimationFrame(stepFrame);
                return;
              }
              const idleMinMs =
                speedRef.current.batterySaver || deviceProfileRef.current.isLowEnd ? 50 : 32;
              if (!staticDirtyRef.current && now - lastIdleDrawRef.current < idleMinMs) {
                rafRef.current = requestAnimationFrame(stepFrame);
                return;
              }
              lastIdleDrawRef.current = now;
              staticDirtyRef.current = false;
            }
          } else {
            staticDirtyRef.current = true;
          }

          // ─── STATE MACHINE UPDATE ────────────────────────────────
          if (anim.kind === 'DROPPING' && seq && cb) {
            let allLanded = true;
            const colLanded = colLandedRef.current;
            for (let c = 0; c < GRID_COLS; c++) colLanded[c] = true;

            for (const s of spritesRef.current) {
              const elapsed = now - s.startTime;
              if (elapsed < 0) {
                s.rowY = s.startRowY;
                allLanded = false;
                colLanded[s.col] = false;
                continue;
              }
              const t = Math.min(1, elapsed / Math.max(1, s.duration));
              s.rowY = s.startRowY + (s.targetRowY - s.startRowY) * easeOutBounceSoft(t);
              if (t < 1) {
                allLanded = false;
                colLanded[s.col] = false;
              } else {
                s.rowY = s.targetRowY;
              }
            }

            for (let col = 0; col < GRID_COLS; col++) {
              if (colLanded[col] && !colSoundPlayedRef.current[col]) {
                colSoundPlayedRef.current[col] = true;
                const colX1000 = spritesRef.current.find(
                  (sp) =>
                    sp.col === col &&
                    sp.cell.symbol === CandySymbol.MULTIPLIER &&
                    sp.cell.multiplierValue === 1000,
                );
                const colBomb = spritesRef.current.find(
                  (sp) => sp.col === col && sp.cell.symbol === CandySymbol.MULTIPLIER,
                );
                const colHasScatter = spritesRef.current.some(
                  (sp) => sp.col === col && sp.cell.symbol === CandySymbol.SCATTER,
                );
                if (colX1000 && !x1000FanfarePlayedRef.current) {
                  x1000FanfarePlayedRef.current = true;
                  candyAudio.playX1000Fanfare();
                  spawnBurstParticles(colX1000.col, colX1000.targetRowY, '#ffe047', 20);
                  spawnPopup(colX1000.col, colX1000.targetRowY, 'LEGENDARY X1000!', '#fff07c');
                } else if (colHasScatter) {
                  const seen = spritesRef.current.filter(
                    (sp) => sp.col <= col && colLanded[sp.col] && sp.cell.symbol === CandySymbol.SCATTER,
                  ).length;
                  if (seen >= 4 && !fourScatterLockPlayedRef.current) {
                    fourScatterLockPlayedRef.current = true;
                    candyAudio.playFourScatterLockSequence(seen);
                    for (const sp of spritesRef.current) {
                      if (sp.col === col && sp.cell.symbol === CandySymbol.SCATTER) {
                        spawnBurstParticles(sp.col, sp.targetRowY, '#ff8ed0', 14);
                      }
                    }
                  } else {
                    candyAudio.playScatterLand(seen);
                  }
                } else if (colBomb) {
                  candyAudio.playMultiplierLand(colBomb.cell.multiplierValue ?? 2);
                } else {
                  candyAudio.playColumnDrop(col);
                }
                // Notify the tumble multiplier box once for each newly landed bomb in this column
                for (const sp of spritesRef.current) {
                  if (
                    sp.col === col &&
                    sp.cell.symbol === CandySymbol.MULTIPLIER &&
                    sp.cell.multiplierValue &&
                    !landedBombIdsRef.current.has(sp.id)
                  ) {
                    landedBombIdsRef.current.add(sp.id);
                    cb?.onMultiplierBombLand?.(sp.cell.multiplierValue, col);
                  }
                }
              }
            }

            // Trigger anticipation chime when each Scatter tease column begins descending
            if (teaseStartColRef.current !== null) {
              for (let col = teaseStartColRef.current; col < GRID_COLS; col++) {
                if (
                  !colLanded[col] &&
                  !teaseSoundPlayedRef.current[col] &&
                  (col === 0 || colLanded[col - 1])
                ) {
                  teaseSoundPlayedRef.current[col] = true;
                  candyAudio.playScatterTeasePulse(col);
                  break;
                }
              }
            }

            if (allLanded) {
              teaseStartColRef.current = null;
              if (seq.steps.length > 0) {
                perfManager.transitionTo(EngineState.CHECKING_WIN);
                animRef.current = { kind: 'HIGHLIGHTING', stepIndex: 0, startTime: now };
              } else if (seq.scatterWin > 0) {
                animRef.current = { kind: 'SETTLE_PAUSE', startTime: now, duration: 380 * scale };
              } else {
                animRef.current = { kind: 'SETTLE_PAUSE', startTime: now, duration: 110 * scale };
              }
            }
          } else if (anim.kind === 'HIGHLIGHTING' && seq && cb) {
            const step = seq.steps[anim.stepIndex];
            const winSet = new Set(step.winningCells.map((c) => `${c.col}:${c.row}`));
            const elapsed = now - anim.startTime;
            const dur = 480 * scale;
            const t = Math.min(1, elapsed / Math.max(1, dur));

            for (const s of spritesRef.current) {
              const key = `${s.col}:${Math.round(s.targetRowY)}`;
              if (winSet.has(key)) {
                s.isWinning = true;
                s.dimmed = false;
                s.scale = 1 + Math.sin(t * Math.PI * 3) * 0.11;
                s.glowIntensity = 0.6 + 0.4 * Math.sin(t * Math.PI * 4);
              } else if (s.cell.symbol === CandySymbol.SCATTER || s.cell.symbol === CandySymbol.MULTIPLIER) {
                s.isWinning = false;
                s.dimmed = false;
                s.scale = 1;
              } else {
                s.isWinning = false;
                s.dimmed = true;
                s.scale = 0.96;
              }
            }

            if (t >= 1) {
              candyAudio.playClusterPop(anim.stepIndex);
              cb.onStepWin(step.stepWin, step.cumulativeWinAfterStep, step.winningClusters, anim.stepIndex + 1);

              for (const cluster of step.winningClusters) {
                spawnPopup(
                  cluster.centerCol,
                  cluster.centerRow,
                  `+${formatCredits(cluster.payout)}`,
                  '#ffe878',
                  `${cluster.count}× ${SYMBOL_REGISTRY[cluster.symbol].name.toUpperCase()}`,
                );
              }
              for (const wc of step.winningCells) {
                const cell = step.gridBefore[wc.col][wc.row];
                const accent = cell ? SYMBOL_REGISTRY[cell.symbol].accentColor : '#ffd866';
                spawnBurstParticles(wc.col, wc.row, accent, 8);
              }
              perfManager.transitionTo(EngineState.REMOVING_SYMBOLS);
              animRef.current = { kind: 'POPPING', stepIndex: anim.stepIndex, startTime: now };
            }
          } else if (anim.kind === 'POPPING' && seq) {
            const elapsed = now - anim.startTime;
            const dur = 230 * scale;
            const t = Math.min(1, elapsed / Math.max(1, dur));

            for (const s of spritesRef.current) {
              if (s.isWinning) {
                s.popping = true;
                s.scale = 1 + t * 0.34;
                s.alpha = Math.max(0, 1 - t * 1.18);
              } else {
                s.dimmed = false;
                s.scale = 1;
              }
            }

            if (t >= 1) {
              const step = seq.steps[anim.stepIndex];
              const fallDuration = 270 * scale;
              const nextSprites: RenderSprite[] = [];
              for (const m of step.moves) {
                const dist = Math.max(0.5, m.toRow - m.fromRow);
                const stagger = m.isNew ? m.col * 20 * scale : m.col * 10 * scale;
                nextSprites.push({
                  id: m.id,
                  col: m.col,
                  rowY: m.fromRow,
                  startRowY: m.fromRow,
                  targetRowY: m.toRow,
                  startTime: now + stagger,
                  duration: m.fromRow === m.toRow ? 1 : Math.min(340 * scale, fallDuration * (0.7 + dist * 0.14)),
                  cell: m.cell,
                  scale: 1,
                  alpha: 1,
                  isWinning: false,
                  dimmed: false,
                  popping: false,
                  glowIntensity: 0,
                });
              }
              spritesRef.current = nextSprites;
              perfManager.transitionTo(EngineState.TUMBLING);
              animRef.current = { kind: 'FALLING', stepIndex: anim.stepIndex, startTime: now };
            }
          } else if (anim.kind === 'FALLING' && seq) {
            let allLanded = true;
            for (const s of spritesRef.current) {
              const elapsed = now - s.startTime;
              if (elapsed < 0) {
                allLanded = false;
                continue;
              }
              const t = Math.min(1, elapsed / Math.max(1, s.duration));
              s.rowY = s.startRowY + (s.targetRowY - s.startRowY) * easeOutBounceSoft(t);
              if (t < 1) allLanded = false;
              else {
                s.rowY = s.targetRowY;
                if (
                  s.cell.symbol === CandySymbol.MULTIPLIER &&
                  s.cell.multiplierValue &&
                  !landedBombIdsRef.current.has(s.id)
                ) {
                  landedBombIdsRef.current.add(s.id);
                  candyAudio.playMultiplierLand(s.cell.multiplierValue);
                  cb?.onMultiplierBombLand?.(s.cell.multiplierValue, s.col);
                }
                if (
                  s.cell.symbol === CandySymbol.SCATTER &&
                  !fourScatterLockPlayedRef.current
                ) {
                  const landedScatters = spritesRef.current.filter(
                    (sp) => sp.cell.symbol === CandySymbol.SCATTER && Math.abs(sp.rowY - sp.targetRowY) < 0.02,
                  ).length;
                  if (landedScatters >= 4) {
                    fourScatterLockPlayedRef.current = true;
                    candyAudio.playFourScatterLockSequence(landedScatters);
                    spawnBurstParticles(s.col, s.targetRowY, '#ff8ed0', 14);
                  }
                }
              }
            }

            if (allLanded) {
              candyAudio.playTumbleFall();
              const nextStepIdx = anim.stepIndex + 1;
              if (nextStepIdx < seq.steps.length) {
                perfManager.transitionTo(EngineState.CHECKING_WIN);
                animRef.current = { kind: 'HIGHLIGHTING', stepIndex: nextStepIdx, startTime: now };
              } else if (seq.baseTumbleWin > 0 && seq.activeBombs.length > 0) {
                perfManager.transitionTo(EngineState.COLLECTING_MULTIPLIERS);
                activeBombIdRef.current = null;
                // Strictly deduplicate unique bomb IDs so a bomb can never be counted twice
                const seenBombIds = new Set<number>();
                const uniqueBombs: ActiveBomb[] = [];
                for (const b of seq.activeBombs) {
                  if (seenBombIds.has(b.id)) continue;
                  seenBombIds.add(b.id);
                  uniqueBombs.push(b);
                }
                animRef.current = {
                  kind: 'MULT_FLY',
                  phaseStart: now,
                  bombIdx: 0,
                  phaseStep: 'HIGHLIGHT',
                  runningSum: 0,
                  bombs: uniqueBombs,
                };
              } else {
                animRef.current = { kind: 'SETTLE_PAUSE', startTime: now, duration: 220 * scale };
              }
            }
          } else if (anim.kind === 'MULT_FLY' && seq && cb) {
            const elapsed = now - anim.phaseStart;
            const speedMul = speedRef.current.reducedMotion
              ? 0.28
              : speedRef.current.turboSpin
                ? 0.55
                : speedRef.current.quickSpin
                  ? 0.78
                  : 1;
            // Balanced medium speed: ~350ms first bomb, ~500ms updated accumulated total, ~450ms transition, ~700ms final result (~2.95s for 3 bombs)
            const highlightDur = Math.round((anim.bombIdx === 0 ? 350 : 500) * speedMul);
            const transitionDur = Math.round((anim.bombIdx < anim.bombs.length - 1 ? 450 : 500) * speedMul);
            const finalResultHoldMs = Math.round(700 * speedMul);

            const bomb = anim.bombs[anim.bombIdx];
            if (!bomb) {
              activeBombIdRef.current = null;
              cb.onFinalMultipliedWin(
                seq.baseTumbleWin,
                seq.totalMultiplierSum,
                Math.max(0, seq.finalWin - seq.scatterWin),
              );
              animRef.current = {
                kind: 'SETTLE_PAUSE',
                startTime: now,
                duration: finalResultHoldMs,
              };
            } else if (anim.phaseStep === 'HIGHLIGHT') {
              if (activeBombIdRef.current !== bomb.id) {
                activeBombIdRef.current = bomb.id;
                const isLegendary = bomb.value === 1000;
                spawnBurstParticles(
                  bomb.col,
                  bomb.row,
                  isLegendary ? '#fff07c' : '#ffd84d',
                  isLegendary ? 20 : 10,
                );
                if (isLegendary) {
                  candyAudio.playX1000Fanfare();
                } else {
                  candyAudio.playMultiplierBlast(bomb.value);
                }
                anim.runningSum += bomb.value;
                cb.onMultiplierAdd(anim.runningSum, bomb.value, anim.bombIdx, anim.bombs.length);
              }
              if (elapsed >= highlightDur) {
                anim.phaseStep = 'HOLD';
                anim.phaseStart = now;
              }
            } else {
              // Brief transition to next multiplier (or final hold before showing final calculation)
              if (elapsed >= transitionDur) {
                activeBombIdRef.current = null;
                anim.bombIdx++;
                anim.phaseStep = 'HIGHLIGHT';
                anim.phaseStart = now;
              }
            }
          } else if (anim.kind === 'SETTLE_PAUSE' && seq && cb) {
            if (now - anim.startTime >= anim.duration) {
              animRef.current = { kind: 'IDLE' };
              sequenceRef.current = null;
              callbacksRef.current = null;
              perfManager.setActiveAnimations(0);
              cb.onSequenceComplete();
            }
          }

          // Update pooled particles in-place (zero allocations)
          let activePCount = 0;
          const pPool = particlePoolRef.current;
          for (let i = 0; i < pPool.length; i++) {
            const p = pPool[i];
            if (!p.active) continue;
            p.life += dt;
            if (p.life >= p.maxLife) {
              p.active = false;
              continue;
            }
            activePCount++;
            const t = p.life / p.maxLife;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.kind !== 'puff') {
              p.vy += 240 * dt;
            } else {
              p.size += dt * cellW * 1.4;
            }
            p.alpha = p.kind === 'puff' ? (1 - easeOutCubic(t)) * 0.85 : 1 - easeInQuad(t);
          }
          perfManager.setActiveParticles(activePCount);

          // Update pooled popups in-place
          const popPool = popupPoolRef.current;
          for (let i = 0; i < popPool.length; i++) {
            const pop = popPool[i];
            if (!pop.active) continue;
            pop.life += dt;
            if (pop.life >= pop.maxLife) {
              pop.active = false;
              continue;
            }
            const t = pop.life / pop.maxLife;
            pop.y += pop.vy * dt;
            pop.vy *= 0.93;
            // Elastic overshoot pop-in for crisp commercial slot juice
            if (t < 0.16) {
              pop.scale = 0.52 + (t / 0.16) * 0.68;
            } else if (t < 0.28) {
              pop.scale = 1.2 - ((t - 0.16) / 0.12) * 0.2;
            } else {
              pop.scale = 1.0;
            }
            pop.alpha = t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1;
          }

          // ─── DRAW ────────────────────────────────────────────────
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(0, 0, width, height, 9);
          ctx.clip();

          // Bright cream & soft pastel frosted grid backing (cached across frames)
          const curMode = modeRef.current;
          let gCache = gradCacheRef.current;
          if (!gCache || gCache.width !== width || gCache.height !== height || gCache.mode !== curMode) {
            const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
            if (curMode === GameMode.FREE_SPINS) {
              bgGrad.addColorStop(0, 'rgba(240, 249, 255, 0.92)');
              bgGrad.addColorStop(0.5, 'rgba(249, 239, 255, 0.90)');
              bgGrad.addColorStop(1, 'rgba(255, 243, 250, 0.92)');
            } else {
              bgGrad.addColorStop(0, 'rgba(255, 252, 247, 0.92)');
              bgGrad.addColorStop(0.5, 'rgba(255, 241, 248, 0.90)');
              bgGrad.addColorStop(1, 'rgba(248, 242, 255, 0.92)');
            }
            const sheenGrad = ctx.createLinearGradient(0, 0, 0, cellH * 0.65);
            sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
            sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            gCache = { width, height, mode: curMode, bgGrad, sheenGrad };
            gradCacheRef.current = gCache;
          }
          ctx.fillStyle = gCache.bgGrad;
          ctx.fillRect(0, 0, width, height);

          // Subtle pastel checkerboard cell tinting for crisp 6x5 visual rhythm
          const tileTint =
            curMode === GameMode.FREE_SPINS
              ? 'rgba(186, 224, 255, 0.22)'
              : 'rgba(255, 212, 232, 0.20)';
          ctx.fillStyle = tileTint;
          for (let col = 0; col < GRID_COLS; col++) {
            for (let row = 0; row < GRID_ROWS; row++) {
              if ((col + row) % 2 === 1) {
                ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
              }
            }
          }

          // Subtle glossy top-inner cream sheen along grid top edge
          ctx.fillStyle = gCache.sheenGrad;
          ctx.fillRect(0, 0, width, cellH * 0.65);

          // Soft pastel cell separators + delicate white highlight lines
          const sepColor =
            modeRef.current === GameMode.FREE_SPINS
              ? 'rgba(156, 178, 230, 0.32)'
              : 'rgba(232, 162, 198, 0.34)';
          ctx.fillStyle = sepColor;
          for (let col = 1; col < GRID_COLS; col++) {
            ctx.fillRect(col * cellW - 0.5, 0, 1, height);
          }
          for (let row = 1; row < GRID_ROWS; row++) {
            ctx.fillRect(0, row * cellH - 0.5, width, 1);
          }
          ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
          for (let col = 1; col < GRID_COLS; col++) {
            ctx.fillRect(col * cellW + 0.5, 0, 1, height);
          }
          for (let row = 1; row < GRID_ROWS; row++) {
            ctx.fillRect(0, row * cellH + 0.5, width, 1);
          }

          // Scatter tease anticipation golden-pink shimmer rail on active suspense column
          if (anim.kind === 'DROPPING' && teaseStartColRef.current !== null && !speedRef.current.reducedMotion) {
            for (let col = teaseStartColRef.current; col < GRID_COLS; col++) {
              const prevLanded = col === 0 || colSoundPlayedRef.current[col - 1];
              const thisLanded = colSoundPlayedRef.current[col];
              if (prevLanded && !thisLanded) {
                const pulse = 0.55 + 0.45 * Math.sin(now * 0.015);
                const rx = col * cellW;
                const railGrad = ctx.createLinearGradient(rx, 0, rx, height);
                railGrad.addColorStop(0, `rgba(255, 224, 102, ${0.42 * pulse})`);
                railGrad.addColorStop(0.5, `rgba(255, 108, 188, ${0.32 * pulse})`);
                railGrad.addColorStop(1, `rgba(255, 224, 102, ${0.42 * pulse})`);
                ctx.fillStyle = railGrad;
                ctx.fillRect(rx, 0, cellW, height);

                ctx.strokeStyle = `rgba(255, 232, 118, ${0.85 * pulse})`;
                ctx.lineWidth = 3;
                ctx.strokeRect(rx + 1.5, 1.5, cellW - 3, height - 3);
                break;
              }
            }
          }

          // Winning radial butter-gold & strawberry halos on cream backing
          for (const s of spritesRef.current) {
            if (!s.isWinning || s.popping) continue;
            const cx = (s.col + 0.5) * cellW;
            const cy = (s.rowY + 0.5) * cellH;
            const radius = Math.max(cellW, cellH) * 0.56;
            const halo = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
            halo.addColorStop(0, `rgba(255, 240, 128, ${0.88 * s.glowIntensity})`);
            halo.addColorStop(0.55, `rgba(255, 118, 192, ${0.46 * s.glowIntensity})`);
            halo.addColorStop(1, 'rgba(255, 118, 192, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Count nearby Scatters using reusable scratch array (zero per-frame allocations)
          const scatterPositions = scatterScratchRef.current;
          scatterPositions.length = 0;
          const allSprites = spritesRef.current;
          for (let i = 0; i < allSprites.length; i++) {
            if (allSprites[i].cell.symbol === CandySymbol.SCATTER) {
              scatterPositions.push(allSprites[i]);
            }
          }

          // Draw regular symbols underneath special Scatters & Multipliers
          const drawSprite = (s: RenderSprite) => {
            if (s.rowY < -1.35 || s.alpha <= 0.01) return;
            if (hideScattersRef.current && s.cell.symbol === CandySymbol.SCATTER) return;
            const meta = SYMBOL_REGISTRY[s.cell.symbol];
            let imgSrc = meta.asset;
            let isLegendary = false;
            const isBomb = s.cell.symbol === CandySymbol.MULTIPLIER && !!s.cell.multiplierValue;
            const isScatter = s.cell.symbol === CandySymbol.SCATTER;

            if (isBomb && s.cell.multiplierValue) {
              const resolved = resolveMultiplierAsset(s.cell.multiplierValue);
              imgSrc = resolved.src;
              isLegendary = resolved.isLegendary;
            }

            const img = imagesRef.current.get(imgSrc);
            const cx = (s.col + 0.5) * cellW;
            const cy = (s.rowY + 0.5) * cellH;

            let scatterScaleBoost = 1;
            if (isScatter) {
              const hasCloseNeighbor = scatterPositions.some(
                (other) =>
                  other.id !== s.id &&
                  Math.abs(other.col - s.col) <= 1 &&
                  Math.abs(other.targetRowY - s.targetRowY) <= 1,
              );
              scatterScaleBoost = hasCloseNeighbor ? 0.88 : 1.08;
            }

            const baseSize =
              Math.min(cellW, cellH) *
              meta.renderScale *
              scatterScaleBoost *
              (isLegendary ? 1.06 : 1);

            let extraScale = 1;
            if (!speedRef.current.reducedMotion) {
              if (isLegendary) {
                extraScale = 1 + Math.sin(now * 0.0085 + s.id) * 0.055;
              } else if (isBomb) {
                extraScale = 1 + Math.sin(now * 0.006 + s.id) * 0.032;
              } else if (isScatter) {
                extraScale = 1 + Math.sin(now * 0.0038 + s.id) * 0.025;
              }
            }

            const size = baseSize * s.scale * extraScale;
            let drawX = cx;
            let drawY = cy;
            if (isScatter) {
              // Clamp oversized spiral lollipop cleanly inside the grid border so neither swirl nor stick clips
              const maxHalf = size * 0.5 + 2;
              drawX = Math.max(maxHalf, Math.min(width - maxHalf, cx));
              if (s.rowY >= -0.15) {
                drawY = Math.max(maxHalf, Math.min(height - maxHalf, cy));
              }
            }

            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.globalAlpha = s.dimmed ? s.alpha * 0.42 : s.alpha;

            // Soft rosy-pink aura behind oversized Scatter Lollipops
            if (isScatter && !speedRef.current.batterySaver) {
              const lr = size * 0.54;
              const laura = ctx.createRadialGradient(0, 0, lr * 0.12, 0, 0, lr);
              laura.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
              laura.addColorStop(0.55, 'rgba(255, 130, 198, 0.28)');
              laura.addColorStop(1, 'rgba(255, 130, 198, 0)');
              ctx.fillStyle = laura;
              ctx.beginPath();
              ctx.arc(0, 0, lr, 0, Math.PI * 2);
              ctx.fill();
            }

            // Lightweight golden halo behind official multiplier bombs (strong highlight when actively being added to the Multiplier Box)
            if (isBomb && !speedRef.current.batterySaver) {
              const isCollectingNow = activeBombIdRef.current === s.id;
              const pulse = speedRef.current.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(now * (isLegendary || isCollectingNow ? 0.011 : 0.005) + s.id);
              const r = size * (isCollectingNow ? 0.78 : isLegendary ? 0.66 : 0.54);
              const aura = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
              if (isCollectingNow) {
                aura.addColorStop(0, `rgba(255, 252, 180, ${0.95 * pulse})`);
                aura.addColorStop(0.5, `rgba(255, 118, 198, ${0.6 * pulse})`);
                aura.addColorStop(1, 'rgba(255, 180, 48, 0)');
              } else if (isLegendary) {
                aura.addColorStop(0, `rgba(255, 240, 128, ${0.72 * pulse})`);
                aura.addColorStop(0.5, `rgba(255, 174, 0, ${0.36 * pulse})`);
                aura.addColorStop(1, 'rgba(255, 168, 0, 0)');
              } else {
                aura.addColorStop(0, `rgba(255, 224, 112, ${0.38 * pulse})`);
                aura.addColorStop(1, 'rgba(255, 168, 60, 0)');
              }
              ctx.fillStyle = aura;
              ctx.beginPath();
              ctx.arc(0, 0, r, 0, Math.PI * 2);
              ctx.fill();
              if (isCollectingNow) {
                ctx.strokeStyle = 'rgba(255, 242, 148, 0.92)';
                ctx.lineWidth = 3.5;
                ctx.beginPath();
                ctx.arc(0, 0, size * 0.54, 0, Math.PI * 2);
                ctx.stroke();
              }
            }

            if (img && img.complete && img.naturalWidth > 0) {
              if (!speedRef.current.batterySaver && !deviceProfileRef.current.isLowEnd) {
                ctx.shadowColor = isScatter
                  ? 'rgba(154, 42, 102, 0.24)'
                  : 'rgba(130, 52, 92, 0.18)';
                ctx.shadowBlur = isScatter ? 6 : 4;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = isScatter ? 3 : 2;
              }
              ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
            } else {
              ctx.fillStyle = meta.accentColor;
              ctx.beginPath();
              ctx.arc(0, 0, size * 0.34, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          };

          for (const s of spritesRef.current) {
            if (s.cell.symbol !== CandySymbol.SCATTER && s.cell.symbol !== CandySymbol.MULTIPLIER) {
              drawSprite(s);
            }
          }
          for (const s of spritesRef.current) {
            if (s.cell.symbol === CandySymbol.SCATTER || s.cell.symbol === CandySymbol.MULTIPLIER) {
              drawSprite(s);
            }
          }

          // Flying multiplier orbs
          for (const orb of flyOrbsRef.current) {
            if (orb.arrived) continue;
            const isLeg = orb.value === 1000;
            const e = easeInQuad(orb.progress);
            const x = orb.startX + (orb.targetX - orb.startX) * e;
            const y = orb.startY + (orb.targetY - orb.startY) * e - Math.sin(orb.progress * Math.PI) * (isLeg ? 44 : 32);
            const sc = (isLeg ? 1.35 : 1) + Math.sin(orb.progress * Math.PI) * (isLeg ? 0.55 : 0.4);
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(sc, sc);
            const glowR = isLeg ? 34 : 24;
            const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
            glow.addColorStop(0, '#ffffff');
            glow.addColorStop(0.45, isLeg ? '#ffe44d' : '#ff9ad5');
            glow.addColorStop(1, isLeg ? 'rgba(255, 168, 0, 0)' : 'rgba(255, 76, 180, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, glowR, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = `700 ${Math.round(Math.max(16, cellW * (isLeg ? 0.4 : 0.34)))}px Fredoka, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 4.5;
            ctx.strokeStyle = isLeg ? '#7d2f00' : '#851650';
            ctx.strokeText(`${orb.value}x`, 0, 0);
            ctx.fillStyle = isLeg ? '#fff59d' : '#ffe45e';
            ctx.fillText(`${orb.value}x`, 0, 0);
            ctx.restore();
          }

          // Draw pooled particles
          for (let i = 0; i < pPool.length; i++) {
            const p = pPool[i];
            if (!p.active) continue;
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.alpha);
            ctx.fillStyle = p.color;
            ctx.translate(p.x, p.y);
            if (p.kind === 'puff') {
              ctx.beginPath();
              ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
              ctx.fill();
            } else if (p.kind === 'star') {
              const r = p.size;
              ctx.beginPath();
              ctx.moveTo(0, -r);
              ctx.lineTo(r * 0.32, -r * 0.32);
              ctx.lineTo(r, 0);
              ctx.lineTo(r * 0.32, r * 0.32);
              ctx.lineTo(0, r);
              ctx.lineTo(-r * 0.32, r * 0.32);
              ctx.lineTo(-r, 0);
              ctx.lineTo(-r * 0.32, -r * 0.32);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Draw pooled floating payout popups with candy-gold gradient, glow halo, and optional count badge
          for (let i = 0; i < popPool.length; i++) {
            const pop = popPool[i];
            if (!pop.active) continue;
            ctx.save();
            ctx.globalAlpha = Math.max(0, pop.alpha);
            ctx.translate(pop.x, pop.y);
            ctx.scale(pop.scale, pop.scale);

            const fs = Math.max(17, Math.round(cellW * 0.34));
            const glowR = fs * 1.9;
            if (!speedRef.current.batterySaver) {
              const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
              halo.addColorStop(0, 'rgba(255, 240, 148, 0.52)');
              halo.addColorStop(0.55, 'rgba(255, 92, 178, 0.24)');
              halo.addColorStop(1, 'rgba(255, 92, 178, 0)');
              ctx.fillStyle = halo;
              ctx.beginPath();
              ctx.arc(0, 0, glowR, 0, Math.PI * 2);
              ctx.fill();
            }

            if (pop.subtext) {
              const sfs = Math.max(9, Math.round(fs * 0.44));
              ctx.font = `800 ${sfs}px Nunito, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.lineJoin = 'round';
              ctx.lineWidth = 3.5;
              ctx.strokeStyle = 'rgba(116, 16, 66, 0.92)';
              ctx.strokeText(pop.subtext, 0, -fs * 0.72);
              ctx.fillStyle = '#fff5fb';
              ctx.fillText(pop.subtext, 0, -fs * 0.72);
            }

            ctx.font = `700 ${fs}px Fredoka, Nunito, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 5.5;
            ctx.strokeStyle = 'rgba(128, 18, 72, 0.96)';
            ctx.strokeText(pop.text, 0, 0);

            const txtGrad = ctx.createLinearGradient(0, -fs * 0.55, 0, fs * 0.55);
            txtGrad.addColorStop(0, '#ffffff');
            txtGrad.addColorStop(0.45, '#fff176');
            txtGrad.addColorStop(1, '#ffb300');
            ctx.fillStyle = txtGrad;
            ctx.fillText(pop.text, 0, 0);
            ctx.restore();
          }
          ctx.restore();
        } catch (err) {
          // Safe anti-freeze recovery if an unexpected rendering error occurs
          perfManager.recordError(err);
          finishSequenceImmediately();
        }

        rafRef.current = requestAnimationFrame(stepFrame);
      };

      rafRef.current = requestAnimationFrame(stepFrame);
      return () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        onClick={onTapBoard}
        className="block w-full h-full rounded-[9px] cursor-pointer"
        aria-label="Sugar Cascade 6 by 5 slot grid"
      />
    );
  },
);

TumbleBoardCanvas.displayName = 'TumbleBoardCanvas';
