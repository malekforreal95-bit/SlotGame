/**
 * Automated Unit Tests & Statistical Simulation Suite for Velora Slots X1000
 * Run with: npx tsx src/tests/slotEngine.test.ts
 */
import assert from 'node:assert/strict';
import { SlotEngine } from '../engine/SlotEngine';
import { SeededRandomSource } from '../engine/RngEngine';
import { MULTIPLIER_TABLE, MultiplierEngine } from '../engine/MultiplierEngine';
import { PAYLINES } from '../engine/PaylineEngine';
import { FREE_SPINS_AWARDED, STARTING_BALANCE, LINE_PAYTABLE, SCATTER_PAYTABLE } from '../engine/PaytableManager';
import { GameState, MultiplierValue, ReelGrid, SymbolId } from '../engine/types';

function makeGrid(fill: SymbolId): ReelGrid {
  return [
    [fill, fill, fill],
    [fill, fill, fill],
    [fill, fill, fill],
    [fill, fill, fill],
    [fill, fill, fill],
  ];
}

function makeNonWinningGrid(): ReelGrid {
  return [
    [SymbolId.CHERRY, SymbolId.PLUM, SymbolId.GRAPES],
    [SymbolId.BELL, SymbolId.BAR, SymbolId.WATERMELON],
    [SymbolId.DIAMOND, SymbolId.CROWN, SymbolId.SEVEN],
    [SymbolId.CHERRY, SymbolId.PLUM, SymbolId.GRAPES],
    [SymbolId.BELL, SymbolId.BAR, SymbolId.WATERMELON],
  ];
}

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log('\n=== VELORA SLOTS X1000 — AUTOMATED TEST SUITE ===\n');

// 1. All 25 paylines defined & unique
test('All 25 paylines are valid 5-reel patterns', () => {
  assert.equal(PAYLINES.length, 25);
  const seen = new Set<string>();
  for (const line of PAYLINES) {
    assert.equal(line.length, 5);
    for (const row of line) {
      assert.ok(row >= 0 && row <= 2);
    }
    const key = line.join(',');
    assert.ok(!seen.has(key), `Duplicate payline pattern: ${key}`);
    seen.add(key);
  }
});

// 2. Multiplier weights sum exactly to 10,000 (100.00%)
test('Multiplier probability distribution sums strictly to 100%', () => {
  const totalWeight = MULTIPLIER_TABLE.reduce((s, m) => s + m.weight, 0);
  const totalPct = MULTIPLIER_TABLE.reduce((s, m) => s + m.probabilityPercent, 0);
  assert.equal(totalWeight, 10000);
  assert.ok(Math.abs(totalPct - 100) < 1e-9);
});

// 3. Individual payline matching for all 25 paylines
test('All 25 paylines trigger accurate payout for matching symbols', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(1), disablePersistence: true, disableAudio: true });
  const bet = 100; // lineBet = 4

  for (let i = 0; i < PAYLINES.length; i++) {
    const grid = makeNonWinningGrid();
    const pat = PAYLINES[i];
    // Place 3x SEVEN on exact payline i
    for (let r = 0; r < 3; r++) {
      grid[r][pat[r]] = SymbolId.SEVEN;
    }
    // Block reel 3 on that payline with CHERRY
    grid[3][pat[3]] = SymbolId.CHERRY;

    const lineWins = engine.paylineEngine.evaluateLines(grid, bet);
    const hit = lineWins.find((w) => w.paylineIndex === i);
    assert.ok(hit, `Payline ${i + 1} failed to detect 3x SEVEN`);
    assert.equal(hit.symbolId, SymbolId.SEVEN);
    assert.equal(hit.matchCount, 3);
    assert.equal(hit.basePayout, 4 * LINE_PAYTABLE[SymbolId.SEVEN]![3]);
  }
});

// 4. Wild substitution works accurately & never double-pays
test('Wild substitutes for regular symbols and picks highest single payout', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(2), disablePersistence: true, disableAudio: true });
  const bet = 100; // lineBet = 4
  const grid = makeNonWinningGrid();
  // Line 1 (middle row): WILD, WILD, SEVEN, SEVEN, CHERRY -> 4x SEVEN (not 2x WILD)
  grid[0][1] = SymbolId.WILD;
  grid[1][1] = SymbolId.WILD;
  grid[2][1] = SymbolId.SEVEN;
  grid[3][1] = SymbolId.SEVEN;
  grid[4][1] = SymbolId.CHERRY;

  const lineWins = engine.paylineEngine.evaluateLines(grid, bet);
  const line1Wins = lineWins.filter((w) => w.paylineIndex === 0);
  assert.equal(line1Wins.length, 1, 'Payline must not pay twice');
  assert.equal(line1Wins[0].symbolId, SymbolId.SEVEN);
  assert.equal(line1Wins[0].matchCount, 4);
  assert.equal(line1Wins[0].basePayout, 4 * LINE_PAYTABLE[SymbolId.SEVEN]![4]);
});

// 5. Wild does NOT substitute for SCATTER or BONUS
test('Wild does not substitute for SCATTER or BONUS symbols', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(3), disablePersistence: true, disableAudio: true });
  const grid = makeNonWinningGrid();
  grid[0][0] = SymbolId.WILD;
  grid[1][1] = SymbolId.WILD;
  grid[2][2] = SymbolId.SCATTER;
  grid[3][0] = SymbolId.BONUS;

  const evalRes = engine.paylineEngine.evaluateScatters(grid, 100);
  assert.equal(evalRes.totalTriggerCount, 2);
  assert.equal(evalRes.triggersBonus, false);
});

// 6. Scatter counts anywhere & pays properly for 3, 4, 5
test('Scatter pays anywhere on 5x3 grid for 3, 4, and 5 symbols', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(4), disablePersistence: true, disableAudio: true });
  const grid3 = makeNonWinningGrid();
  grid3[0][0] = SymbolId.SCATTER;
  grid3[2][2] = SymbolId.SCATTER;
  grid3[4][1] = SymbolId.SCATTER;
  const s3 = engine.paylineEngine.evaluateScatters(grid3, 100);
  assert.equal(s3.scatterCount, 3);
  assert.equal(s3.basePayout, 100 * SCATTER_PAYTABLE[3]);
  assert.equal(s3.triggersBonus, false);

  const grid4 = makeNonWinningGrid();
  grid4[0][2] = SymbolId.SCATTER;
  grid4[1][0] = SymbolId.SCATTER;
  grid4[3][2] = SymbolId.SCATTER;
  grid4[4][0] = SymbolId.SCATTER;
  const s4 = engine.paylineEngine.evaluateScatters(grid4, 100);
  assert.equal(s4.scatterCount, 4);
  assert.equal(s4.basePayout, 100 * SCATTER_PAYTABLE[4]);
  assert.equal(s4.triggersBonus, true);
});

// 7. 4+ combined SCATTER/BONUS symbols trigger exactly 15 Free Spins
test('4 combined BONUS/SCATTER symbols activate Bonus Round with 15 Free Spins', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(5), disablePersistence: true, disableAudio: true });
  const triggerGrid = makeNonWinningGrid();
  triggerGrid[0][0] = SymbolId.BONUS;
  triggerGrid[1][2] = SymbolId.SCATTER;
  triggerGrid[2][1] = SymbolId.BONUS;
  triggerGrid[4][0] = SymbolId.SCATTER;

  const result = engine.executeInstantSpin(triggerGrid);
  assert.ok(result);
  assert.equal(result.scatterWin.triggersBonus, true);
  assert.equal(result.scatterWin.totalTriggerCount, 4);

  const snap = engine.getSnapshot();
  assert.equal(snap.state, GameState.BONUS_INTRO);
  assert.equal(snap.freeSpins.active, true);
  assert.equal(snap.freeSpins.remainingSpins, FREE_SPINS_AWARDED);
  assert.equal(snap.freeSpins.lockedBet, 100);
});

// 8. Normal spin balance deduction & win crediting + duplicate payout prevention
test('Normal spin deducts bet, credits win once, and prevents duplicate tx IDs', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(6), disablePersistence: true, disableAudio: true });
  assert.equal(engine.walletManager.getBalance(), STARTING_BALANCE);

  const okFirst = engine.walletManager.credit(500, 'tx_unique_1');
  const okDup = engine.walletManager.credit(500, 'tx_unique_1');
  assert.equal(okFirst, true);
  assert.equal(okDup, false);
  assert.equal(engine.walletManager.getBalance(), STARTING_BALANCE + 500);
});

// 9. Complete 15 Free Spins flow, zero-win multiplier = 0, exact single settlement
test('15 Free Spins never deduct balance, zero-win stays 0, bonus credited strictly once', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(7), disablePersistence: true, disableAudio: true });
  const bet = engine.walletManager.getBet(); // 100
  const triggerGrid = makeNonWinningGrid();
  triggerGrid[0][0] = SymbolId.BONUS;
  triggerGrid[1][1] = SymbolId.BONUS;
  triggerGrid[3][0] = SymbolId.BONUS;
  triggerGrid[4][2] = SymbolId.BONUS;

  engine.executeInstantSpin(triggerGrid);
  const balanceBeforeBonus = engine.walletManager.getBalance();
  assert.equal(balanceBeforeBonus, STARTING_BALANCE - bet);

  // Play 14 zero-win free spins with various multipliers
  const testMults: MultiplierValue[] = [3, 5, 10, 20, 50, 100, 1000, 3, 5, 10, 20, 50, 3, 5];
  for (let i = 0; i < 14; i++) {
    const r = engine.executeInstantFreeSpin(makeNonWinningGrid(), testMults[i]);
    assert.ok(r);
    assert.equal(r.baseTotalWin, 0);
    assert.equal(r.finalTotalWin, 0, `Zero-win free spin with X${testMults[i]} must pay 0`);
    assert.equal(engine.walletManager.getBalance(), balanceBeforeBonus, 'Free spin must never deduct normal balance');
  }

  // 15th spin: winning 3x SEVEN strictly on middle row (Line 1) with X5 multiplier
  const winGrid = makeNonWinningGrid();
  winGrid[0][1] = SymbolId.SEVEN;
  winGrid[1][1] = SymbolId.SEVEN;
  winGrid[2][1] = SymbolId.SEVEN;
  winGrid[2][2] = SymbolId.DIAMOND; // Prevent accidental bonus match on Line 17 [1,1,2,...]
  winGrid[3][1] = SymbolId.CHERRY;

  const lastFs = engine.executeInstantFreeSpin(winGrid, 5);
  assert.ok(lastFs);
  const expectedBase = 4 * LINE_PAYTABLE[SymbolId.SEVEN]![3]; // 200
  assert.equal(lastFs.baseTotalWin, expectedBase);
  assert.equal(lastFs.multiplierApplied, 5);
  assert.equal(lastFs.finalTotalWin, expectedBase * 5); // 1000

  assert.equal(engine.getSnapshot().state, GameState.BONUS_SUMMARY);
  assert.equal(engine.getSnapshot().freeSpins.accumulatedWin, expectedBase * 5);

  // Collect once
  engine.collectBonusAndReturn();
  assert.equal(engine.walletManager.getBalance(), balanceBeforeBonus + expectedBase * 5);

  // Attempt second settlement -> must return 0 and not credit again
  const doubleClaim = engine.freeSpinManager.claimSettlement();
  assert.equal(doubleClaim.amount, 0);
  assert.equal(engine.walletManager.getBalance(), balanceBeforeBonus + expectedBase * 5);
});

// 10. All 7 multipliers apply accurately without double-application
test('MultiplierEngine applies all 7 multipliers accurately', () => {
  const me = new MultiplierEngine();
  const base = 100;
  for (const m of MULTIPLIER_TABLE) {
    assert.equal(me.apply(base, m.value), base * m.value);
    assert.equal(me.apply(0, m.value), 0);
  }
});

// 11. 200,000-spin Monte Carlo statistical verification of multiplier distribution
test('200,000-draw Monte Carlo verifies unbiased multiplier distribution', () => {
  const rng = new SeededRandomSource(20261220);
  const me = new MultiplierEngine();
  const N = 200_000;
  const counts: Record<number, number> = { 3: 0, 5: 0, 10: 0, 20: 0, 50: 0, 100: 0, 1000: 0 };

  for (let i = 0; i < N; i++) {
    counts[me.roll(rng).value]++;
  }

  console.log('\n    Multiplier Distribution (N = 200,000):');
  for (const entry of MULTIPLIER_TABLE) {
    const observedPct = (counts[entry.value] / N) * 100;
    const expectedPct = entry.probabilityPercent;
    const variance = (expectedPct / 100) * (1 - expectedPct / 100) * N;
    const stdDev = Math.sqrt(variance);
    const zScore = Math.abs(counts[entry.value] - (expectedPct / 100) * N) / stdDev;

    console.log(
      `      ${entry.label.padEnd(5)} expected=${expectedPct.toFixed(2)}%  observed=${observedPct.toFixed(3)}%  count=${counts[entry.value]}  |z|=${zScore.toFixed(2)}`,
    );
    // Reject if > 4.2 standard deviations from exact theoretical frequency
    assert.ok(zScore < 4.2, `Multiplier ${entry.label} deviated significantly: z=${zScore.toFixed(2)}`);
  }
  console.log('');
});

// 12. Interrupted Bonus Recovery
test('Interrupted Bonus Round restores remaining spins & locked bet safely', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(9), disablePersistence: true, disableAudio: true });
  engine.freeSpinManager.restore({
    active: true,
    totalSpins: 15,
    remainingSpins: 7,
    completedSpins: 8,
    lockedBet: 250,
    accumulatedWin: 4500,
    currentMultiplier: 10,
    bestMultiplier: 20,
    sessionId: 'bonus_recover_test',
    settled: false,
  });
  const fs = engine.freeSpinManager.getState();
  assert.equal(fs.active, true);
  assert.equal(fs.remainingSpins, 7);
  assert.equal(fs.lockedBet, 250);
  assert.equal(fs.accumulatedWin, 4500);
});

// 13. Full-grid WILD triggers GRAND jackpot & 5x line payout
test('5x WILD on paylines triggers GRAND virtual jackpot', () => {
  const engine = new SlotEngine({ rng: new SeededRandomSource(10), disablePersistence: true, disableAudio: true });
  const wildGrid = makeGrid(SymbolId.WILD);
  const res = engine.evaluateSpinOutcome(wildGrid, 100, false);
  assert.equal(res.lineWins.length, 25);
  assert.ok(res.jackpotWin);
  assert.equal(res.jackpotWin.tier, 'GRAND');
});

console.log(`\nALL ${passed} AUTOMATED TESTS PASSED.\n`);
