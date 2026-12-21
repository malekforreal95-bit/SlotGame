/**
 * PaylineEngine — 25 predefined paylines across the 5x3 grid,
 * accurate left-to-right detection with WILD substitution,
 * and scatter/bonus counting anywhere on the 15 visible positions.
 */
import { GridPosition, LineWin, ReelGrid, ScatterWin, SymbolId } from './types';
import { PaytableManager, BONUS_TRIGGER_MIN_COUNT } from './PaytableManager';
import { SymbolManager } from './SymbolManager';

/** Each entry lists the row index (0=top, 1=mid, 2=bottom) for reels 0,1,2,3,4. */
export const PAYLINES: readonly (readonly [number, number, number, number, number])[] = [
  [1, 1, 1, 1, 1], // 1. Center horizontal
  [0, 0, 0, 0, 0], // 2. Top horizontal
  [2, 2, 2, 2, 2], // 3. Bottom horizontal
  [0, 1, 2, 1, 0], // 4. V shape
  [2, 1, 0, 1, 2], // 5. Inverted V
  [0, 0, 1, 2, 2], // 6. Descending ramp
  [2, 2, 1, 0, 0], // 7. Ascending ramp
  [1, 0, 0, 0, 1], // 8. Top bridge
  [1, 2, 2, 2, 1], // 9. Bottom bridge
  [0, 1, 1, 1, 0], // 10. Shallow V
  [2, 1, 1, 1, 2], // 11. Shallow inverted V
  [1, 0, 1, 2, 1], // 12. Wave up-down
  [1, 2, 1, 0, 1], // 13. Wave down-up
  [0, 1, 0, 1, 0], // 14. Zigzag top
  [2, 1, 2, 1, 2], // 15. Zigzag bottom
  [1, 1, 0, 1, 1], // 16. Center peak
  [1, 1, 2, 1, 1], // 17. Center dip
  [0, 0, 2, 0, 0], // 18. Deep top dip
  [2, 2, 0, 2, 2], // 19. High bottom peak
  [0, 2, 2, 2, 0], // 20. Deep trough
  [2, 0, 0, 0, 2], // 21. High arch
  [0, 2, 0, 2, 0], // 22. Sharp zigzag top
  [2, 0, 2, 0, 2], // 23. Sharp zigzag bottom
  [1, 0, 2, 0, 1], // 24. Diamond upper
  [1, 2, 0, 2, 1], // 25. Diamond lower
];

export const PAYLINE_COLORS: readonly string[] = [
  '#facc15', '#f43f5e', '#38bdf8', '#a855f7', '#fb923c',
  '#4ade80', '#e879f9', '#fbbf24', '#22d3ee', '#f87171',
  '#c084fc', '#34d399', '#f472b6', '#60a5fa', '#fcd34d',
  '#a3e635', '#fb7185', '#818cf8', '#2dd4bf', '#fdba74',
  '#f0abfc', '#fde047', '#67e8f9', '#fda4af', '#86efac',
];

export class PaylineEngine {
  constructor(
    private readonly symbolManager: SymbolManager,
    private readonly paytableManager: PaytableManager,
  ) {}

  public getPaylines(): readonly (readonly [number, number, number, number, number])[] {
    return PAYLINES;
  }

  public evaluateLines(grid: ReelGrid, totalBet: number): LineWin[] {
    const wins: LineWin[] = [];

    for (let paylineIndex = 0; paylineIndex < PAYLINES.length; paylineIndex++) {
      const pattern = PAYLINES[paylineIndex];
      const lineSymbols: SymbolId[] = [
        grid[0][pattern[0]],
        grid[1][pattern[1]],
        grid[2][pattern[2]],
        grid[3][pattern[3]],
        grid[4][pattern[4]],
      ];

      // Determine candidate line win using best of:
      // 1) Pure WILD sequence from reel 0
      // 2) First regular symbol on the line with leading/interspersed WILDs
      const firstNonWild = lineSymbols.find((s) => this.symbolManager.isRegular(s));

      // Count pure leading wilds
      let wildCount = 0;
      for (let r = 0; r < 5; r++) {
        if (this.symbolManager.isWild(lineSymbols[r])) {
          wildCount++;
        } else {
          break;
        }
      }
      const pureWildPayout = wildCount >= 3
        ? this.paytableManager.getLinePayout(SymbolId.WILD, wildCount, totalBet)
        : 0;

      // Count matching regular symbol with wild substitution (if first symbol isn't a scatter/bonus trigger)
      let regularCount = 0;
      let regularPayout = 0;
      let regularSymbol: SymbolId | null = null;

      if (firstNonWild && !this.symbolManager.isBonusTrigger(lineSymbols[0])) {
        // Only substitute if every symbol before firstNonWild is WILD
        let validPrefix = true;
        for (let r = 0; r < 5; r++) {
          const sym = lineSymbols[r];
          if (sym === firstNonWild) {
            break;
          }
          if (!this.symbolManager.isWild(sym)) {
            validPrefix = false;
            break;
          }
        }

        if (validPrefix) {
          regularSymbol = firstNonWild;
          for (let r = 0; r < 5; r++) {
            const sym = lineSymbols[r];
            if (sym === firstNonWild || this.symbolManager.isWild(sym)) {
              regularCount++;
            } else {
              break;
            }
          }
          if (regularCount >= 3) {
            regularPayout = this.paytableManager.getLinePayout(firstNonWild, regularCount, totalBet);
          }
        }
      }

      // Pay strictly the single highest winning interpretation for this payline (no duplicate payout)
      if (pureWildPayout > 0 && pureWildPayout >= regularPayout) {
        const positions: GridPosition[] = [];
        for (let r = 0; r < wildCount; r++) {
          positions.push({ reel: r, row: pattern[r] });
        }
        wins.push({
          paylineIndex,
          paylineNumber: paylineIndex + 1,
          symbolId: SymbolId.WILD,
          matchCount: wildCount,
          positions,
          basePayout: pureWildPayout,
          isWildOnly: true,
        });
      } else if (regularPayout > 0 && regularSymbol) {
        const positions: GridPosition[] = [];
        for (let r = 0; r < regularCount; r++) {
          positions.push({ reel: r, row: pattern[r] });
        }
        wins.push({
          paylineIndex,
          paylineNumber: paylineIndex + 1,
          symbolId: regularSymbol,
          matchCount: regularCount,
          positions,
          basePayout: regularPayout,
          isWildOnly: false,
        });
      }
    }

    return wins;
  }

  public evaluateScatters(grid: ReelGrid, totalBet: number): ScatterWin {
    const scatterPositions: GridPosition[] = [];
    const bonusPositions: GridPosition[] = [];

    for (let reel = 0; reel < 5; reel++) {
      for (let row = 0; row < 3; row++) {
        const sym = grid[reel][row];
        if (this.symbolManager.isScatter(sym)) {
          scatterPositions.push({ reel, row });
        } else if (sym === SymbolId.BONUS) {
          bonusPositions.push({ reel, row });
        }
      }
    }

    const triggerPositions = [...scatterPositions, ...bonusPositions];
    const totalTriggerCount = triggerPositions.length;
    const basePayout = this.paytableManager.getScatterPayout(scatterPositions.length, totalBet);

    return {
      scatterCount: scatterPositions.length,
      bonusCount: bonusPositions.length,
      totalTriggerCount,
      scatterPositions,
      bonusPositions,
      triggerPositions,
      basePayout,
      triggersBonus: totalTriggerCount >= BONUS_TRIGGER_MIN_COUNT,
    };
  }
}
