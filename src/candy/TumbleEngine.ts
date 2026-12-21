import { pickWeighted, randomInt, RngSource } from './Rng';
import {
  getClusterPayout,
  getScatterPayout,
  getSymbolWeights,
  roundCredits,
} from './SymbolRegistry';
import { MultiplierEngine } from './MultiplierEngine';
import {
  CandySymbol,
  CellCoord,
  FREE_SPINS_AWARDED,
  FREE_SPINS_RETRIGGER_AWARDED,
  GameMode,
  GravityMove,
  Grid6x5,
  GridCell,
  GRID_COLS,
  GRID_ROWS,
  MAX_TUMBLE_STEPS,
  MAX_WIN_MULTIPLIER,
  MIN_CLUSTER_COUNT,
  REGULAR_SYMBOLS,
  SCATTER_RETRIGGER_COUNT,
  SCATTER_TRIGGER_COUNT,
  SpinSequenceResult,
  TumbleStep,
  WinningCluster,
  WinTier,
} from './types';

let nextCellUid = 1;
export function resetCellUidCounterForTests(): void {
  nextCellUid = 1;
}

export function cloneGrid(grid: Grid6x5): Grid6x5 {
  const out: Grid6x5 = [];
  for (let col = 0; col < GRID_COLS; col++) {
    const colCopy: (GridCell | null)[] = [];
    for (let row = 0; row < GRID_ROWS; row++) {
      const c = grid[col][row];
      colCopy.push(c ? { ...c } : null);
    }
    out.push(colCopy);
  }
  return out;
}

export function countSymbolOnGrid(grid: Grid6x5, symbol: CandySymbol): number {
  let count = 0;
  for (let col = 0; col < GRID_COLS; col++) {
    for (let row = 0; row < GRID_ROWS; row++) {
      if (grid[col][row]?.symbol === symbol) count++;
    }
  }
  return count;
}

export function classifyWinTier(winAmount: number, baseBet: number): WinTier {
  if (baseBet <= 0 || winAmount <= 0) return WinTier.NONE;
  const ratio = winAmount / baseBet;
  if (ratio >= 100) return WinTier.SUPER;
  if (ratio >= 30) return WinTier.MEGA;
  if (ratio >= 15) return WinTier.BIG;
  return WinTier.NONE;
}

export type WinCelebrationLabel = 'BIG WIN' | 'MEGA WIN' | 'EPIC WIN' | 'SUPER MEGA WIN';

export function classifyCelebrationLabel(winAmount: number, baseBet: number): WinCelebrationLabel {
  if (baseBet <= 0 || winAmount <= 0) return 'BIG WIN';
  const ratio = winAmount / baseBet;
  if (ratio >= 100) return 'SUPER MEGA WIN';
  if (ratio >= 50) return 'EPIC WIN';
  if (ratio >= 30) return 'MEGA WIN';
  return 'BIG WIN';
}

export interface ResolveSpinParams {
  spinId: string;
  mode: GameMode;
  baseBet: number;
  effectiveBet: number;
  doubleChance: boolean;
  isBuyFeature?: boolean;
  rng: RngSource;
  multiplierEngine?: MultiplierEngine;
  /** Optional preset initial grid for deterministic unit tests */
  presetInitialGrid?: Grid6x5;
  /** Optional cap on active multiplier bombs on board at once (default 5) */
  maxBombsOnGrid?: number;
  /** Optional cap on scatters spawned naturally on initial grid (default 6) */
  maxScattersOnGrid?: number;
}

export class TumbleEngine {
  private readonly multiplierEngine: MultiplierEngine;

  constructor(multiplierEngine: MultiplierEngine = new MultiplierEngine()) {
    this.multiplierEngine = multiplierEngine;
  }

  private createCell(
    symbol: CandySymbol,
    rng: RngSource,
  ): GridCell {
    const cell: GridCell = { id: nextCellUid++, symbol };
    if (symbol === CandySymbol.MULTIPLIER) {
      cell.multiplierValue = this.multiplierEngine.rollMultiplierValue(rng);
    }
    return cell;
  }

  private rollSymbol(
    mode: GameMode,
    doubleChance: boolean,
    rng: RngSource,
    currentScatters: number,
    currentBombs: number,
    maxScatters: number,
    maxBombs: number,
    allowBombs: boolean,
  ): CandySymbol {
    const rawWeights = getSymbolWeights(mode, doubleChance, allowBombs && currentBombs < maxBombs);
    const filtered = rawWeights.filter((w) => {
      if (w.value === CandySymbol.SCATTER && currentScatters >= maxScatters) return false;
      if (w.value === CandySymbol.MULTIPLIER && (!allowBombs || currentBombs >= maxBombs)) return false;
      return true;
    });
    return pickWeighted(filtered, rng);
  }

  generateInitialGrid(
    mode: GameMode,
    doubleChance: boolean,
    rng: RngSource,
    isBuyFeature = false,
    maxScatters = 6,
    maxBombs = 5,
  ): Grid6x5 {
    const grid: Grid6x5 = Array.from({ length: GRID_COLS }, () => Array<GridCell | null>(GRID_ROWS).fill(null));
    let scatters = 0;
    let bombs = 0;

    // Limit to at most 1 scatter per column in natural play for clean visual distribution
    for (let col = 0; col < GRID_COLS; col++) {
      let colHasScatter = false;
      for (let row = 0; row < GRID_ROWS; row++) {
        let symbol = this.rollSymbol(
          mode,
          doubleChance,
          rng,
          colHasScatter ? maxScatters : scatters,
          bombs,
          maxScatters,
          maxBombs,
          mode === GameMode.FREE_SPINS,
        );
        if (symbol === CandySymbol.SCATTER) {
          scatters++;
          colHasScatter = true;
        } else if (symbol === CandySymbol.MULTIPLIER) {
          bombs++;
        }
        grid[col][row] = this.createCell(symbol, rng);
      }
    }

    // Buy Feature guarantees 4+ Lollipop Scatters placed across distinct columns
    if (isBuyFeature && scatters < SCATTER_TRIGGER_COUNT) {
      const targetScatters = SCATTER_TRIGGER_COUNT + (rng.next() < 0.14 ? 1 : 0) + (rng.next() < 0.03 ? 1 : 0);
      const colsWithoutScatter: number[] = [];
      for (let col = 0; col < GRID_COLS; col++) {
        let has = false;
        for (let row = 0; row < GRID_ROWS; row++) {
          if (grid[col][row]?.symbol === CandySymbol.SCATTER) has = true;
        }
        if (!has) colsWithoutScatter.push(col);
      }
      while (scatters < Math.min(targetScatters, GRID_COLS) && colsWithoutScatter.length > 0) {
        const pickIdx = randomInt(0, colsWithoutScatter.length - 1, rng);
        const col = colsWithoutScatter.splice(pickIdx, 1)[0];
        const row = randomInt(0, GRID_ROWS - 1, rng);
        grid[col][row] = this.createCell(CandySymbol.SCATTER, rng);
        scatters++;
      }
    }

    return grid;
  }

  evaluateClusters(grid: Grid6x5, baseBet: number): {
    winningClusters: WinningCluster[];
    winningCells: CellCoord[];
    stepWin: number;
  } {
    const bySymbol = new Map<CandySymbol, CellCoord[]>();
    for (const sym of REGULAR_SYMBOLS) {
      bySymbol.set(sym, []);
    }

    for (let col = 0; col < GRID_COLS; col++) {
      for (let row = 0; row < GRID_ROWS; row++) {
        const cell = grid[col][row];
        if (!cell) continue;
        const list = bySymbol.get(cell.symbol);
        if (list) {
          list.push({ col, row });
        }
      }
    }

    const winningClusters: WinningCluster[] = [];
    const winningCells: CellCoord[] = [];
    let stepWin = 0;

    for (const sym of REGULAR_SYMBOLS) {
      const coords = bySymbol.get(sym)!;
      if (coords.length >= MIN_CLUSTER_COUNT) {
        const payout = getClusterPayout(sym, coords.length, baseBet);
        if (payout > 0) {
          let sumCol = 0;
          let sumRow = 0;
          for (const c of coords) {
            sumCol += c.col;
            sumRow += c.row;
            winningCells.push(c);
          }
          winningClusters.push({
            symbol: sym,
            count: coords.length,
            payout,
            cells: coords,
            centerCol: sumCol / coords.length,
            centerRow: sumRow / coords.length,
          });
          stepWin = roundCredits(stepWin + payout);
        }
      }
    }

    return { winningClusters, winningCells, stepWin };
  }

  applyGravityAndRefill(
    grid: Grid6x5,
    winningCells: CellCoord[],
    mode: GameMode,
    doubleChance: boolean,
    rng: RngSource,
    maxScatters = 6,
    maxBombs = 5,
  ): { nextGrid: Grid6x5; moves: GravityMove[] } {
    const removeSet = new Set<string>();
    for (const c of winningCells) {
      removeSet.add(`${c.col}:${c.row}`);
    }

    let currentScatters = countSymbolOnGrid(grid, CandySymbol.SCATTER);
    let currentBombs = countSymbolOnGrid(grid, CandySymbol.MULTIPLIER);

    const nextGrid: Grid6x5 = Array.from({ length: GRID_COLS }, () => Array<GridCell | null>(GRID_ROWS).fill(null));
    const moves: GravityMove[] = [];

    for (let col = 0; col < GRID_COLS; col++) {
      // Collect surviving cells bottom-to-top (Scatters & Multiplier Bombs are sticky & always survive)
      const survivors: Array<{ fromRow: number; cell: GridCell }> = [];
      for (let row = GRID_ROWS - 1; row >= 0; row--) {
        const cell = grid[col][row];
        if (!cell) continue;
        const isRemoved =
          removeSet.has(`${col}:${row}`) &&
          cell.symbol !== CandySymbol.SCATTER &&
          cell.symbol !== CandySymbol.MULTIPLIER;
        if (!isRemoved) {
          survivors.push({ fromRow: row, cell: { ...cell } });
        }
      }

      // Place surviving cells packed at bottom
      let writeRow = GRID_ROWS - 1;
      for (const s of survivors) {
        nextGrid[col][writeRow] = s.cell;
        moves.push({
          id: s.cell.id,
          col,
          fromRow: s.fromRow,
          toRow: writeRow,
          cell: s.cell,
          isNew: false,
        });
        writeRow--;
      }

      // Refill empty top slots with newly dropped symbols
      const newCount = writeRow + 1;
      for (let i = 0; i < newCount; i++) {
        const toRow = writeRow - i;
        const fromRow = -1 - i; // Stagger cleanly above top border
        const symbol = this.rollSymbol(
          mode,
          doubleChance,
          rng,
          currentScatters,
          currentBombs,
          maxScatters,
          maxBombs,
          mode === GameMode.FREE_SPINS,
        );
        if (symbol === CandySymbol.SCATTER) currentScatters++;
        if (symbol === CandySymbol.MULTIPLIER) currentBombs++;
        const cell = this.createCell(symbol, rng);
        nextGrid[col][toRow] = cell;
        moves.push({
          id: cell.id,
          col,
          fromRow,
          toRow,
          cell,
          isNew: true,
        });
      }
    }

    return { nextGrid, moves };
  }

  resolveSpin(params: ResolveSpinParams): SpinSequenceResult {
    const {
      spinId,
      mode,
      baseBet,
      effectiveBet,
      doubleChance,
      isBuyFeature = false,
      rng,
      presetInitialGrid,
      maxBombsOnGrid = 5,
      maxScattersOnGrid = 6,
    } = params;

    const initialGrid = presetInitialGrid
      ? cloneGrid(presetInitialGrid)
      : this.generateInitialGrid(mode, doubleChance, rng, isBuyFeature, maxScattersOnGrid, maxBombsOnGrid);

    const steps: TumbleStep[] = [];
    let currentGrid = cloneGrid(initialGrid);
    let baseTumbleWin = 0;

    for (let stepIndex = 0; stepIndex < MAX_TUMBLE_STEPS; stepIndex++) {
      const { winningClusters, winningCells, stepWin } = this.evaluateClusters(currentGrid, baseBet);
      if (winningClusters.length === 0) {
        break;
      }
      baseTumbleWin = roundCredits(baseTumbleWin + stepWin);
      const { nextGrid, moves } = this.applyGravityAndRefill(
        currentGrid,
        winningCells,
        mode,
        doubleChance,
        rng,
        maxScattersOnGrid,
        maxBombsOnGrid,
      );
      steps.push({
        stepIndex,
        gridBefore: cloneGrid(currentGrid),
        winningClusters,
        winningCells,
        stepWin,
        cumulativeWinAfterStep: baseTumbleWin,
        moves,
        gridAfter: cloneGrid(nextGrid),
      });
      currentGrid = nextGrid;
    }

    const finalGrid = cloneGrid(currentGrid);
    const scatterCount = countSymbolOnGrid(finalGrid, CandySymbol.SCATTER);
    const scatterWin = getScatterPayout(scatterCount, baseBet);

    const triggeredFreeSpins = mode === GameMode.BASE && scatterCount >= SCATTER_TRIGGER_COUNT;
    const retriggeredFreeSpins = mode === GameMode.FREE_SPINS && scatterCount >= SCATTER_RETRIGGER_COUNT;
    const awardedFreeSpins = triggeredFreeSpins
      ? FREE_SPINS_AWARDED
      : retriggeredFreeSpins
        ? FREE_SPINS_RETRIGGER_AWARDED
        : 0;

    const activeBombs = this.multiplierEngine.collectActiveBombs(finalGrid);
    const { totalMultiplierSum, multipliedWin } = this.multiplierEngine.applyToTumbleWin(baseTumbleWin, activeBombs);

    let finalWin = roundCredits(multipliedWin + scatterWin);
    const maxAllowedWin = roundCredits(baseBet * MAX_WIN_MULTIPLIER);
    let cappedAtMaxWin = false;
    if (finalWin > maxAllowedWin) {
      finalWin = maxAllowedWin;
      cappedAtMaxWin = true;
    }

    return {
      spinId,
      mode,
      baseBet,
      effectiveBet,
      doubleChance,
      isBuyFeature,
      initialGrid,
      steps,
      finalGrid,
      scatterCount,
      scatterWin,
      triggeredFreeSpins,
      retriggeredFreeSpins,
      awardedFreeSpins,
      baseTumbleWin,
      activeBombs,
      totalMultiplierSum,
      finalWin,
      cappedAtMaxWin,
      winTier: classifyWinTier(finalWin, baseBet),
    };
  }
}
