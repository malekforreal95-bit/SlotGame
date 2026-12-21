/**
 * ReelController — Generates the 5x3 symbol grid independently from animations
 * using the injected unbiased RNG, and manages staggered reel-stop timing.
 */
import { ReelGrid, SymbolId } from './types';
import { RandomSource, selectWeighted } from './RngEngine';
import { SymbolManager } from './SymbolManager';

export interface ReelStopSchedule {
  startDelayMs: number;
  stopTimesMs: [number, number, number, number, number];
  totalDurationMs: number;
}

export class ReelController {
  constructor(private readonly symbolManager: SymbolManager) {}

  /**
   * Generates a complete 5x3 grid from the virtual weighted reel distributions.
   * Each visible cell is drawn independently using the unbiased Web Crypto RNG.
   */
  public generateGrid(rng: RandomSource, isFreeSpin: boolean): ReelGrid {
    const weights = this.symbolManager.getReelWeights(isFreeSpin);
    const draw = (): SymbolId => selectWeighted(weights, rng).symbol;

    return [
      [draw(), draw(), draw()],
      [draw(), draw(), draw()],
      [draw(), draw(), draw()],
      [draw(), draw(), draw()],
      [draw(), draw(), draw()],
    ];
  }

  public getStopSchedule(turbo: boolean, hasBonusTease: boolean): ReelStopSchedule {
    if (turbo) {
      return {
        startDelayMs: 60,
        stopTimesMs: [210, 270, 330, 390, 450],
        totalDurationMs: 490,
      };
    }
    const teaseExtra = hasBonusTease ? 320 : 0;
    return {
      startDelayMs: 80,
      stopTimesMs: [640, 880, 1120, 1360 + teaseExtra * 0.5, 1620 + teaseExtra],
      totalDurationMs: 1700 + teaseExtra,
    };
  }
}
