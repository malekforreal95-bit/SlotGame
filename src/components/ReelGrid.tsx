import { useEffect, useMemo, useRef, useState } from 'react';
import { GameState, ReelGrid as ReelGridType, SpinCalculationResult } from '../engine/types';
import { PAYLINE_COLORS } from '../engine/PaylineEngine';
import { SYMBOL_DEFINITIONS } from '../engine/SymbolManager';
import { ReelAnimationEngine } from '../engine/ReelAnimationEngine';
import { SlotEngine } from '../engine/SlotEngine';

interface ReelGridProps {
  engine: SlotEngine;
  grid: ReelGridType;
  reelSpinning: [boolean, boolean, boolean, boolean, boolean];
  state: GameState;
  lastResult: SpinCalculationResult | null;
  activePaylinePreview: number | null;
  isBonus: boolean;
}

/**
 * Hosts the isolated 60fps HTML5 Canvas 2D ReelAnimationEngine inside the
 * beveled metallic gold Velora cabinet with subtle mechanical recoil/vibration.
 */
export function ReelGrid({
  engine,
  grid,
  reelSpinning,
  state,
  lastResult,
  activePaylinePreview,
  isBonus,
}: ReelGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animatorRef = useRef<ReelAnimationEngine | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [impulseLevel, setImpulseLevel] = useState<'none' | 'soft' | 'heavy'>('none');
  const impulseTimerRef = useRef<number | null>(null);

  // Mount isolated Canvas 2D physics engine once and bind directly to SlotEngine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const animator = new ReelAnimationEngine(canvas, engine.getSnapshot().grid);
    animatorRef.current = animator;

    engine.attachReelAnimator(animator, (strength) => {
      if (impulseTimerRef.current !== null) {
        window.clearTimeout(impulseTimerRef.current);
      }
      setImpulseLevel(strength >= 0.5 ? 'heavy' : 'soft');
      impulseTimerRef.current = window.setTimeout(() => {
        setImpulseLevel('none');
        impulseTimerRef.current = null;
      }, 170);
    });

    return () => {
      if (impulseTimerRef.current !== null) {
        window.clearTimeout(impulseTimerRef.current);
      }
      engine.attachReelAnimator(null);
      animator.destroy();
      animatorRef.current = null;
    };
  }, [engine]);

  // Keep idle reels synced on reset or session recovery
  useEffect(() => {
    const animator = animatorRef.current;
    if (!animator || animator.isSpinning()) return;
    if (!reelSpinning.some(Boolean)) {
      animator.snapToGrid(grid);
    }
  }, [grid, reelSpinning]);

  const anySpinning = reelSpinning.some(Boolean);
  const isBonusTriggered = state === GameState.BONUS_TRIGGERED;

  const { winCellSet, triggerCellSet, hasActiveHighlight } = useMemo(() => {
    const winSet = new Set<string>();
    const trigSet = new Set<string>();
    if (!lastResult || anySpinning) {
      return { winCellSet: winSet, triggerCellSet: trigSet, hasActiveHighlight: false };
    }
    if (isBonusTriggered || lastResult.scatterWin.triggersBonus) {
      for (const pos of lastResult.scatterWin.triggerPositions) {
        trigSet.add(`${pos.reel}-${pos.row}`);
      }
    }
    if (lastResult.scatterWin.basePayout > 0) {
      for (const pos of lastResult.scatterWin.scatterPositions) {
        winSet.add(`${pos.reel}-${pos.row}`);
      }
    }
    if (activePaylinePreview !== null && lastResult.lineWins[activePaylinePreview]) {
      for (const pos of lastResult.lineWins[activePaylinePreview].positions) {
        winSet.add(`${pos.reel}-${pos.row}`);
      }
    } else {
      for (const line of lastResult.lineWins) {
        for (const pos of line.positions) {
          winSet.add(`${pos.reel}-${pos.row}`);
        }
      }
    }
    return {
      winCellSet: winSet,
      triggerCellSet: trigSet,
      hasActiveHighlight: winSet.size > 0 || trigSet.size > 0,
    };
  }, [lastResult, anySpinning, activePaylinePreview, isBonusTriggered]);

  const activeLineWin =
    !anySpinning && lastResult && activePaylinePreview !== null
      ? lastResult.lineWins[activePaylinePreview]
      : null;

  // Push highlight overlay state straight into the Canvas renderer without triggering DOM rebuilds
  useEffect(() => {
    animatorRef.current?.setHighlightState({
      winCells: winCellSet,
      triggerCells: triggerCellSet,
      hasHighlight: hasActiveHighlight,
      activePaylineIndex: activeLineWin ? activeLineWin.paylineIndex : null,
      isBonusTriggered,
      isBonusMode: isBonus,
    });
  }, [winCellSet, triggerCellSet, hasActiveHighlight, activeLineWin, isBonusTriggered, isBonus]);

  const isBigCameraZoom =
    state === GameState.WIN_PRESENTATION &&
    lastResult &&
    (lastResult.winTier === 'MEGA' || lastResult.winTier === 'SUPER');

  return (
    <div
      ref={frameRef}
      className={`relative w-full max-w-4xl rounded-2xl p-[6px] sm:p-[8px] transition-transform duration-300 ${
        isBonus ? 'velora-cabinet-frame-bonus' : 'velora-cabinet-frame'
      } ${
        impulseLevel === 'heavy'
          ? 'animate-cabinet-heavy'
          : impulseLevel === 'soft'
            ? 'animate-cabinet-soft'
            : ''
      } ${isBigCameraZoom ? 'scale-[1.028]' : 'scale-100'}`}
    >
      {/* Inner obsidian velvet bezel */}
      <div className="relative overflow-hidden rounded-[12px] bg-[#080112] p-1.5 sm:p-2.5 shadow-[inset_0_6px_28px_rgba(0,0,0,0.95)]">
        {/* Overhead royal light wash */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            isBonus
              ? 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(251,191,36,0.28)_0%,rgba(192,38,211,0.18)_46%,transparent_80%)]'
              : 'bg-[radial-gradient(ellipse_at_50%_0%,rgba(168,85,247,0.3)_0%,rgba(88,28,135,0.14)_50%,transparent_80%)]'
          }`}
        />

        {/* Hardware-accelerated 5x3 cylindrical Canvas viewport */}
        <div
          className="relative w-full aspect-[1.82/1] sm:aspect-[1.98/1] md:aspect-[2.12/1] max-h-[52vh]"
          aria-label="5 by 3 slot machine reels"
        >
          <canvas
            ref={canvasRef}
            className="block h-full w-full"
          />
        </div>

        {/* Bottom inline winning line readout strip inside cabinet bezel */}
        <div className="mt-1.5 flex h-6 sm:h-7 items-center justify-center text-center">
          {activeLineWin ? (
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-amber-100">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: PAYLINE_COLORS[activeLineWin.paylineIndex % PAYLINE_COLORS.length] }}
              />
              <span>
                Line {activeLineWin.paylineNumber} · {activeLineWin.matchCount}×{' '}
                {SYMBOL_DEFINITIONS[activeLineWin.symbolId].name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-bold tabular-nums text-yellow-300">
                +{activeLineWin.basePayout.toLocaleString()}
              </span>
            </div>
          ) : lastResult && lastResult.scatterWin.triggersBonus ? (
            <div className="text-xs sm:text-sm font-display font-bold tracking-wider text-amber-300">
              {lastResult.scatterWin.totalTriggerCount} Bonus/Scatter Symbols · 15 Free Spins Activated
            </div>
          ) : lastResult && lastResult.scatterWin.basePayout > 0 && !anySpinning ? (
            <div className="text-xs sm:text-sm font-medium text-amber-200">
              {lastResult.scatterWin.scatterCount}× Scatter Anywhere ·{' '}
              <span className="font-mono font-bold tabular-nums text-yellow-300">
                +{lastResult.scatterWin.basePayout.toLocaleString()}
              </span>
            </div>
          ) : (
            <div className="text-[11px] sm:text-xs text-purple-200/55">
              25 Paylines Active · 4+ Bonus/Scatter Symbols Trigger 15 Free Spins
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
