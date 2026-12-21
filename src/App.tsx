/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronsRight,
  Coins,
  Info,
  Menu,
  Minus,
  Plus,
  Repeat,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { CandyGameController } from './candy/CandyGameController';
import { candyAudio } from './candy/AudioManager';
import {
  formatCredits,
  getBuyFeatureCost,
  getDoubleChancePreviewBet,
  getEffectiveBet,
} from './candy/BetManager';
import { EXTRA_CASINO_ASSETS, SYMBOL_REGISTRY } from './candy/SymbolRegistry';
import { detectDeviceProfile, EngineState, perfManager } from './candy/PerformanceManager';
import {
  AutoplayConfig,
  BetConfig,
  CandySymbol,
  GameMode,
  Grid6x5,
  SettingsConfig,
  SpinSequenceResult,
  WinTier,
  WinningCluster,
} from './candy/types';
import { SugarLogo } from './components/candy/SugarLogo';
import { TumbleBoardCanvas, TumbleBoardHandle } from './components/candy/TumbleBoardCanvas';
import {
  MultiplierBounceEvent,
  MultiplierImpulseKind,
  TumbleMultiplierBox,
} from './components/candy/TumbleMultiplierBox';
import { OfflineIndicator, PWAInstallButton } from './components/candy/PWAInstallButton';
import { SplashIntro } from './components/candy/SplashIntro';
import {
  BonusCinematicKind,
  bonusCinematicManager,
  ScatterOrigin,
} from './candy/BonusCinematicManager';
import { classifyCelebrationLabel } from './candy/TumbleEngine';

const BuyFeatureModal = lazy(() =>
  import('./components/candy/GameModals').then((m) => ({ default: m.BuyFeatureModal })),
);
const AutoplayModal = lazy(() =>
  import('./components/candy/GameModals').then((m) => ({ default: m.AutoplayModal })),
);
const BetModal = lazy(() =>
  import('./components/candy/GameModals').then((m) => ({ default: m.BetModal })),
);
const SettingsModal = lazy(() =>
  import('./components/candy/GameModals').then((m) => ({ default: m.SettingsModal })),
);
const InfoModal = lazy(() =>
  import('./components/candy/GameModals').then((m) => ({ default: m.InfoModal })),
);
const LollipopWipeOverlay = lazy(() =>
  import('./components/candy/CelebrationOverlay').then((m) => ({ default: m.LollipopWipeOverlay })),
);
const BonusOutroOverlay = lazy(() =>
  import('./components/candy/CelebrationOverlay').then((m) => ({ default: m.BonusOutroOverlay })),
);
const WinCelebrationOverlay = lazy(() =>
  import('./components/candy/CelebrationOverlay').then((m) => ({ default: m.WinCelebrationOverlay })),
);
const CinematicBonusOverlay = lazy(() =>
  import('./components/candy/CinematicBonusOverlay').then((m) => ({ default: m.CinematicBonusOverlay })),
);

type ActiveModal = 'NONE' | 'BUY' | 'AUTOPLAY' | 'BET' | 'SETTINGS' | 'INFO';

export default function App() {
  const controllerRef = useRef<CandyGameController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new CandyGameController();
  }
  const controller = controllerRef.current;

  const boardRef = useRef<TumbleBoardHandle | null>(null);
  const gridSlotRef = useRef<HTMLElement | null>(null);
  const hudWrapRef = useRef<HTMLDivElement | null>(null);
  const initialGridRef = useRef<Grid6x5 | null>(null);
  if (!initialGridRef.current) {
    const preview = controller.createPreviewGrid();
    // Ensure the idle landing preview showcases an oversized spiral lollipop strictly inside the reels (zero effect on RNG spins)
    const hasScatter = preview.some((col) => col.some((cell) => cell?.symbol === CandySymbol.SCATTER));
    if (!hasScatter && preview[3]?.[2]) {
      preview[3][2] = { ...preview[3][2], symbol: CandySymbol.SCATTER };
    }
    initialGridRef.current = preview;
  }
  const busyRef = useRef(false);
  const lastTapRef = useRef(0);
  const mountedRef = useRef(true);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wipeTimersRef = useRef<number[]>([]);
  const overlayResolveRef = useRef<(() => void) | null>(null);
  const [gridDims, setGridDims] = useState<{ w: number; h: number }>({ w: 348, h: 290 });
  const [isLandscape, setIsLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(orientation: landscape)').matches
      : false,
  );
  const [freeSpinsBgMounted, setFreeSpinsBgMounted] = useState<boolean>(
    () => controller.getMode() === GameMode.FREE_SPINS,
  );

  const [showSplash, setShowSplash] = useState<boolean>(() => !controller.getSettings().hideSplash);
  const [credits, setCredits] = useState<number>(() => controller.getCredits());
  const [betConfig, setBetConfig] = useState<BetConfig>(() => controller.getBetConfig());
  const [settings, setSettings] = useState<SettingsConfig>(() => controller.getSettings());
  const [mode, setMode] = useState<GameMode>(() => controller.getMode());
  const [bonusSpinsLeft, setBonusSpinsLeft] = useState<number>(
    () => controller.getBonusState()?.spinsLeft ?? 0,
  );
  const [bonusTotalWin, setBonusTotalWin] = useState<number>(
    () => controller.getBonusState()?.cumulativeWin ?? 0,
  );
  const [lastWin, setLastWin] = useState<number>(0);
  const [autoplay, setAutoplay] = useState<AutoplayConfig>(() => controller.getAutoplayConfig());
  const [isSpinning, setIsSpinning] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>('NONE');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [statusLine, setStatusLine] = useState<string>('READY TO SPIN');
  const [tumbleCount, setTumbleCount] = useState<number>(0);
  const [tumbleBanner, setTumbleBanner] = useState<{
    visible: boolean;
    baseWin: number;
    multSum: number;
    finalWin: number;
    multiplied: boolean;
  }>({ visible: false, baseWin: 0, multSum: 0, finalWin: 0, multiplied: false });
  const [multiplierBox, setMultiplierBox] = useState<{
    targetValue: number;
    displayValue: number;
    lastAdded: number | null;
    equation: string;
    pulseKey: number;
  }>({ targetValue: 0, displayValue: 0, lastAdded: null, equation: '', pulseKey: 0 });
  const [multBounce, setMultBounce] = useState<MultiplierBounceEvent | null>(null);
  const multBounceSeqRef = useRef<number>(0);
  const multDisplayRef = useRef<number>(0);
  const multClearTimerRef = useRef<number | null>(null);

  const triggerMultiplierBounce = useCallback(
    (kind: MultiplierImpulseKind, value: number, col?: number) => {
      multBounceSeqRef.current += 1;
      setMultBounce({ seq: multBounceSeqRef.current, kind, value, col });
    },
    [],
  );

  const [wipeVisible, setWipeVisible] = useState(false);
  const [cinematic, setCinematic] = useState<{
    visible: boolean;
    requestId: string;
    kind: BonusCinematicKind;
    spinsAwarded: number;
    origins: ScatterOrigin[];
  }>({ visible: false, requestId: '', kind: 'activation', spinsAwarded: 10, origins: [] });
  const cinematicCallbacksRef = useRef<{
    onSwitchWorld: () => void;
    onComplete: () => void;
  } | null>(null);
  const [bonusOutro, setBonusOutro] = useState<{
    visible: boolean;
    totalWin: number;
    totalSpins: number;
  }>({ visible: false, totalWin: 0, totalSpins: 10 });
  const [celebration, setCelebration] = useState<{
    visible: boolean;
    tier: WinTier;
    amount: number;
    baseBet: number;
    autoSkipFast: boolean;
  }>({ visible: false, tier: WinTier.NONE, amount: 0, baseBet: 2, autoSkipFast: false });

  useEffect(() => {
    candyAudio.configure({
      soundEnabled: settings.soundEnabled,
      musicEnabled: settings.musicEnabled,
      masterVolume: settings.masterVolume,
      sfxVolume: settings.sfxVolume,
      musicVolume: settings.musicVolume,
    });
  }, [
    settings.soundEnabled,
    settings.musicEnabled,
    settings.masterVolume,
    settings.sfxVolume,
    settings.musicVolume,
  ]);

  useEffect(() => {
    candyAudio.setFreeSpinsMusic(mode === GameMode.FREE_SPINS);
  }, [mode]);

  useEffect(() => {
    const target = multiplierBox.targetValue;
    const from = multDisplayRef.current;
    if (target === from) return;
    if (settings.reducedMotion || target < from) {
      multDisplayRef.current = target;
      setMultiplierBox((prev) => (prev.displayValue === target ? prev : { ...prev, displayValue: target }));
      return;
    }

    const start = performance.now();
    const duration = 320;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      multDisplayRef.current = next;
      setMultiplierBox((prev) => (prev.displayValue === next ? prev : { ...prev, displayValue: next }));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        multDisplayRef.current = target;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [multiplierBox.targetValue, settings.reducedMotion]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (multClearTimerRef.current !== null) window.clearTimeout(multClearTimerRef.current);
      for (const id of wipeTimersRef.current) window.clearTimeout(id);
      wipeTimersRef.current = [];
      candyAudio.stopAll();
    };
  }, []);

  // Track orientation via matchMedia so only the active background JPEG is fetched on boot
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(orientation: landscape)');
    const onChange = (e: MediaQueryListEvent) => setIsLandscape(e.matches);
    setIsLandscape(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Mount Free Spins background when entering bonus, or warm quietly during idle on normal networks
  useEffect(() => {
    if (mode === GameMode.FREE_SPINS || cinematic.visible) {
      setFreeSpinsBgMounted(true);
      return;
    }
    if (freeSpinsBgMounted || detectDeviceProfile().saveData) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => setFreeSpinsBgMounted(true), { timeout: 5000 });
      return () => win.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => setFreeSpinsBgMounted(true), 3500);
    return () => window.clearTimeout(id);
  }, [mode, cinematic.visible, freeSpinsBgMounted]);

  // Exact mathematical 6:5 aspect fitter inside available single-screen area
  useEffect(() => {
    const el = gridSlotRef.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const hudH = hudWrapRef.current ? hudWrapRef.current.getBoundingClientRect().height : 64;
      const isPortrait = window.innerHeight >= window.innerWidth;
      const availW = Math.max(240, r.width - 2);
      const availH = Math.max(190, r.height - hudH - 12);
      // Fill ~97-98% of available phone width; allow taller portrait reel cells (up to 1.02×width, cell ratio <= 1.22)
      // while TumbleBoardCanvas renders symbols using Math.min(cellW, cellH) with zero stretching or distortion.
      const maxH = isPortrait ? availW * 1.02 : availW / 1.2;
      const targetH = Math.min(availH, maxH);
      const w = Math.floor(Math.min(availW, targetH * 1.2));
      const h = Math.floor(Math.min(availH, Math.max(w / 1.2, targetH)));
      setGridDims((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('orientationchange', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', fit);
    };
  }, []);

  const flashToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const vibrate = useCallback(
    (ms: number) => {
      if (!settings.vibration) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(ms);
        } catch {
          // Ignore unsupported haptic APIs
        }
      }
    },
    [settings.vibration],
  );

  const waitForOverlayDismiss = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      overlayResolveRef.current = resolve;
    });
  }, []);

  const dismissOverlay = useCallback(() => {
    candyAudio.playClick();
    const fn = overlayResolveRef.current;
    overlayResolveRef.current = null;
    if (fn) fn();
  }, []);

  const triggerWipeTransition = useCallback(async (targetMode: GameMode) => {
    candyAudio.playLollipopWipe();
    setWipeVisible(true);
    await new Promise<void>((resolve) => {
      const id = window.setTimeout(resolve, 620);
      wipeTimersRef.current.push(id);
    });
    if (!mountedRef.current) return;
    setMode(targetMode);
    await new Promise<void>((resolve) => {
      const id = window.setTimeout(resolve, 820);
      wipeTimersRef.current.push(id);
    });
    if (!mountedRef.current) return;
    wipeTimersRef.current = [];
    setWipeVisible(false);
  }, []);

  const playBonusCinematic = useCallback(
    (
      requestId: string,
      kind: BonusCinematicKind,
      spinsAwarded: number,
      onSwitchWorld: () => void,
    ): Promise<void> => {
      // Single-instance guard: never run two bonus cinematics concurrently
      if (bonusCinematicManager.isActive()) {
        onSwitchWorld();
        return Promise.resolve();
      }
      const origins = boardRef.current?.getScatterScreenRects() ?? [];
      boardRef.current?.setHideScatters(true);

      return new Promise((resolve) => {
        let resolved = false;
        const finish = () => {
          if (resolved) return;
          resolved = true;
          cinematicCallbacksRef.current = null;
          boardRef.current?.setHideScatters(false);
          setCinematic((prev) => ({ ...prev, visible: false }));
          resolve();
        };

        cinematicCallbacksRef.current = {
          onSwitchWorld,
          onComplete: finish,
        };

        setCinematic({
          visible: true,
          requestId,
          kind,
          spinsAwarded,
          origins,
        });
      });
    },
    [],
  );

  const playSequenceAndSettle = useCallback(
    (result: SpinSequenceResult): Promise<void> => {
      return new Promise((resolve) => {
        setStatusLine('SPINNING...');
        setTumbleCount(0);
        if (multClearTimerRef.current !== null) {
          window.clearTimeout(multClearTimerRef.current);
          multClearTimerRef.current = null;
        }
        multDisplayRef.current = 0;
        setMultiplierBox({ targetValue: 0, displayValue: 0, lastAdded: null, equation: '', pulseKey: 0 });
        setMultBounce(null);
        setTumbleBanner({
          visible: false,
          baseWin: 0,
          multSum: 0,
          finalWin: 0,
          multiplied: false,
        });

        const handle = boardRef.current;
        if (!handle) {
          resolve();
          return;
        }

        handle.playSpinSequence(result, {
          onStepWin: (_stepWin, cumulative, clusters: WinningCluster[], tumbleStep?: number) => {
            if (typeof tumbleStep === 'number' && tumbleStep >= 0) {
              setTumbleCount(tumbleStep);
            } else if (clusters.length > 0) {
              setTumbleCount((prev) => prev + 1);
            }
            if (cumulative > 0) {
              setLastWin(cumulative);
              setTumbleBanner({
                visible: true,
                baseWin: cumulative,
                multSum: 0,
                finalWin: cumulative,
                multiplied: false,
              });
              if (clusters.length > 0) {
                const top = clusters[0];
                setStatusLine(`${top.count}× ${SYMBOL_REGISTRY[top.symbol].name.toUpperCase()} +${formatCredits(top.payout)}`);
              }
            }
          },
          onMultiplierBombLand: (bombValue, col) => {
            triggerMultiplierBounce('land', bombValue, col);
          },
          onMultiplierAdd: (runningSum, bombValue, _bombIndex, _totalBombs) => {
            triggerMultiplierBounce('add', bombValue);
            const prevSum = runningSum - bombValue;
            const equation =
              prevSum > 0 ? `X${prevSum} + X${bombValue} = X${runningSum}` : `X${bombValue}`;
            setMultiplierBox((prev) => ({
              ...prev,
              targetValue: runningSum,
              lastAdded: bombValue,
              equation,
              pulseKey: prev.pulseKey + 1,
            }));
            if (multClearTimerRef.current !== null) {
              window.clearTimeout(multClearTimerRef.current);
            }
            multClearTimerRef.current = window.setTimeout(() => {
              setMultiplierBox((prev) => ({ ...prev, lastAdded: null }));
              multClearTimerRef.current = null;
            }, 460);
            setTumbleBanner((prev) => ({
              ...prev,
              visible: true,
              multSum: runningSum,
              finalWin: Math.round((prev.baseWin * runningSum + Number.EPSILON) * 100) / 100,
            }));
            vibrate(22);
          },
          onFinalMultipliedWin: (baseWin, multSum, finalWin) => {
            if (multClearTimerRef.current !== null) {
              window.clearTimeout(multClearTimerRef.current);
              multClearTimerRef.current = null;
            }
            multDisplayRef.current = multSum;
            setMultiplierBox((prev) => ({
              targetValue: multSum,
              displayValue: multSum,
              lastAdded: null,
              equation: prev.equation || `X${multSum}`,
              pulseKey: prev.pulseKey + 1,
            }));
            setLastWin(finalWin);
            setTumbleBanner({
              visible: true,
              baseWin,
              multSum,
              finalWin,
              multiplied: true,
            });
            setStatusLine(`${formatCredits(baseWin)} × X${multSum} = ${formatCredits(finalWin)}`);
            triggerMultiplierBounce('final', multSum);
            vibrate(42);
          },
          onSequenceComplete: () => {
            resolve();
          },
        });
      });
    },
    [vibrate, triggerMultiplierBounce],
  );

  const runSpinCycleRef = useRef<(buyFeature?: boolean) => Promise<void>>(async () => {});

  const runSpinCycle = useCallback(
    async (isBuyFeature = false) => {
      if (busyRef.current) return;
      candyAudio.unlock();
      const spinStartMs = performance.now();

      const inBonus = controller.getMode() === GameMode.FREE_SPINS;
      const outcome = inBonus
        ? controller.executeFreeSpin()
        : isBuyFeature
          ? controller.executeBuyFeature()
          : controller.executeBaseSpin();

      if (!outcome.ok || !outcome.result) {
        if (outcome.error === 'INSUFFICIENT_CREDITS') {
          controller.getAutoplayManager().stop();
          setAutoplay(controller.getAutoplayConfig());
          flashToast('Insufficient credits! Adjust bet or refill.');
        } else if (outcome.error === 'DOUBLE_CHANCE_ACTIVE') {
          flashToast('Turn Double Chance OFF to Buy Feature.');
        }
        return;
      }

      perfManager.recordSpinDuration(performance.now() - spinStartMs);
      busyRef.current = true;
      setIsSpinning(true);
      setLastWin(0);
      setCredits(outcome.creditsAfterDebit ?? controller.getCredits());
      if (inBonus && typeof outcome.bonusSpinsLeft === 'number') {
        setBonusSpinsLeft(outcome.bonusSpinsLeft);
      }

      try {
        const result = outcome.result;
        await playSequenceAndSettle(result);

        const settled = controller.settleSpinResult(result);
        setCredits(settled.credits);
        setLastWin(result.finalWin);

        if (result.finalWin > 0) {
          setStatusLine(
            result.scatterWin > 0
              ? `${result.scatterCount}× SCATTER · WIN ${formatCredits(result.finalWin)}`
              : `WIN ${formatCredits(result.finalWin)}`,
          );
        } else {
          setStatusLine(inBonus ? `FREE SPINS LEFT ${controller.getBonusState()?.spinsLeft ?? 0}` : 'READY TO SPIN');
        }

        if (inBonus || settled.bonusStarted) {
          setBonusTotalWin(settled.bonusCumulativeWin);
        }

        const autoCfg = controller.getAutoplayConfig();
        const shouldSkipFast = autoCfg.enabled && autoCfg.skipScreens;

        if (result.winTier !== WinTier.NONE) {
          perfManager.transitionTo(EngineState.WIN_PRESENTATION);
          const winLabel = classifyCelebrationLabel(result.finalWin, result.baseBet);
          candyAudio.playWinLabelCelebration(winLabel);
          vibrate(85);
          setCelebration({
            visible: true,
            tier: result.winTier,
            amount: result.finalWin,
            baseBet: result.baseBet,
            autoSkipFast: shouldSkipFast,
          });
          await waitForOverlayDismiss();
          setCelebration({
            visible: false,
            tier: WinTier.NONE,
            amount: 0,
            baseBet: result.baseBet,
            autoSkipFast: false,
          });
        }

        if (settled.bonusStarted) {
          perfManager.transitionTo(EngineState.BONUS_START);
          controller.getAutoplayManager().stop();
          setAutoplay(controller.getAutoplayConfig());
          setStatusLine('BONUS ACTIVATED!');
          const bs = controller.getBonusState();
          const awarded = bs?.spinsLeft ?? result.awardedFreeSpins;
          await playBonusCinematic(
            `act_${result.spinId}`,
            'activation',
            awarded,
            () => {
              setMode(GameMode.FREE_SPINS);
              setBonusSpinsLeft(awarded);
              setBonusTotalWin(bs?.cumulativeWin ?? result.finalWin);
            },
          );
          perfManager.transitionTo(EngineState.FREE_SPINS);
          setStatusLine(`FREE SPINS LEFT ${awarded}`);
          busyRef.current = false;
          if (!mountedRef.current) return;
          setIsSpinning(false);
          if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
          autoTimerRef.current = setTimeout(() => {
            autoTimerRef.current = null;
            if (mountedRef.current) void runSpinCycleRef.current(false);
          }, 520);
          return;
        }

        if (result.retriggeredFreeSpins) {
          const nextLeft = controller.getBonusState()?.spinsLeft ?? bonusSpinsLeft;
          setStatusLine(`+${result.awardedFreeSpins} FREE SPINS!`);
          await playBonusCinematic(
            `retrig_${result.spinId}`,
            'retrigger',
            result.awardedFreeSpins,
            () => {
              setBonusSpinsLeft(nextLeft);
            },
          );
          setBonusSpinsLeft(nextLeft);
          setStatusLine(`FREE SPINS LEFT ${nextLeft}`);
        }

        if (settled.bonusCompleted && settled.bonusSummary) {
          perfManager.transitionTo(EngineState.BONUS_END);
          candyAudio.playBigWinFanfare();
          setBonusOutro({
            visible: true,
            totalWin: settled.bonusSummary.totalWin,
            totalSpins: settled.bonusSummary.totalSpins,
          });
          await waitForOverlayDismiss();
          setBonusOutro({ visible: false, totalWin: 0, totalSpins: 10 });
          await triggerWipeTransition(GameMode.BASE);
          setTumbleCount(0);
          multDisplayRef.current = 0;
          setMultiplierBox({ targetValue: 0, displayValue: 0, lastAdded: null, equation: '', pulseKey: 0 });
          setMultBounce(null);
          setTumbleBanner({ visible: false, baseWin: 0, multSum: 0, finalWin: 0, multiplied: false });
          setBonusSpinsLeft(0);
          setBonusTotalWin(0);
          setStatusLine('READY TO SPIN');
          perfManager.transitionTo(EngineState.IDLE);
          busyRef.current = false;
          setIsSpinning(false);
          return;
        }

        perfManager.transitionTo(
          controller.getMode() === GameMode.FREE_SPINS ? EngineState.FREE_SPINS : EngineState.IDLE,
        );
        busyRef.current = false;
        if (!mountedRef.current) return;
        setIsSpinning(false);

        if (controller.getMode() === GameMode.FREE_SPINS) {
          const delay = settings.turboSpin ? 200 : settings.quickSpin ? 360 : 580;
          if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
          autoTimerRef.current = setTimeout(() => {
            autoTimerRef.current = null;
            if (mountedRef.current) void runSpinCycleRef.current(false);
          }, delay);
          return;
        }

        if (controller.getAutoplayConfig().enabled) {
          controller.getAutoplayManager().decrement();
          const check = controller
            .getAutoplayManager()
            .checkStopConditions(result, controller.getCredits(), controller.getEffectiveBet());
          if (check.shouldStop) {
            controller.getAutoplayManager().stop();
            setAutoplay(controller.getAutoplayConfig());
            if (check.reason === 'INSUFFICIENT_CREDITS') {
              flashToast('Autoplay stopped: insufficient credits.');
            } else if (check.reason === 'BIG_WIN') {
              flashToast('Autoplay stopped on Big Win!');
            }
            return;
          }
          setAutoplay(controller.getAutoplayConfig());
          const delay = autoCfg.turboSpin ? 180 : autoCfg.quickSpin ? 320 : 520;
          if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
          autoTimerRef.current = setTimeout(() => {
            autoTimerRef.current = null;
            if (mountedRef.current) void runSpinCycleRef.current(false);
          }, delay);
        }
      } catch (err) {
        perfManager.recordError(err);
        perfManager.forceRecoverTo(
          controller.getMode() === GameMode.FREE_SPINS ? EngineState.FREE_SPINS : EngineState.IDLE,
        );
        busyRef.current = false;
        setIsSpinning(false);
      }
    },
    [
      bonusSpinsLeft,
      controller,
      flashToast,
      playBonusCinematic,
      playSequenceAndSettle,
      settings.quickSpin,
      settings.turboSpin,
      triggerWipeTransition,
      vibrate,
      waitForOverlayDismiss,
    ],
  );

  runSpinCycleRef.current = runSpinCycle;

  // Debounced tap handler preventing accidental rapid double-spins on Android touch screens
  const handlePrimarySpinTap = () => {
    const now = performance.now();
    if (now - lastTapRef.current < 110) return;
    lastTapRef.current = now;
    candyAudio.unlock();

    if (cinematic.visible || bonusCinematicManager.isActive()) {
      return;
    }

    if (isSpinning) {
      boardRef.current?.skipAnimation();
      return;
    }
    if (autoplay.enabled) {
      controller.getAutoplayManager().stop();
      setAutoplay(controller.getAutoplayConfig());
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      candyAudio.playClick();
      return;
    }
    void runSpinCycle(false);
  };

  const keyHandlerStateRef = useRef<{
    blocked: boolean;
    onTap: () => void;
  }>({ blocked: false, onTap: handlePrimarySpinTap });
  keyHandlerStateRef.current = {
    blocked: showSplash || activeModal !== 'NONE' || cinematic.visible || bonusOutro.visible || celebration.visible,
    onTap: handlePrimarySpinTap,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (keyHandlerStateRef.current.blocked) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        keyHandlerStateRef.current.onTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleUpdateSettings = (partial: Partial<SettingsConfig>) => {
    setSettings(controller.updateSettings(partial));
  };

  const handleStepBet = (dir: 1 | -1) => {
    candyAudio.playClick();
    setBetConfig(controller.stepBet(dir));
  };

  const handleToggleDoubleChance = () => {
    if (isSpinning || mode === GameMode.FREE_SPINS) return;
    candyAudio.playClick();
    setBetConfig(controller.toggleDoubleChance());
  };

  const handleConfirmBuyFeature = () => {
    setActiveModal('NONE');
    void runSpinCycle(true);
  };

  const handleStartAutoplay = (cfg: Partial<AutoplayConfig>, totalSpins: number) => {
    candyAudio.playClick();
    if (cfg.turboSpin !== undefined || cfg.quickSpin !== undefined) {
      handleUpdateSettings({
        turboSpin: cfg.turboSpin ?? settings.turboSpin,
        quickSpin: cfg.quickSpin ?? settings.quickSpin,
      });
    }
    setAutoplay(controller.getAutoplayManager().start(cfg, totalSpins, controller.getCredits()));
    setActiveModal('NONE');
    void runSpinCycle(false);
  };

  const inBonus = mode === GameMode.FREE_SPINS;
  const effectiveBet = getEffectiveBet(betConfig);
  const buyCost = getBuyFeatureCost(betConfig);
  const doublePreviewBet = getDoubleChancePreviewBet(betConfig);
  const betLocked = isSpinning || inBonus || autoplay.enabled;

  // Compact reusable Header, Feature, Control, and Status blocks shared seamlessly between Portrait & Landscape!
  const headerBlock = (
    <header className="flex w-full items-center justify-between gap-2 shrink-0 min-h-[38px]">
      <button
        type="button"
        onClick={() => {
          candyAudio.unlock();
          handleUpdateSettings({ soundEnabled: !settings.soundEnabled });
        }}
        className="luxury-round-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#a61c62] cursor-pointer"
        aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
      >
        {settings.soundEnabled ? (
          <Volume2 className="h-[18px] w-[18px]" strokeWidth={2.4} />
        ) : (
          <VolumeX className="h-[18px] w-[18px] text-rose-500" strokeWidth={2.4} />
        )}
      </button>

      <SugarLogo compact className="min-w-0 flex-1" />

      <div className="flex items-center gap-1.5 shrink-0">
        <PWAInstallButton variant="icon" />
        <button
          type="button"
          onClick={() => {
            candyAudio.unlock();
            candyAudio.playClick();
            setActiveModal('SETTINGS');
          }}
          className="luxury-round-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#a61c62] cursor-pointer"
          aria-label="System settings"
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={2.4} />
        </button>
      </div>
    </header>
  );

  const featureBlock = !inBonus ? (
    <section className="grid w-full grid-cols-2 gap-2 shrink-0" aria-label="Feature controls">
      <button
        type="button"
        disabled={betLocked || betConfig.doubleChance}
        onClick={() => {
          candyAudio.unlock();
          candyAudio.playClick();
          setActiveModal('BUY');
        }}
        className="buy-feature-luxury flex flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-center transition active:scale-95 disabled:opacity-45 disabled:grayscale-[0.4] disabled:cursor-not-allowed cursor-pointer"
      >
        <span className="relative z-10 text-[10px] font-black tracking-wider text-white drop-shadow-[0_1px_1px_rgba(128,10,64,0.65)] leading-none">
          BUY FEATURE
        </span>
        <span className="relative z-10 candy-font font-mono text-[17px] sm:text-[18px] font-bold leading-tight text-[#fff8b5] drop-shadow-[0_2px_2px_rgba(128,10,64,0.72)]">
          {formatCredits(buyCost)}
        </span>
      </button>

      <button
        type="button"
        disabled={betLocked}
        onClick={handleToggleDoubleChance}
        className="double-chance-luxury flex flex-col items-center justify-center rounded-2xl px-2 py-1 text-center transition active:scale-95 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
      >
        <div className="relative z-10 text-[9.5px] font-black tracking-wide text-white drop-shadow-[0_1px_1px_rgba(10,82,18,0.65)] leading-tight">
          BET <span className="font-mono text-[#fff8b5]">{formatCredits(doublePreviewBet)}</span> · 2× CHANCE
        </div>
        <div className="relative z-10 mt-0.5 flex items-center gap-1 rounded-full bg-[#0e5c15]/40 px-2 py-0.5">
          <span
            className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${
              betConfig.doubleChance ? 'bg-[#ffe866] text-[#145900]' : 'bg-white text-[#1b7a00]'
            }`}
          >
            <ArrowRight className="h-2.5 w-2.5" strokeWidth={3.5} />
          </span>
          <span className="text-[9.5px] font-black tracking-wider text-white min-w-[20px]">
            {betConfig.doubleChance ? 'ON' : 'OFF'}
          </span>
        </div>
      </button>
    </section>
  ) : (
    <section
      className="luxury-status-strip flex w-full items-center justify-between rounded-2xl px-3 py-1.5 shrink-0"
      aria-label="Free Spins progress"
    >
      <div className="text-[11px] font-black tracking-wider text-[#b51c6c]">
        FREE SPINS <span className="ml-1 font-mono text-[15px] text-[#e06a00]">{bonusSpinsLeft}</span>
      </div>
      <div className="text-[11px] font-black tracking-wider text-[#6f2c5b]">
        BONUS <span className="ml-1 font-mono text-[15px] text-[#16912a]">{formatCredits(bonusTotalWin)}</span>
      </div>
    </section>
  );

  const mainControlsBlock = (
    <section
      className="flex w-full items-center justify-between gap-1.5 px-0.5 shrink-0"
      aria-label="Main game controls"
    >
      {/* Left utility cluster: Autoplay & Bet- */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={inBonus}
          onClick={() => {
            candyAudio.unlock();
            candyAudio.playClick();
            if (autoplay.enabled) {
              controller.getAutoplayManager().stop();
              setAutoplay(controller.getAutoplayConfig());
            } else {
              setActiveModal('AUTOPLAY');
            }
          }}
          className={`luxury-round-btn flex h-10 w-10 items-center justify-center rounded-full cursor-pointer disabled:opacity-40 ${
            autoplay.enabled
              ? '!bg-gradient-to-b !from-[#ff6ec2] !to-[#e01470] !border-[#fffdf5] !text-white'
              : 'text-[#a61c62]'
          }`}
          aria-label="Autoplay settings"
        >
          <Repeat className="h-[18px] w-[18px]" strokeWidth={2.4} />
        </button>

        <button
          type="button"
          disabled={betLocked}
          onClick={() => handleStepBet(-1)}
          className="luxury-round-btn flex h-10 w-10 items-center justify-center rounded-full text-[#a61c62] disabled:opacity-35 cursor-pointer"
          aria-label="Decrease bet"
        >
          <Minus className="h-5 w-5" strokeWidth={2.8} />
        </button>
      </div>

      {/* Central Glossy Candy Spin Button */}
      <button
        type="button"
        onClick={handlePrimarySpinTap}
        className="spin-btn-luxury flex h-[60px] w-[60px] sm:h-[66px] sm:w-[66px] shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 cursor-pointer"
        aria-label={isSpinning ? 'Skip animation' : autoplay.enabled ? 'Stop autoplay' : 'Spin'}
      >
        {isSpinning ? (
          <Square className="relative z-10 h-6 w-6 fill-white text-white drop-shadow-[0_2px_3px_rgba(150,14,68,0.55)]" strokeWidth={2.2} />
        ) : autoplay.enabled ? (
          <div className="relative z-10 flex flex-col items-center leading-none">
            <span className="candy-font font-mono text-[19px] font-bold text-[#fffde0] drop-shadow-[0_2px_3px_rgba(140,22,68,0.7)]">
              {autoplay.remainingSpins}
            </span>
            <span className="text-[7.5px] font-black tracking-widest text-white">STOP</span>
          </div>
        ) : (
          <RotateCw
            className="relative z-10 h-8 w-8 drop-shadow-[0_2px_3px_rgba(148,28,68,0.52)]"
            strokeWidth={2.9}
          />
        )}
      </button>

      {/* Right utility cluster: Bet+, Turbo/Quick toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={betLocked}
          onClick={() => handleStepBet(1)}
          className="luxury-round-btn flex h-10 w-10 items-center justify-center rounded-full text-[#a61c62] disabled:opacity-35 cursor-pointer"
          aria-label="Increase bet"
        >
          <Plus className="h-5 w-5" strokeWidth={2.8} />
        </button>

        <div className="flex flex-col overflow-hidden rounded-xl border-2 border-[#fffaf2] bg-[#fff5fa]/92 shadow-[0_3px_10px_rgba(168,62,114,0.24)]">
          <button
            type="button"
            onClick={() => {
              candyAudio.playClick();
              const nextQuick = !settings.quickSpin;
              handleUpdateSettings({
                quickSpin: nextQuick,
                turboSpin: nextQuick ? settings.turboSpin : false,
              });
            }}
            className={`flex h-5 w-9 items-center justify-center transition cursor-pointer ${
              settings.quickSpin && !settings.turboSpin
                ? 'bg-gradient-to-b from-[#ffc933] to-[#ff8514] text-white'
                : 'text-[#a63e72]'
            }`}
            aria-label="Toggle Quick Spin"
          >
            <ChevronsRight className="h-3.5 w-3.5" strokeWidth={2.8} />
          </button>
          <div className="h-[1px] w-full bg-[#f5bdd9]" />
          <button
            type="button"
            onClick={() => {
              candyAudio.playClick();
              const nextTurbo = !settings.turboSpin;
              handleUpdateSettings({
                turboSpin: nextTurbo,
                quickSpin: nextTurbo ? true : settings.quickSpin,
              });
            }}
            className={`flex h-5 w-9 items-center justify-center transition cursor-pointer ${
              settings.turboSpin
                ? 'bg-gradient-to-b from-[#ff6ec2] to-[#e61775] text-white'
                : 'text-[#a63e72]'
            }`}
            aria-label="Toggle Turbo Spin"
          >
            <Zap className="h-3 w-3" strokeWidth={2.8} />
          </button>
        </div>
      </div>
    </section>
  );

  const statusBarBlock = (
    <footer
      className="luxury-status-strip flex w-full items-center justify-between gap-2 rounded-2xl px-2.5 py-1.5 shrink-0"
      aria-label="Credit, bet, win, and info bar"
    >
      <div className="flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={() => {
            candyAudio.unlock();
            candyAudio.playClick();
            setActiveModal('INFO');
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ffe6f2] border border-[#f5a8ce] text-[#b01c68] cursor-pointer hover:bg-[#ffd6ea] transition"
          aria-label="Game info and paytable"
        >
          <Info className="h-[15px] w-[15px]" strokeWidth={2.4} />
        </button>

        <button
          type="button"
          disabled={inBonus}
          onClick={() => {
            candyAudio.unlock();
            candyAudio.playClick();
            setActiveModal('BET');
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fff1d6] border border-[#f7c86a] text-[#b86200] disabled:opacity-40 cursor-pointer hover:bg-[#ffe7b8] transition"
          aria-label="Bet settings"
        >
          <Coins className="h-[15px] w-[15px]" strokeWidth={2.4} />
        </button>
      </div>

      <div className="flex flex-1 items-center justify-around gap-1.5 text-center leading-none min-w-0">
        <div className="min-w-0">
          <div className="text-[8px] font-black tracking-wider text-[#c45b00]">CREDIT</div>
          <div className="font-mono text-[11px] sm:text-[12px] font-extrabold text-[#471638] truncate">
            {formatCredits(credits)}
          </div>
        </div>
        <div className="h-5 w-[1px] bg-[#f2bed7] shrink-0" />
        <div className="min-w-0">
          <div className="text-[8px] font-black tracking-wider text-[#c41b72]">BET</div>
          <div className="font-mono text-[11px] sm:text-[12px] font-extrabold text-[#471638] truncate">
            {formatCredits(effectiveBet)}
          </div>
        </div>
        <div className="h-5 w-[1px] bg-[#f2bed7] shrink-0" />
        <div className="min-w-0">
          <div className="text-[8px] font-black tracking-wider text-[#198c2b]">WIN</div>
          <div
            className={`font-mono text-[11px] sm:text-[12px] font-extrabold truncate ${
              lastWin > 0 ? 'text-[#158c27]' : 'text-[#875074]'
            }`}
          >
            {formatCredits(lastWin)}
          </div>
        </div>
      </div>
    </footer>
  );

  return (
    <div className="relative h-[100dvh] w-[100dvw] overflow-hidden bg-[#ffeef5] safe-shell !px-1 landscape:!px-3 flex items-center justify-center">
      {/* Main Bright Sweet Bonanza Candy Fantasy World — renders only active orientation JPEG */}
      <img
        src={isLandscape ? EXTRA_CASINO_ASSETS.bgMainWide : EXTRA_CASINO_ASSETS.bgMain}
        alt={isLandscape ? 'Wide pastel candy fantasy kingdom' : 'Bright pastel candy fantasy kingdom'}
        decoding="async"
        fetchPriority="high"
        referrerPolicy="no-referrer"
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
          inBonus ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {/* Free Spins Pastel Snowy Candy Kingdom — deferred until idle or bonus */}
      {freeSpinsBgMounted && (
        <img
          src={EXTRA_CASINO_ASSETS.bgFreeSpins}
          alt="Pastel snowy candy kingdom"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
            inBonus ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      {/* Subtle sunlit airy wash so foreground stays crisp without darkening the candy sky */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#fffaf5]/16 via-transparent to-[#ffe8f2]/20" />

      {/* ─── STRICT ORDER: Logo → Unified HUD Box → Giant 6×5 Grid → Bonus/Feature Bar → Controls → Credit/Bet/Win ─── */}
      <div className="relative z-10 h-full w-full max-w-[480px] flex flex-col justify-between gap-1.5 landscape:max-w-[1180px] landscape:grid landscape:grid-cols-[minmax(0,1fr)_274px] landscape:items-center landscape:gap-4">
        {/* 1. VELORA SLOTS X1000 Header Logo & Audio/Menu Buttons */}
        <div className="landscape:hidden px-1">{headerBlock}</div>

        {/* 2. ONE Unified HUD Box + 3. Enlarged Central 6×5 Game Grid (locked tightly together with zero floating gap) */}
        <main
          ref={gridSlotRef}
          className="relative flex-1 min-h-0 min-w-0 w-full h-full flex flex-col items-center justify-center gap-1.5 overflow-hidden"
        >
          <div ref={hudWrapRef} className="flex w-full justify-center shrink-0">
            <TumbleMultiplierBox
              tumbleCount={tumbleCount}
              statusLine={statusLine}
              baseWin={tumbleBanner.baseWin}
              finalWin={tumbleBanner.finalWin}
              bannerVisible={tumbleBanner.visible}
              displayMultiplier={multiplierBox.displayValue}
              targetMultiplier={multiplierBox.targetValue}
              equation={multiplierBox.equation}
              pulseKey={multiplierBox.pulseKey}
              bounceEvent={multBounce}
              reducedMotion={settings.reducedMotion}
              panelWidth={gridDims.w}
            />
          </div>

          {/* Enlarged playable reel box targeting 96–98% of available mobile width */}
          <div
            className={`relative shrink-0 rounded-[14px] p-[3px] overflow-hidden transition-shadow duration-500 ${
              inBonus ? 'royal-grid-frame-bonus' : 'royal-grid-frame'
            }`}
            style={{ width: `${gridDims.w}px`, height: `${gridDims.h}px` }}
          >
            <TumbleBoardCanvas
              ref={boardRef}
              mode={mode}
              initialGrid={initialGridRef.current}
              quickSpin={settings.quickSpin}
              turboSpin={settings.turboSpin}
              reducedMotion={settings.reducedMotion}
              batterySaver={settings.batterySaver}
              onTapBoard={() => {
                if (isSpinning) boardRef.current?.skipAnimation();
              }}
            />
          </div>
        </main>

        {/* 4. Free Spins / Feature Strip, 5. Main Controls & SPIN, 6. Credit / Bet / Win */}
        <div className="flex flex-col gap-1.5 px-1 shrink-0 landscape:h-full landscape:justify-center landscape:gap-3 landscape:px-0 landscape:py-1">
          <div className="hidden landscape:block">{headerBlock}</div>
          {featureBlock}
          {mainControlsBlock}
          {statusBarBlock}
        </div>
      </div>

      <OfflineIndicator />

      {toastMsg && (
        <div className="pointer-events-none fixed top-12 z-40 rounded-full bg-[#fffdf9]/95 border-2 border-[#ff98c8] px-4 py-1.5 text-[11.5px] font-extrabold text-[#7d1850] shadow-[0_6px_18px_rgba(168,48,108,0.28)] animate-win-pop-in">
          {toastMsg}
        </div>
      )}

      {/* Code-Split Modals & Overlays */}
      <Suspense fallback={null}>
        {activeModal === 'BUY' && (
          <BuyFeatureModal
            betConfig={betConfig}
            credits={credits}
            onConfirm={handleConfirmBuyFeature}
            onClose={() => setActiveModal('NONE')}
          />
        )}
        {activeModal === 'AUTOPLAY' && (
          <AutoplayModal
            initial={autoplay}
            onStart={handleStartAutoplay}
            onClose={() => setActiveModal('NONE')}
          />
        )}
        {activeModal === 'BET' && (
          <BetModal
            betConfig={betConfig}
            locked={betLocked}
            onChange={(next) => setBetConfig(controller.setBetConfig(next))}
            onMaxBet={() => setBetConfig(controller.setMaxBet())}
            onClose={() => setActiveModal('NONE')}
          />
        )}
        {activeModal === 'SETTINGS' && (
          <SettingsModal
            settings={settings}
            totalBet={effectiveBet}
            betLocked={betLocked}
            onUpdate={handleUpdateSettings}
            onStepBet={handleStepBet}
            onRefillCredits={() => {
              setCredits(controller.refillDemoCredits());
              flashToast('Demo balance reset to $100,000.00');
            }}
            onClose={() => setActiveModal('NONE')}
          />
        )}
        {activeModal === 'INFO' && (
          <InfoModal
            betConfig={betConfig}
            stats={controller.getStats()}
            history={controller.getHistory()}
            highlights={controller.getHighlights()}
            onClose={() => setActiveModal('NONE')}
          />
        )}

        {/* Full-Screen Transitions & Celebrations */}
        {wipeVisible && <LollipopWipeOverlay visible />}
        {cinematic.visible && (
          <CinematicBonusOverlay
            requestId={cinematic.requestId}
            kind={cinematic.kind}
            spinsAwarded={cinematic.spinsAwarded}
            origins={cinematic.origins}
            reducedMotion={settings.reducedMotion}
            batterySaver={settings.batterySaver}
            onSwitchWorld={() => cinematicCallbacksRef.current?.onSwitchWorld()}
            onComplete={() => cinematicCallbacksRef.current?.onComplete()}
          />
        )}
        {bonusOutro.visible && (
          <BonusOutroOverlay
            totalWin={bonusOutro.totalWin}
            totalSpins={bonusOutro.totalSpins}
            onContinue={dismissOverlay}
          />
        )}
        {celebration.visible && (
          <WinCelebrationOverlay
            tier={celebration.tier}
            amount={celebration.amount}
            baseBet={celebration.baseBet}
            autoSkipFast={celebration.autoSkipFast}
            reducedMotion={settings.reducedMotion}
            onDismiss={dismissOverlay}
          />
        )}
      </Suspense>

      {showSplash && (
        <SplashIntro
          hideNextTime={settings.hideSplash}
          onToggleHideNextTime={(v) => handleUpdateSettings({ hideSplash: v })}
          onStart={() => {
            candyAudio.unlock();
            candyAudio.playClick();
            setShowSplash(false);
          }}
        />
      )}
    </div>
  );
}
