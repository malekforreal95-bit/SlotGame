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
import { EngineState, perfManager } from '../../candy/PerformanceManager';

import { ScatterOrigin } from '../../candy/BonusCinematicManager';

export interface TumbleBoardHandle {
  playSpinSequence: (
    result: SpinSequenceResult,
    callbacks: {
      onStepWin: (stepWin: number, cumulative: number, clusters: WinningCluster[]) => void;
      onMultiplierAdd: (runningSum: number, bombValue: number) => void;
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
  | { kind: 'MULT_FLY'; startTime: number; nextBombIdx: number; runningSum: number; bombs: ActiveBomb[] }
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
        color: '#ffe066',
        alpha: 0,
        life: 0,
        maxLife: 0.9,
        scale: 1,
      })),
    );

    const flyOrbsRef = useRef<FlyingMultiplierOrb[]>([]);
    const animRef = useRef<AnimState>({ kind: 'IDLE' });
    const sequenceRef = useRef<SpinSequenceResult | null>(null);
    const callbacksRef = useRef<{
      onStepWin: (stepWin: number, cumulative: number, clusters: WinningCluster[]) => void;
      onMultiplierAdd: (runningSum: number, bombValue: number) => void;
      onFinalMultipliedWin: (baseWin: number, multSum: number, finalWin: number) => void;
      onSequenceComplete: () => void;
    } | null>(null);
    const colSoundPlayedRef = useRef<boolean[]>(Array(GRID_COLS).fill(false));
    const x1000FanfarePlayedRef = useRef<boolean>(false);
    const hideScattersRef = useRef<boolean>(false);
    const speedRef = useRef({ quickSpin, turboSpin, reducedMotion, batterySaver });
    const modeRef = useRef(mode);
    const sizeRef = useRef({ width: 360, height: 300, dpr: 1 });
    const rafRef = useRef<number | null>(null);
    const lastFrameRef = useRef<number>(0);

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
        const maxDpr = speedRef.current.batterySaver ? 1.5 : 2;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        sizeRef.current = { width: rect.width, height: rect.height, dpr };
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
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
      const maxCount = speedRef.current.batterySaver ? Math.ceil(count * 0.5) : count;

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

    const spawnPopup = (centerCol: number, centerRow: number, text: string, color = '#ffe878') => {
      const pool = popupPoolRef.current;
      const { width, height } = sizeRef.current;
      const cellW = width / GRID_COLS;
      const cellH = height / GRID_ROWS;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          p.active = true;
          p.x = Math.max(44, Math.min(width - 44, (centerCol + 0.5) * cellW));
          p.y = Math.max(22, (centerRow + 0.5) * cellH);
          p.vy = -38;
          p.text = text;
          p.color = color;
          p.alpha = 1;
          p.life = 0;
          p.maxLife = 0.88;
          p.scale = 0.6;
          return;
        }
      }
    };

    const clearPools = () => {
      for (const p of particlePoolRef.current) p.active = false;
      for (const pop of popupPoolRef.current) pop.active = false;
      flyOrbsRef.current = [];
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
        cb.onStepWin(0, last.cumulativeWinAfterStep, []);
      }
      cb.onSequenceComplete();
    };

    useImperativeHandle(ref, () => ({
      setStaticGrid(grid: Grid6x5) {
        spritesRef.current = gridToSprites(grid);
        hideScattersRef.current = false;
        clearPools();
        animRef.current = { kind: 'IDLE' };
        perfManager.setActiveAnimations(0);
      },
      setHideScatters(hidden: boolean) {
        hideScattersRef.current = hidden;
      },
      getScatterScreenRects(): ScatterOrigin[] {
        const canvas = canvasRef.current;
        if (!canvas) return [];
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return [];
        const cellW = rect.width / GRID_COLS;
        const cellH = rect.height / GRID_ROWS;
        const baseSize = Math.min(cellW, cellH) * SYMBOL_REGISTRY[CandySymbol.SCATTER].renderScale;
        const list: ScatterOrigin[] = [];
        for (const sp of spritesRef.current) {
          if (sp.cell.symbol === CandySymbol.SCATTER) {
            list.push({
              col: sp.col,
              row: Math.round(sp.targetRowY),
              x: rect.left + (sp.col + 0.5) * cellW,
              y: rect.top + (sp.targetRowY + 0.5) * cellH,
              size: baseSize,
            });
          }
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
        x1000FanfarePlayedRef.current = false;

        const now = performance.now();
        const scale = getTimingScale();
        const colStagger = 46 * scale;
        const dropDuration = 280 * scale;

        const nextSprites: RenderSprite[] = [];
        for (let col = 0; col < GRID_COLS; col++) {
          for (let row = 0; row < GRID_ROWS; row++) {
            const cell = result.initialGrid[col][row];
            if (!cell) continue;
            const rowDelay = (GRID_ROWS - 1 - row) * 16 * scale;
            const startY = row - GRID_ROWS - 1.25;
            nextSprites.push({
              id: cell.id,
              col,
              rowY: startY,
              startRowY: startY,
              targetRowY: row,
              startTime: now + col * colStagger + rowDelay,
              duration: dropDuration,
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

          // ─── STATE MACHINE UPDATE ────────────────────────────────
          if (anim.kind === 'DROPPING' && seq && cb) {
            let allLanded = true;
            const colLanded = Array(GRID_COLS).fill(true);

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
                    (sp) => sp.col <= col && sp.cell.symbol === CandySymbol.SCATTER,
                  ).length;
                  candyAudio.playScatterLand(seen);
                } else if (colBomb) {
                  candyAudio.playMultiplierLand(colBomb.cell.multiplierValue ?? 2);
                } else {
                  candyAudio.playColumnDrop(col);
                }
              }
            }

            if (allLanded) {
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
              cb.onStepWin(step.stepWin, step.cumulativeWinAfterStep, step.winningClusters);

              for (const cluster of step.winningClusters) {
                spawnPopup(
                  cluster.centerCol,
                  cluster.centerRow,
                  `+${formatCredits(cluster.payout)}`,
                  '#ffe878',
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
              else s.rowY = s.targetRowY;
            }

            if (allLanded) {
              candyAudio.playTumbleFall();
              const nextStepIdx = anim.stepIndex + 1;
              if (nextStepIdx < seq.steps.length) {
                perfManager.transitionTo(EngineState.CHECKING_WIN);
                animRef.current = { kind: 'HIGHLIGHTING', stepIndex: nextStepIdx, startTime: now };
              } else if (seq.baseTumbleWin > 0 && seq.activeBombs.length > 0) {
                perfManager.transitionTo(EngineState.COLLECTING_MULTIPLIERS);
                animRef.current = {
                  kind: 'MULT_FLY',
                  startTime: now,
                  nextBombIdx: 0,
                  runningSum: 0,
                  bombs: [...seq.activeBombs],
                };
              } else {
                animRef.current = { kind: 'SETTLE_PAUSE', startTime: now, duration: 220 * scale };
              }
            }
          } else if (anim.kind === 'MULT_FLY' && seq && cb) {
            const launchInterval = 290 * scale;
            const elapsed = now - anim.startTime;

            if (anim.nextBombIdx < anim.bombs.length && elapsed >= anim.nextBombIdx * launchInterval) {
              const bomb = anim.bombs[anim.nextBombIdx];
              const isLegendary = bomb.value === 1000;
              flyOrbsRef.current.push({
                startX: (bomb.col + 0.5) * cellW,
                startY: (bomb.row + 0.5) * cellH,
                targetX: width * 0.5,
                targetY: -10,
                value: bomb.value,
                progress: 0,
                duration: (isLegendary ? 0.56 : 0.4) * scale,
                arrived: false,
              });
              spawnBurstParticles(
                bomb.col,
                bomb.row,
                isLegendary ? '#fff07c' : '#ffd84d',
                isLegendary ? 26 : 12,
              );
              if (isLegendary) {
                candyAudio.playX1000Fanfare();
                spawnPopup(bomb.col, bomb.row, 'X1000!', '#fff59d');
              } else {
                candyAudio.playMultiplierBlast(bomb.value);
              }
              anim.nextBombIdx++;
            }

            let allArrived = anim.nextBombIdx >= anim.bombs.length;
            for (const orb of flyOrbsRef.current) {
              if (orb.arrived) continue;
              orb.progress = Math.min(1, orb.progress + dt / Math.max(0.12, orb.duration));
              if (orb.progress >= 1) {
                orb.arrived = true;
                anim.runningSum += orb.value;
                cb.onMultiplierAdd(anim.runningSum, orb.value);
                spawnPopup(2.5, 0.3, `+${orb.value}x`, '#ffe66d');
              } else {
                allArrived = false;
              }
            }

            if (allArrived && flyOrbsRef.current.every((o) => o.arrived)) {
              cb.onFinalMultipliedWin(
                seq.baseTumbleWin,
                seq.totalMultiplierSum,
                Math.max(0, seq.finalWin - seq.scatterWin),
              );
              animRef.current = { kind: 'SETTLE_PAUSE', startTime: now, duration: 520 * scale };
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
            pop.vy *= 0.94;
            pop.scale = t < 0.18 ? 0.6 + (t / 0.18) * 0.48 : 1.08 - Math.min(0.08, (t - 0.18) * 0.25);
            pop.alpha = t > 0.62 ? 1 - (t - 0.62) / 0.38 : 1;
          }

          // ─── DRAW ────────────────────────────────────────────────
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);

          // Deep royal amethyst-glass board backing so every 3D glossy fruit pops cleanly!
          const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
          if (modeRef.current === GameMode.FREE_SPINS) {
            bgGrad.addColorStop(0, 'rgba(34, 6, 74, 0.86)');
            bgGrad.addColorStop(0.5, 'rgba(54, 10, 96, 0.82)');
            bgGrad.addColorStop(1, 'rgba(26, 4, 58, 0.88)');
          } else {
            bgGrad.addColorStop(0, 'rgba(26, 4, 54, 0.88)');
            bgGrad.addColorStop(0.5, 'rgba(42, 8, 78, 0.84)');
            bgGrad.addColorStop(1, 'rgba(22, 3, 46, 0.90)');
          }
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, width, height);

          // Refined gold hairline grid separators
          ctx.fillStyle = 'rgba(255, 214, 102, 0.14)';
          for (let col = 1; col < GRID_COLS; col++) {
            ctx.fillRect(col * cellW - 0.5, 0, 1, height);
          }
          ctx.fillStyle = 'rgba(255, 214, 102, 0.08)';
          for (let row = 1; row < GRID_ROWS; row++) {
            ctx.fillRect(0, row * cellH - 0.5, width, 1);
          }

          // Winning radial golden halos
          for (const s of spritesRef.current) {
            if (!s.isWinning || s.popping) continue;
            const cx = (s.col + 0.5) * cellW;
            const cy = (s.rowY + 0.5) * cellH;
            const radius = Math.max(cellW, cellH) * 0.54;
            const halo = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
            halo.addColorStop(0, `rgba(255, 244, 168, ${0.85 * s.glowIntensity})`);
            halo.addColorStop(0.55, `rgba(232, 62, 188, ${0.42 * s.glowIntensity})`);
            halo.addColorStop(1, 'rgba(232, 62, 188, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Draw regular symbols underneath special Scatters & Multipliers
          const drawSprite = (s: RenderSprite) => {
            if (s.rowY < -1.35 || s.alpha <= 0.01) return;
            if (hideScattersRef.current && s.cell.symbol === CandySymbol.SCATTER) return;
            const meta = SYMBOL_REGISTRY[s.cell.symbol];
            let imgSrc = meta.asset;
            let isLegendary = false;
            const isBomb = s.cell.symbol === CandySymbol.MULTIPLIER && !!s.cell.multiplierValue;

            if (isBomb && s.cell.multiplierValue) {
              const resolved = resolveMultiplierAsset(s.cell.multiplierValue);
              imgSrc = resolved.src;
              isLegendary = resolved.isLegendary;
            }

            const img = imagesRef.current.get(imgSrc);
            const cx = (s.col + 0.5) * cellW;
            const cy = (s.rowY + 0.5) * cellH;
            const baseSize = Math.min(cellW, cellH) * meta.renderScale * (isLegendary ? 1.08 : 1);

            let extraScale = 1;
            if (!speedRef.current.reducedMotion) {
              if (isLegendary) {
                extraScale = 1 + Math.sin(now * 0.0085 + s.id) * 0.065;
              } else if (isBomb) {
                extraScale = 1 + Math.sin(now * 0.006 + s.id) * 0.038;
              } else if (s.cell.symbol === CandySymbol.SCATTER) {
                extraScale = 1 + Math.sin(now * 0.004 + s.id) * 0.028;
              }
            }

            const size = baseSize * s.scale * extraScale;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.globalAlpha = s.dimmed ? s.alpha * 0.45 : s.alpha;

            // Lightweight golden halo behind official multiplier bombs (legendary pulse for X1000)
            if (isBomb && !speedRef.current.batterySaver) {
              const pulse = speedRef.current.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(now * (isLegendary ? 0.009 : 0.005) + s.id);
              const r = size * (isLegendary ? 0.72 : 0.54);
              const aura = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
              if (isLegendary) {
                aura.addColorStop(0, `rgba(255, 245, 160, ${0.72 * pulse})`);
                aura.addColorStop(0.5, `rgba(255, 196, 20, ${0.4 * pulse})`);
                aura.addColorStop(1, 'rgba(255, 168, 0, 0)');
              } else {
                aura.addColorStop(0, `rgba(255, 232, 130, ${0.28 * pulse})`);
                aura.addColorStop(1, 'rgba(255, 190, 60, 0)');
              }
              ctx.fillStyle = aura;
              ctx.beginPath();
              ctx.arc(0, 0, r, 0, Math.PI * 2);
              ctx.fill();
            }

            if (img && img.complete && img.naturalWidth > 0) {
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
            glow.addColorStop(0.45, isLeg ? '#ffe959' : '#ffdf4d');
            glow.addColorStop(1, isLeg ? 'rgba(255, 168, 0, 0)' : 'rgba(255, 76, 180, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, glowR, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = `700 ${Math.round(Math.max(16, cellW * (isLeg ? 0.4 : 0.34)))}px Fredoka, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 4;
            ctx.strokeStyle = isLeg ? '#6b2900' : '#3b043e';
            ctx.strokeText(`${orb.value}x`, 0, 0);
            ctx.fillStyle = isLeg ? '#fff9c4' : '#fff59d';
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

          // Draw pooled popups
          for (let i = 0; i < popPool.length; i++) {
            const pop = popPool[i];
            if (!pop.active) continue;
            ctx.save();
            ctx.globalAlpha = Math.max(0, pop.alpha);
            ctx.translate(pop.x, pop.y);
            ctx.scale(pop.scale, pop.scale);
            const fs = Math.max(16, Math.round(cellW * 0.32));
            ctx.font = `700 ${fs}px Fredoka, Nunito, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 5;
            ctx.strokeStyle = 'rgba(42, 0, 56, 0.94)';
            ctx.strokeText(pop.text, 0, 0);
            ctx.fillStyle = pop.color;
            ctx.fillText(pop.text, 0, 0);
            ctx.restore();
          }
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
