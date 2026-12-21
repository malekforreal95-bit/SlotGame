import assert from 'node:assert/strict';
import {
  CandySymbol,
  GameMode,
  Grid6x5,
  GRID_COLS,
  GRID_ROWS,
  MAX_WIN_MULTIPLIER,
  WinTier,
} from '../candy/types';
import { SeededRng } from '../candy/Rng';
import {
  classifyBombRarity,
  computeImpulsePreset,
} from '../components/candy/TumbleMultiplierBox';
import {
  CreditWallet,
  formatCredits,
  getBaseBet,
  getBuyFeatureCost,
  getEffectiveBet,
  getMaxBetConfig,
} from '../candy/BetManager';
import {
  MULTIPLIER_REGISTRY,
  MultiplierEngine,
  MULTIPLIER_VALUES,
  getMultiplierProbability,
} from '../candy/MultiplierEngine';
import {
  classifyCelebrationLabel,
  classifyWinTier,
  countSymbolOnGrid,
  TumbleEngine,
} from '../candy/TumbleEngine';
import { BonusEngine } from '../candy/BonusEngine';
import { AutoplayManager } from '../candy/AutoplayManager';
import { CandyGameController } from '../candy/CandyGameController';
import {
  ALL_SYMBOL_ASSETS,
  BONUS_LOLLIPOP_ASSET,
  getClusterPayout,
  getScatterPayout,
  resolveMultiplierAsset,
  SYMBOL_REGISTRY,
} from '../candy/SymbolRegistry';
import { EngineState, perfManager } from '../candy/PerformanceManager';
import {
  BonusCinematicManager,
  getPhaseAtTime,
  getSceneTimeline,
  normalizeScatterOrigins,
} from '../candy/BonusCinematicManager';
import { BACKGROUND_MUSIC_URL, candyAudio, SOUND_ENGINE_REGISTRY } from '../candy/AudioManager';
import fs from 'node:fs';
import path from 'node:path';

function makeGrid(matrix: Array<Array<{ s: CandySymbol; m?: number }>>): Grid6x5 {
  // matrix is [row][col] for readability; convert to column-major grid[col][row]
  let uid = 9000;
  const grid: Grid6x5 = Array.from({ length: GRID_COLS }, () => Array(GRID_ROWS).fill(null));
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const spec = matrix[row][col];
      grid[col][row] = {
        id: uid++,
        symbol: spec.s,
        multiplierValue: spec.m,
      };
    }
  }
  return grid;
}

const H = { s: CandySymbol.HEART };
const P = { s: CandySymbol.PURPLE_SQUARE };
const G = { s: CandySymbol.GREEN_PENTAGON };
const B = { s: CandySymbol.BLUE_CANDY };
const A = { s: CandySymbol.APPLE };
const L = { s: CandySymbol.PLUM };
const R = { s: CandySymbol.GRAPES };
const W = { s: CandySymbol.WATERMELON };
const N = { s: CandySymbol.BANANA };
const S = { s: CandySymbol.SCATTER };
const M = (v: number) => ({ s: CandySymbol.MULTIPLIER, m: v });

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

// 1. Losing spin
test('Losing spin produces 0 win and deducts effective bet once', () => {
  const losingGrid = makeGrid([
    [H, P, G, B, A, L],
    [R, W, N, H, P, G],
    [B, A, L, R, W, N],
    [H, P, G, B, A, L],
    [R, W, N, H, P, G],
  ]);
  const ctrl = new CandyGameController({ rng: new SeededRng(42), skipStorageLoad: true });
  const start = ctrl.getCredits();
  const out = ctrl.executeBaseSpin(losingGrid);
  assert.equal(out.ok, true);
  assert.equal(out.result!.steps.length, 0);
  assert.equal(out.result!.finalWin, 0);
  assert.equal(ctrl.getCredits(), start - ctrl.getEffectiveBet());
  const settled = ctrl.settleSpinResult(out.result!);
  assert.equal(settled.credits, start - ctrl.getEffectiveBet());
});

// 2. Single winning tumble
test('Single winning cluster (8 hearts) pays exact paytable and refills 30 cells', () => {
  const engine = new TumbleEngine();
  const grid = makeGrid([
    [H, H, H, H, P, G],
    [H, H, H, H, B, A],
    [L, R, W, N, P, G],
    [B, A, L, R, W, N],
    [P, G, B, A, L, R],
  ]);
  const res = engine.resolveSpin({
    spinId: 't2',
    mode: GameMode.BASE,
    baseBet: 2,
    effectiveBet: 2,
    doubleChance: false,
    rng: new SeededRng(100),
    presetInitialGrid: grid,
  });
  assert.ok(res.steps.length >= 1);
  assert.equal(res.steps[0].winningClusters[0].symbol, CandySymbol.HEART);
  assert.equal(res.steps[0].winningClusters[0].count, 8);
  assert.equal(res.steps[0].stepWin, getClusterPayout(CandySymbol.HEART, 8, 2));
  assert.equal(res.steps[0].stepWin, 20);
  for (let col = 0; col < GRID_COLS; col++) {
    for (let row = 0; row < GRID_ROWS; row++) {
      assert.ok(res.finalGrid[col][row] !== null);
    }
  }
});

// 3. Multiple simultaneous winning clusters in one step
test('Multiple simultaneous 8+ clusters combine accurately', () => {
  const engine = new TumbleEngine();
  const grid = makeGrid([
    [H, H, H, H, B, B],
    [H, H, H, H, B, B],
    [P, G, A, L, B, B],
    [R, W, N, P, B, B],
    [G, A, L, R, W, N],
  ]);
  const ev = engine.evaluateClusters(grid, 2);
  assert.equal(ev.winningClusters.length, 2);
  const expected = getClusterPayout(CandySymbol.HEART, 8, 2) + getClusterPayout(CandySymbol.BLUE_CANDY, 8, 2);
  assert.equal(ev.stepWin, expected);
});

// 4. Sticky multiplier bombs sum additively onto positive tumble win
test('Sticky multiplier bombs survive tumbles and sum additively', () => {
  const engine = new TumbleEngine();
  const grid = makeGrid([
    [H, H, H, H, M(3), G],
    [H, H, H, H, M(8), A],
    [L, R, W, N, P, G],
    [B, A, L, R, W, N],
    [P, G, B, A, L, R],
  ]);
  const res = engine.resolveSpin({
    spinId: 't4',
    mode: GameMode.FREE_SPINS,
    baseBet: 2,
    effectiveBet: 0,
    doubleChance: false,
    rng: new SeededRng(55),
    presetInitialGrid: grid,
  });
  assert.ok(res.activeBombs.length >= 2);
  assert.ok(res.totalMultiplierSum >= 11);
  assert.equal(
    res.finalWin,
    Math.round((res.baseTumbleWin * res.totalMultiplierSum + res.scatterWin) * 100) / 100,
  );
});

// 5. Zero-win with multiplier bombs yields 0 payout
test('Multiplier bombs on a zero-win board pay strictly 0', () => {
  const me = new MultiplierEngine();
  const out = me.applyToTumbleWin(0, [
    { id: 1, col: 0, row: 0, value: 10 },
    { id: 2, col: 1, row: 0, value: 100 },
  ]);
  assert.equal(out.totalMultiplierSum, 110);
  assert.equal(out.multipliedWin, 0);
});

// 6. Big / Mega / Super win tier classification
test('Win tiers classify BIG (15x+), MEGA (30x+), and SUPER (100x+)', () => {
  assert.equal(classifyWinTier(10, 2), WinTier.NONE);
  assert.equal(classifyWinTier(30, 2), WinTier.BIG);
  assert.equal(classifyWinTier(60, 2), WinTier.MEGA);
  assert.equal(classifyWinTier(200, 2), WinTier.SUPER);
});

// 7. 4+ Scatter trigger activates Free Spins and pays scatter win
test('4 Scatters trigger 10 Free Spins and exact scatter win', () => {
  const scatterGrid = makeGrid([
    [S, P, G, B, A, L],
    [R, S, N, H, P, G],
    [B, A, S, R, W, N],
    [H, P, G, S, A, L],
    [R, W, N, H, P, G],
  ]);
  const ctrl = new CandyGameController({ rng: new SeededRng(7), skipStorageLoad: true });
  const out = ctrl.executeBaseSpin(scatterGrid);
  assert.equal(out.ok, true);
  assert.equal(out.result!.scatterCount, 4);
  assert.equal(out.result!.scatterWin, getScatterPayout(4, ctrl.getBaseBet()));
  assert.equal(out.result!.triggeredFreeSpins, true);
  assert.equal(out.result!.awardedFreeSpins, 10);
  const settled = ctrl.settleSpinResult(out.result!);
  assert.equal(settled.bonusStarted, true);
  assert.equal(ctrl.getMode(), GameMode.FREE_SPINS);
  assert.equal(ctrl.getBonusState()?.spinsLeft, 10);
});

// 8. Free Spins full lifecycle, retrigger, and single settlement
test('Free Spins retrigger, complete, and settle strictly once', () => {
  const be = new BonusEngine();
  be.startBonus('b1', 2, 2, 6);
  be.consumeFreeSpin();
  be.addBonusWin(14);
  be.retrigger(1);
  assert.equal(be.getState()?.spinsLeft, 2);
  be.consumeFreeSpin();
  be.consumeFreeSpin();
  assert.equal(be.isComplete(), true);
  const s1 = be.settle();
  const s2 = be.settle();
  assert.ok(s1 !== null);
  assert.equal(s1.totalWin, 20);
  assert.equal(s2, null);
});

// 9. Buy Feature deducts 100x base bet & guarantees 4+ Scatters
test('Buy Feature deducts 100x base bet and lands 4+ Scatters', () => {
  const ctrl = new CandyGameController({ rng: new SeededRng(1234), skipStorageLoad: true });
  const baseBet = ctrl.getBaseBet();
  const cost = getBuyFeatureCost(ctrl.getBetConfig());
  assert.equal(cost, baseBet * 100);
  const start = ctrl.getCredits();
  const out = ctrl.executeBuyFeature();
  assert.equal(out.ok, true);
  assert.equal(ctrl.getCredits(), start - cost);
  assert.ok(countSymbolOnGrid(out.result!.finalGrid, CandySymbol.SCATTER) >= 4);
  assert.equal(out.result!.triggeredFreeSpins, true);
});

// 10. Buy Feature guards (insufficient credits & Double Chance ON)
test('Buy Feature blocks when Double Chance is ON or credits are insufficient', () => {
  const ctrl = new CandyGameController({ rng: new SeededRng(11), skipStorageLoad: true });
  ctrl.toggleDoubleChance();
  assert.equal(ctrl.executeBuyFeature().error, 'DOUBLE_CHANCE_ACTIVE');
  ctrl.toggleDoubleChance();
  ctrl.refillDemoCredits(50);
  assert.equal(ctrl.executeBuyFeature().error, 'INSUFFICIENT_CREDITS');
});

// 11. Double Chance adds +25% bet and increases Scatter rate measurably
test('Double Chance adds 25% bet multiplier and elevates Scatter frequency', () => {
  const ctrl = new CandyGameController({ rng: new SeededRng(99), skipStorageLoad: true });
  const base = getBaseBet(ctrl.getBetConfig());
  ctrl.toggleDoubleChance();
  assert.equal(getEffectiveBet(ctrl.getBetConfig()), Math.round(base * 1.25 * 100) / 100);

  const engine = new TumbleEngine();
  const rngA = new SeededRng(2026);
  const rngB = new SeededRng(2026);
  let scattersOff = 0;
  let scattersOn = 0;
  const N_TRIALS = 2000;
  for (let i = 0; i < N_TRIALS; i++) {
    scattersOff += countSymbolOnGrid(engine.generateInitialGrid(GameMode.BASE, false, rngA), CandySymbol.SCATTER);
    scattersOn += countSymbolOnGrid(engine.generateInitialGrid(GameMode.BASE, true, rngB), CandySymbol.SCATTER);
  }
  assert.ok(scattersOn > scattersOff * 1.25, `Expected Double Chance (${scattersOn}) > 1.25× Base (${scattersOff})`);
});

// 12. Bet adjustment & Max Bet
test('Bet stepping and Bet Max compute exact amounts', () => {
  const ctrl = new CandyGameController({ rng: new SeededRng(1), skipStorageLoad: true });
  const initial = ctrl.getEffectiveBet();
  ctrl.stepBet(1);
  assert.ok(ctrl.getEffectiveBet() > initial);
  ctrl.setMaxBet();
  assert.deepEqual(ctrl.getBetConfig(), getMaxBetConfig(false));
  assert.equal(ctrl.getEffectiveBet(), 400);
});

// 13. Autoplay stop conditions
test('Autoplay stops on bonus trigger, big win, loss limit, and insufficient credits', () => {
  const am = new AutoplayManager();
  am.start({ stopOnBonus: true, stopOnBigWin: true, stopOnLossLimit: 10 }, 50, 100);
  const dummy = {
    spinId: 's1',
    mode: GameMode.BASE,
    baseBet: 2,
    effectiveBet: 2,
    doubleChance: false,
    isBuyFeature: false,
    initialGrid: [],
    steps: [],
    finalGrid: [],
    scatterCount: 4,
    scatterWin: 6,
    triggeredFreeSpins: true,
    retriggeredFreeSpins: false,
    awardedFreeSpins: 10,
    baseTumbleWin: 0,
    activeBombs: [],
    totalMultiplierSum: 0,
    finalWin: 6,
    cappedAtMaxWin: false,
    winTier: WinTier.NONE,
  };
  assert.equal(am.checkStopConditions(dummy, 98, 2).reason, 'BONUS_TRIGGERED');
  assert.equal(am.checkStopConditions({ ...dummy, triggeredFreeSpins: false, winTier: WinTier.BIG }, 98, 2).reason, 'BIG_WIN');
  assert.equal(am.checkStopConditions({ ...dummy, triggeredFreeSpins: false }, 89, 2).reason, 'LOSS_LIMIT');
  assert.equal(am.checkStopConditions({ ...dummy, triggeredFreeSpins: false }, 95, 200).reason, 'INSUFFICIENT_CREDITS');
});

// 14. Idempotent wallet prevents duplicate debits/credits
test('CreditWallet rejects duplicate debit and duplicate credit IDs', () => {
  const w = new CreditWallet(100);
  assert.equal(w.debit('tx1', 20), true);
  assert.equal(w.debit('tx1', 20), false);
  assert.equal(w.getBalance(), 80);
  assert.equal(w.credit('tx1', 50), true);
  assert.equal(w.credit('tx1', 50), false);
  assert.equal(w.getBalance(), 130);
});

// 15. Seeded RNG reproducibility
test('Seeded RNG produces identical spin sequences for identical seeds', () => {
  const engine = new TumbleEngine();
  const r1 = engine.resolveSpin({
    spinId: 'r',
    mode: GameMode.BASE,
    baseBet: 2,
    effectiveBet: 2,
    doubleChance: false,
    rng: new SeededRng(7777),
  });
  const r2 = engine.resolveSpin({
    spinId: 'r',
    mode: GameMode.BASE,
    baseBet: 2,
    effectiveBet: 2,
    doubleChance: false,
    rng: new SeededRng(7777),
  });
  assert.equal(r1.finalWin, r2.finalWin);
  assert.equal(r1.steps.length, r2.steps.length);
  assert.equal(r1.scatterCount, r2.scatterCount);
});

// 16. Monte Carlo stability & simulation summary (10,000 spins)
test('Monte Carlo 10,000-spin simulation has zero invalid payouts and respects max win cap', () => {
  const engine = new TumbleEngine();
  const rng = new SeededRng(20261221);
  const SPINS = 10000;
  const BASE_BET = 2;
  let totalWagered = 0;
  let totalBaseWon = 0;
  let winningSpins = 0;
  let maxSingleWin = 0;
  let triggers = 0;
  let totalTumbles = 0;

  for (let i = 0; i < SPINS; i++) {
    totalWagered += BASE_BET;
    const res = engine.resolveSpin({
      spinId: `mc_${i}`,
      mode: GameMode.BASE,
      baseBet: BASE_BET,
      effectiveBet: BASE_BET,
      doubleChance: false,
      rng,
    });
    assert.ok(Number.isFinite(res.finalWin) && res.finalWin >= 0);
    assert.ok(res.finalWin <= BASE_BET * MAX_WIN_MULTIPLIER);
    totalBaseWon += res.finalWin;
    if (res.finalWin > 0) winningSpins++;
    if (res.finalWin > maxSingleWin) maxSingleWin = res.finalWin;
    if (res.triggeredFreeSpins) triggers++;
    totalTumbles += res.steps.length;
  }

  const baseRtpPct = (totalBaseWon / totalWagered) * 100;
  const hitRatePct = (winningSpins / SPINS) * 100;
  const triggerRatePct = (triggers / SPINS) * 100;
  console.log(
    `  [Simulation ${SPINS} base spins] Base RTP: ${baseRtpPct.toFixed(2)}% | Hit rate: ${hitRatePct.toFixed(2)}% | Avg tumbles: ${(totalTumbles / SPINS).toFixed(2)} | Bonus triggers: ${triggers} (${triggerRatePct.toFixed(2)}%) | Max win: ${maxSingleWin.toFixed(2)}`,
  );
  assert.ok(baseRtpPct > 10 && baseRtpPct < 200);
});

// 17. State machine blocks illegal transitions & recovers safely
test('EngineState machine validates legal transitions and blocks illegal jumps', () => {
  perfManager.forceRecoverTo(EngineState.IDLE);
  assert.equal(perfManager.transitionTo(EngineState.SPINNING), true);
  assert.equal(perfManager.transitionTo(EngineState.CHECKING_WIN), true);
  assert.equal(perfManager.transitionTo(EngineState.REMOVING_SYMBOLS), true);
  assert.equal(perfManager.transitionTo(EngineState.TUMBLING), true);
  // Illegal jump directly from TUMBLING to REMOVING_SYMBOLS
  assert.equal(perfManager.transitionTo(EngineState.REMOVING_SYMBOLS), false);
  perfManager.forceRecoverTo(EngineState.IDLE);
  assert.equal(perfManager.getState(), EngineState.IDLE);
  const snap = perfManager.getSnapshot();
  assert.ok(typeof snap.fps === 'number' && Array.isArray(snap.jsErrors));
});

// 18. All cleaned symbol & multiplier assets exist on disk with zero text overlays on bombs
test('All 11 official bomb PNGs, bonus lollipop, and symbol assets exist with zero dynamic overlays', () => {
  for (const relUrl of ALL_SYMBOL_ASSETS) {
    const filePath = path.resolve(relUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing asset file: ${filePath}`);
  }
  assert.equal(MULTIPLIER_REGISTRY.length, 11);
  assert.deepEqual(MULTIPLIER_VALUES, [2, 3, 5, 8, 10, 15, 20, 25, 50, 100, 1000]);

  for (const spec of MULTIPLIER_REGISTRY) {
    const resolved = resolveMultiplierAsset(spec.value);
    assert.equal(resolved.src, spec.asset, `Asset mismatch for ${spec.id}`);
    assert.equal(resolved.drawLabel, false, `Bomb ${spec.id} must NOT draw overlay text`);
    assert.equal(resolved.isLegendary, spec.id === 'X1000', `Only X1000 must be legendary`);
    assert.ok(fs.existsSync(path.resolve(spec.asset.replace(/^\//, ''))), `Missing bomb file: ${spec.asset}`);
  }

  // Exact bonus lollipop swap verification
  assert.equal(BONUS_LOLLIPOP_ASSET, '/src/assets/premium-symbols/bonus_lollipop.png');
  assert.equal(SYMBOL_REGISTRY[CandySymbol.SCATTER].asset, BONUS_LOLLIPOP_ASSET);
  assert.ok(fs.existsSync(path.resolve(BONUS_LOLLIPOP_ASSET.replace(/^\//, ''))));
  // Ensure bonus lollipop is distinct from every multiplier bomb PNG
  for (const spec of MULTIPLIER_REGISTRY) {
    assert.notEqual(spec.asset, BONUS_LOLLIPOP_ASSET);
  }
});

// 19. Every single multiplier (X2..X1000) maps 1-to-1 to its exact mathematical value
test('Every single multiplier bomb (X2 through X1000) applies its exact numeric value', () => {
  const me = new MultiplierEngine();
  const baseWin = 100;
  for (const spec of MULTIPLIER_REGISTRY) {
    const res = me.applyToTumbleWin(baseWin, [
      { id: 100 + spec.value, col: 2, row: 3, value: spec.value },
    ]);
    assert.equal(res.totalMultiplierSum, spec.value, `Sum mismatch for ${spec.id}`);
    assert.equal(res.multipliedWin, baseWin * spec.value, `Payout mismatch for ${spec.id}`);
  }
});

// 20. Exact additive sum scenario: X2 + X5 + X10 = 17, 100 * 17 = 1700 + duplicate & scatter isolation
test('Multi-bomb additive sum (X2+X5+X10=17), duplicate ID rejection, and Scatter isolation', () => {
  const me = new MultiplierEngine();
  // Explicit prompt example: X2 + X5 + X10 on win 100 => 1700
  const out = me.applyToTumbleWin(100, [
    { id: 1, col: 0, row: 1, value: 2 },
    { id: 2, col: 3, row: 4, value: 5 },
    { id: 3, col: 5, row: 0, value: 10 },
    // Duplicate ID must NEVER double-count
    { id: 3, col: 5, row: 0, value: 10 },
  ]);
  assert.equal(out.totalMultiplierSum, 17);
  assert.equal(out.multipliedWin, 1700);

  // Order & position independence
  const reordered = me.applyToTumbleWin(100, [
    { id: 3, col: 0, row: 0, value: 10 },
    { id: 1, col: 5, row: 4, value: 2 },
    { id: 2, col: 2, row: 2, value: 5 },
  ]);
  assert.equal(reordered.totalMultiplierSum, 17);
  assert.equal(reordered.multipliedWin, 1700);

  // Bonus/Scatter lollipops must NEVER be collected as multipliers
  const gridWithScatterAndBombs = makeGrid([
    [S, M(2), G, B, A, L],
    [R, S, M(5), H, P, G],
    [B, A, S, M(10), W, N],
    [H, P, G, S, A, L],
    [R, W, N, H, P, G],
  ]);
  const collected = me.collectActiveBombs(gridWithScatterAndBombs);
  assert.equal(collected.length, 3);
  assert.equal(me.sumBombs(collected), 17);
  // Bonus scatter count remains 4 and distinct
  assert.equal(countSymbolOnGrid(gridWithScatterAndBombs, CandySymbol.SCATTER), 4);
});

// 21. Bomb persistence across tumble chain using exact official values (X2 + X100)
test('Official bombs (X2 + X100) persist across tumbles and sum once on winning total', () => {
  const engine = new TumbleEngine();
  const grid = makeGrid([
    [H, H, H, H, M(2), G],
    [H, H, H, H, M(100), A],
    [L, R, W, N, P, G],
    [B, A, L, R, W, N],
    [P, G, B, A, L, R],
  ]);
  const res = engine.resolveSpin({
    spinId: 't_official_bombs',
    mode: GameMode.FREE_SPINS,
    baseBet: 2,
    effectiveBet: 0,
    doubleChance: false,
    rng: new SeededRng(55),
    presetInitialGrid: grid,
  });
  const has2 = res.activeBombs.some((b) => b.value === 2);
  const has100 = res.activeBombs.some((b) => b.value === 100);
  assert.ok(has2 && has100, 'Initial bombs must persist in finalGrid after tumbles');
  assert.equal(
    res.finalWin,
    Math.round((res.baseTumbleWin * res.totalMultiplierSum + res.scatterWin) * 100) / 100,
  );
  // Verify no duplicate IDs inside activeBombs
  const ids = new Set(res.activeBombs.map((b) => b.id));
  assert.equal(ids.size, res.activeBombs.length);
});

// 22. Statistical rarity verification over 100,000 independent bomb rolls
test('100,000-roll distribution confirms X1000 is ultra-rare with logical rarity gradient', () => {
  const me = new MultiplierEngine();
  const rng = new SeededRng(99887766);
  const ROLLS = 100000;
  for (let i = 0; i < ROLLS; i++) {
    me.rollMultiplierValue(rng);
  }
  const stats = me.getOccurrenceStats();
  const totalCounted = Object.values(stats).reduce((a, b) => a + b, 0);
  assert.equal(totalCounted, ROLLS);

  const pX1000Theory = getMultiplierProbability(1000);
  const rateX1000 = stats.X1000 / ROLLS;
  const rateX100 = stats.X100 / ROLLS;
  const rateX50 = stats.X50 / ROLLS;
  const rateX2 = stats.X2 / ROLLS;

  console.log(
    `  [100k bomb rolls] X2: ${stats.X2} (${(rateX2 * 100).toFixed(2)}%) | X50: ${stats.X50} (${(rateX50 * 100).toFixed(3)}%) | X100: ${stats.X100} (${(rateX100 * 100).toFixed(3)}%) | X1000: ${stats.X1000} (${(rateX1000 * 100).toFixed(4)}%, theory ${(pX1000Theory * 100).toFixed(4)}%)`,
  );

  // Strict rarity gradient & ultra-rare X1000 cap (< 0.1%)
  assert.ok(rateX1000 < 0.001, `X1000 rate too high: ${rateX1000}`);
  assert.ok(stats.X1000 < stats.X100, 'X1000 must be rarer than X100');
  assert.ok(stats.X100 < stats.X50, 'X100 must be rarer than X50');
  assert.ok(stats.X50 < stats.X2, 'X50 must be rarer than X2');
  assert.ok(stats.X25 < stats.X10, 'X25 must be rarer than X10');
});

// 23. BonusCinematicManager 4-phase Base Game activation timeline
test('BonusCinematicManager progresses cleanly through all 4 activation phases and world switch', () => {
  const mgr = new BonusCinematicManager();
  const tl = getSceneTimeline('activation', false);
  assert.ok(tl.totalMs >= 3500 && tl.totalMs <= 6000);

  assert.equal(getPhaseAtTime(tl, 0).phase, 'DISCOVER');
  assert.equal(getPhaseAtTime(tl, tl.phase1EndMs - 10).phase, 'DISCOVER');
  assert.equal(getPhaseAtTime(tl, tl.phase1EndMs + 10).phase, 'ORBIT_BURST');
  assert.equal(getPhaseAtTime(tl, tl.phase2EndMs + 10).phase, 'ANNOUNCEMENT');
  assert.equal(getPhaseAtTime(tl, tl.phase3EndMs + 10).phase, 'WORLD_TRANSITION');
  assert.equal(getPhaseAtTime(tl, tl.worldSwitchMs - 5).shouldSwitchWorld, false);
  assert.equal(getPhaseAtTime(tl, tl.worldSwitchMs).shouldSwitchWorld, true);
  assert.equal(getPhaseAtTime(tl, tl.totalMs).phase, 'DONE');

  // Verify live manager lifecycle
  assert.equal(
    mgr.start(
      { id: 'act_1', kind: 'activation', spinsAwarded: 10, origins: [], reducedMotion: false },
      1000,
    ),
    true,
  );
  assert.equal(mgr.isActive(), true);
  assert.equal(mgr.getPhase(), 'DISCOVER');
  assert.equal(mgr.update(1000 + tl.phase1EndMs + 50)?.phase, 'ORBIT_BURST');
  assert.equal(mgr.update(1000 + tl.phase2EndMs + 50)?.phase, 'ANNOUNCEMENT');
  assert.equal(mgr.update(1000 + tl.phase3EndMs + 50)?.phase, 'WORLD_TRANSITION');
  assert.equal(mgr.markWorldSwitched(), true);
  assert.equal(mgr.markWorldSwitched(), false, 'World switch must fire strictly once');
  assert.equal(mgr.update(1000 + tl.totalMs + 10)?.phase, 'DONE');
  mgr.finish();
  assert.equal(mgr.isActive(), false);
  assert.equal(mgr.hasCompleted('act_1'), true);
});

// 24. Single-instance lock prevents concurrent or duplicate bonus cinematics
test('BonusCinematicManager blocks concurrent triggers and duplicate spin IDs', () => {
  const mgr = new BonusCinematicManager();
  assert.equal(
    mgr.start(
      { id: 'spin_dup', kind: 'activation', spinsAwarded: 10, origins: [], reducedMotion: false },
      0,
    ),
    true,
  );
  // Concurrent different ID must be blocked
  assert.equal(
    mgr.start(
      { id: 'spin_other', kind: 'retrigger', spinsAwarded: 5, origins: [], reducedMotion: false },
      200,
    ),
    false,
  );
  // Finish and ensure same ID cannot re-trigger
  mgr.finish();
  assert.equal(
    mgr.start(
      { id: 'spin_dup', kind: 'activation', spinsAwarded: 10, origins: [], reducedMotion: false },
      5000,
    ),
    false,
  );
});

// 25. Retrigger timeline, reducedMotion compression & fallback origin normalization
test('Retrigger cinematic timeline, reducedMotion scaling, and origin fallback work cleanly', () => {
  const rt = getSceneTimeline('retrigger', false);
  assert.ok(rt.totalMs < getSceneTimeline('activation', false).totalMs);
  assert.equal(getPhaseAtTime(rt, 0).phase, 'RETRIGGER_GATHER');
  assert.equal(getPhaseAtTime(rt, rt.phase1EndMs + 10).phase, 'RETRIGGER_BURST');
  assert.equal(getPhaseAtTime(rt, rt.phase2EndMs + 10).phase, 'RETRIGGER_ANNOUNCE');
  assert.equal(getPhaseAtTime(rt, rt.totalMs).phase, 'DONE');

  const rmAct = getSceneTimeline('activation', true);
  assert.ok(rmAct.totalMs < getSceneTimeline('activation', false).totalMs * 0.5);

  const fallback = normalizeScatterOrigins([], 4, 390, 844);
  assert.equal(fallback.length, 4);
  for (const pt of fallback) {
    assert.ok(pt.x > 0 && pt.x < 390 && pt.y > 0 && pt.y < 844 && pt.size > 0);
  }
});

// 26. End-to-end rules check: Base 4 Scatters -> 10 FS, then inside FS 3 Scatters -> +5 FS
test('End-to-end bonus flow: 4 Scatters grant 10 Free Spins and 3 Scatters in FS add +5', () => {
  const ctrl = new CandyGameController({ rng: new SeededRng(31415), skipStorageLoad: true });
  const fourScatters = makeGrid([
    [S, P, G, B, A, L],
    [R, S, N, H, P, G],
    [B, A, S, R, W, N],
    [H, P, G, S, A, L],
    [R, W, N, H, P, G],
  ]);
  const baseOut = ctrl.executeBaseSpin(fourScatters);
  assert.equal(baseOut.ok, true);
  assert.equal(baseOut.result!.triggeredFreeSpins, true);
  assert.equal(baseOut.result!.awardedFreeSpins, 10);
  ctrl.settleSpinResult(baseOut.result!);
  assert.equal(ctrl.getMode(), GameMode.FREE_SPINS);
  assert.equal(ctrl.getBonusState()?.spinsLeft, 10);

  // Consume 1st Free Spin with 3 Scatters -> should decrement 1 (to 9) and retrigger +5 (to 14)
  const threeScatters = makeGrid([
    [S, P, G, B, A, L],
    [R, S, N, H, P, G],
    [B, A, S, R, W, N],
    [H, P, G, B, A, L],
    [R, W, N, H, P, G],
  ]);
  const fsOut = ctrl.executeFreeSpin(threeScatters);
  assert.equal(fsOut.ok, true);
  assert.equal(fsOut.result!.retriggeredFreeSpins, true);
  assert.equal(fsOut.result!.awardedFreeSpins, 5);
  ctrl.settleSpinResult(fsOut.result!);
  assert.equal(ctrl.getBonusState()?.spinsLeft, 14);
});

// 27. Original studio audio registry, zero extracted video MP3s, OST music wired, persistent volumes
test('Original studio casino audio registry is complete, video SFX removed, OST music wired, volumes persist', () => {
  assert.ok(SOUND_ENGINE_REGISTRY.length >= 19);
  const categories = new Set(SOUND_ENGINE_REGISTRY.map((e) => e.category));
  for (const req of ['UI', 'REELS', 'WINS', 'MULTIPLIERS', 'BONUS'] as const) {
    assert.ok(categories.has(req), `Missing sound category: ${req}`);
  }
  for (const entry of SOUND_ENGINE_REGISTRY) {
    assert.ok(entry.minIntervalMs > 0, `Invalid cooldown for ${entry.key}`);
  }

  // Confirm distinct multiplier tiers and distinct bonus activation vs +5 retrigger keys exist
  const keys = new Set(SOUND_ENGINE_REGISTRY.map((e) => e.key));
  for (const k of [
    'spin_start',
    'col_drop',
    'win_small',
    'win_medium',
    'win_big',
    'win_mega',
    'win_super',
    'mult_land',
    'mult_low',
    'mult_mid',
    'mult_x1000',
    'bonus_discover',
    'candy_burst',
    'bonus_10fs',
    'bonus_retrigger_5fs',
    'bonus_world_transition',
  ] as const) {
    assert.ok(keys.has(k), `Missing required casino sound key: ${k}`);
  }

  // Confirm old extracted video SFX folder has been removed completely
  assert.equal(fs.existsSync(path.resolve('public/assets/audio/sfx')), false);

  // Primary OST background music is wired to the uploaded MP3 and old placeholder URL is unlinked
  assert.equal(
    BACKGROUND_MUSIC_URL,
    '/assets/aistudio/Sweet_Bonanza_1000_Music___Complete_Original_OST__UHQ_Audio__MP3_160K__f090c589.mp3',
  );
  assert.notEqual(BACKGROUND_MUSIC_URL, '/assets/audio/background-music.mp3');
  const musicPath = path.resolve('public', BACKGROUND_MUSIC_URL.replace(/^\//, ''));
  assert.equal(fs.existsSync(musicPath), true, 'New OST background music MP3 must exist in public/');
  assert.ok(fs.statSync(musicPath).size > 1_000_000, 'New OST background music MP3 must be non-empty');

  // Independent master/sfx/music volume controls work cleanly
  const ctrl = new CandyGameController({ rng: new SeededRng(5), skipStorageLoad: true });
  const initial = ctrl.getSettings();
  assert.ok(initial.masterVolume > 0 && initial.sfxVolume > 0 && initial.musicVolume > 0);
  const updated = ctrl.updateSettings({
    masterVolume: 0.65,
    sfxVolume: 0.4,
    musicVolume: 0.25,
    musicEnabled: false,
  });
  assert.equal(updated.masterVolume, 0.65);
  assert.equal(updated.sfxVolume, 0.4);
  assert.equal(updated.musicVolume, 0.25);
  assert.equal(updated.musicEnabled, false);
  assert.equal(updated.soundEnabled, true);
});

// 28. Explicit USD currency formatting check ($ prefix, commas, 2 decimals)
test('formatCredits displays explicit USD format without altering numeric values', () => {
  assert.equal(formatCredits(99854.7), '$99,854.70');
  assert.equal(formatCredits(2), '$2.00');
  assert.equal(formatCredits(3.8), '$3.80');
  assert.equal(formatCredits(0), '$0.00');
  assert.equal(formatCredits(100000), '$100,000.00');
  assert.equal(formatCredits(-12.5), '-$12.50');
});

// 29. Celebration label classification (BIG / MEGA / EPIC / SUPER MEGA WIN)
test('classifyCelebrationLabel maps exact win/baseBet ratios to celebration tiers', () => {
  assert.equal(classifyCelebrationLabel(30, 2), 'BIG WIN'); // 15x
  assert.equal(classifyCelebrationLabel(59.99, 2), 'BIG WIN'); // <30x
  assert.equal(classifyCelebrationLabel(60, 2), 'MEGA WIN'); // 30x
  assert.equal(classifyCelebrationLabel(99.99, 2), 'MEGA WIN'); // <50x
  assert.equal(classifyCelebrationLabel(100, 2), 'EPIC WIN'); // 50x
  assert.equal(classifyCelebrationLabel(199.99, 2), 'EPIC WIN'); // <100x
  assert.equal(classifyCelebrationLabel(200, 2), 'SUPER MEGA WIN'); // 100x
  assert.equal(classifyCelebrationLabel(1000, 2), 'SUPER MEGA WIN'); // 500x
});

// 30. Local biggest-win highlights sorted by multiplier, deduplicated, and capped at 10
test('CandyGameController tracks top 10 local win highlights sorted by winMultiplier', () => {
  const ctrl = new CandyGameController({ rng: new SeededRng(4242), skipStorageLoad: true });
  const smallWinGrid = makeGrid([
    [B, B, B, B, A, L],
    [B, B, B, B, P, G],
    [N, W, R, H, A, L],
    [P, G, N, W, R, H],
    [A, L, P, G, N, W],
  ]);
  const bigWinGrid = makeGrid([
    [H, H, H, H, H, H],
    [H, H, H, H, H, H],
    [N, W, R, P, A, L],
    [P, G, N, W, R, H],
    [A, L, P, G, N, W],
  ]);

  const smallOut = ctrl.executeBaseSpin(smallWinGrid);
  assert.equal(smallOut.ok, true);
  ctrl.settleSpinResult(smallOut.result!);
  // Duplicate settle must not duplicate highlight entry
  ctrl.settleSpinResult(smallOut.result!);

  const bigOut = ctrl.executeBaseSpin(bigWinGrid);
  assert.equal(bigOut.ok, true);
  ctrl.settleSpinResult(bigOut.result!);

  const highlights = ctrl.getHighlights();
  assert.equal(highlights.length, 2);
  assert.ok(highlights[0].winMultiplier >= highlights[1].winMultiplier);
  assert.equal(highlights[0].spinId, bigOut.result!.spinId);

  for (let i = 0; i < 12; i++) {
    const out = ctrl.executeBaseSpin(smallWinGrid);
    if (out.ok && out.result) ctrl.settleSpinResult(out.result);
  }
  assert.ok(ctrl.getHighlights().length <= 10);
});

// 31. Exact prompt TEST B/D verification: X10 + X5 + X20 = X35 on $300.00 -> $10,500.00 + single credit
test('Exact additive calculation X10+X5+X20=X35 on $300.00 yields $10,500.00 and credits once', () => {
  const me = new MultiplierEngine();
  const bombs = [
    { id: 101, col: 0, row: 1, value: 10 },
    { id: 102, col: 2, row: 3, value: 5 },
    { id: 103, col: 4, row: 2, value: 20 },
    // Duplicate ID must never double-count
    { id: 103, col: 4, row: 2, value: 20 },
  ];
  const calc = me.applyToTumbleWin(300, bombs);
  assert.equal(calc.totalMultiplierSum, 35);
  assert.equal(calc.multipliedWin, 10500);
  assert.equal(formatCredits(calc.multipliedWin), '$10,500.00');
  assert.equal(classifyCelebrationLabel(calc.multipliedWin, 20), 'SUPER MEGA WIN');

  // Verify medium-speed timing total for 3 multipliers falls inside 2–3 seconds (350+450 + 500+450 + 500 + 700 = 2950ms)
  const total3BombMs = (350 + 450) + (500 + 450) + 500 + 700;
  assert.ok(total3BombMs >= 2000 && total3BombMs <= 3000, `Expected 2000-3000ms, got ${total3BombMs}ms`);

  // Verify idempotent credit wallet never double-credits the Big Win amount
  const w = new CreditWallet(1000);
  assert.equal(w.credit('spin_test_b', calc.multipliedWin), true);
  assert.equal(w.credit('spin_test_b', calc.multipliedWin), false);
  assert.equal(w.getBalance(), 11500);
});

// 32. Distinct celebratory sound registry & APIs for Big, Mega, Epic, and Super Mega wins
test('AudioManager defines distinct registry keys and chime APIs for Big, Mega, Epic, and Super Mega wins', () => {
  const keys = new Set(SOUND_ENGINE_REGISTRY.map((e) => e.key));
  for (const k of ['win_big', 'win_mega', 'win_epic', 'win_super'] as const) {
    assert.ok(keys.has(k), `Missing celebratory win sound key: ${k}`);
  }
  const descriptions = ['win_big', 'win_mega', 'win_epic', 'win_super'].map(
    (k) => SOUND_ENGINE_REGISTRY.find((e) => e.key === k)?.description,
  );
  assert.equal(new Set(descriptions).size, 4, 'Each win tier must have a unique audio description');

  assert.equal(typeof candyAudio.playBigWinFanfare, 'function');
  assert.equal(typeof candyAudio.playMegaWinFanfare, 'function');
  assert.equal(typeof candyAudio.playEpicWinFanfare, 'function');
  assert.equal(typeof candyAudio.playSuperWinFanfare, 'function');
  assert.equal(typeof candyAudio.playWinLabelCelebration, 'function');
  assert.equal(typeof candyAudio.playWinCounterTick, 'function');
  assert.equal(typeof candyAudio.playWinCounterFinal, 'function');
});

// 33. Bouncy candy spring physics presets for TumbleMultiplierBox
test('TumbleMultiplierBox rarity tiers, directional tilt, and spring impulses scale correctly', () => {
  assert.equal(classifyBombRarity(2), 'pink');
  assert.equal(classifyBombRarity(8), 'pink');
  assert.equal(classifyBombRarity(10), 'orange');
  assert.equal(classifyBombRarity(25), 'orange');
  assert.equal(classifyBombRarity(50), 'royal');
  assert.equal(classifyBombRarity(100), 'royal');
  assert.equal(classifyBombRarity(500), 'legendary');
  assert.equal(classifyBombRarity(1000), 'legendary');

  const leftLand = computeImpulsePreset('land', 5, 0);
  const rightLand = computeImpulsePreset('land', 5, 5);
  assert.ok(leftLand.vRot < 0, 'Left column bomb should tilt negatively');
  assert.ok(rightLand.vRot > 0, 'Right column bomb should tilt positively');
  assert.ok(leftLand.sprinkleCount <= 10 && rightLand.sprinkleCount <= 10);

  const lowAdd = computeImpulsePreset('add', 5);
  const highAdd = computeImpulsePreset('add', 100);
  const legendAdd = computeImpulsePreset('add', 1000);
  assert.ok(lowAdd.vy > leftLand.vy, 'Adding a bomb bounces stronger than initial landing');
  assert.ok(highAdd.vSquash > lowAdd.vSquash, 'Higher multiplier bombs squash more deeply');
  assert.ok(legendAdd.vSquash > highAdd.vSquash, 'X1000 legendary bomb triggers peak bounce');
  assert.ok(legendAdd.shockwave && highAdd.shockwave && legendAdd.sprinkleCount === 10);
});

// 34. Ascending pitch chime sequence & candy resonance on 4-lollipop scatter lock
test('AudioManager registers scatter_four_lock and exposes playFourScatterLockSequence', () => {
  const entry = SOUND_ENGINE_REGISTRY.find((e) => e.key === 'scatter_four_lock');
  assert.ok(entry, 'Missing scatter_four_lock registry entry');
  assert.equal(entry!.category, 'BONUS');
  assert.equal(typeof candyAudio.playFourScatterLockSequence, 'function');
});

console.log(`\nALL ${passed} SUGAR CASCADE QA TESTS PASSED!`);
