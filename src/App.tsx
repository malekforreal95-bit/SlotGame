/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { EngineState, perfManager } from './candy/PerformanceManager';
import {
  AutoplayConfig,
  BetConfig,
  GameMode,
  Grid6x5,
  SettingsConfig,
  SpinSequenceResult,
  WinTier,
  WinningCluster,
} from './candy/types';
import { SugarLogo } from './components/candy/SugarLogo';
import { TumbleBoardCanvas, TumbleBoardHandle } from './components/candy/TumbleBoardCanvas';
import { SplashIntro } from './components/candy/SplashIntro';
import {
  AutoplayModal,
  BetModal,
  BuyFeatureModal,
  InfoModal,
  SettingsModal,
} from './components/candy/GameModals';
import {
  BonusOutroOverlay,
  LollipopWipeOverlay,
  WinCelebrationOverlay,
} from './components/candy/CelebrationOverlay';
import { CinematicBonusOverlay } from './components/candy/CinematicBonusOverlay';
import {
  BonusCinematicKind,
  bonusCinematicManager,
  ScatterOrigin,
} from './candy/BonusCinematicManager';

type ActiveModal = 'NONE' | 'BUY' | 'AUTOPLAY' | 'BET' | 'SETTINGS' | 'INFO';

export default function App() {
  const controllerRef = useRef<CandyGameController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new CandyGameController();
  }
  const controller = controllerRef.current;

  const boardRef = useRef<TumbleBoardHandle | null>(null);
  const gridSlotRef = useRef<HTMLDivElement | null>(null);
  const initialGridRef = useRef<Grid6x5>(controller.createPreviewGrid());
  const busyRef = useRef(false);
  const lastTapRef = useRef(0);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overlayResolveRef = useRef<(() => void) | null>(null);
  const [gridDims, setGridDims] = useState<{ w: number; h: number }>({ w: 348, h: 290 });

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
  const [tumbleBanner, setTumbleBanner] = useState<{
    visible: boolean;
    baseWin: number;
    multSum: number;
    finalWin: number;
    multiplied: boolean;
  }>({ visible: false, baseWin: 0, multSum: 0, finalWin: 0, multiplied: false });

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
  }>({ visible: false, tier: WinTier.NONE, amount: 0 });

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
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      candyAudio.stopAll();
    };
  }, []);

  // Exact mathematical 6:5 aspect fitter inside available single-screen area
  useEffect(() => {
    const el = gridSlotRef.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const w = Math.floor(Math.min(r.width, r.height * 1.2));
      const h = Math.floor(w / 1.2);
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
    setToastMsg(msg);
    window.setTimeout(() => {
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
    await new Promise((r) => setTimeout(r, 620));
    setMode(targetMode);
    await new Promise((r) => setTimeout(r, 820));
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
          onStepWin: (_stepWin, cumulative, clusters: WinningCluster[]) => {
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
          onMultiplierAdd: (runningSum) => {
            setTumbleBanner((prev) => ({
              ...prev,
              visible: true,
              multSum: runningSum,
            }));
            vibrate(22);
          },
          onFinalMultipliedWin: (baseWin, multSum, finalWin) => {
            setLastWin(finalWin);
            setTumbleBanner({
              visible: true,
              baseWin,
              multSum,
              finalWin,
              multiplied: true,
            });
            setStatusLine(`${formatCredits(baseWin)} × ${multSum}× = ${formatCredits(finalWin)}`);
            vibrate(42);
          },
          onSequenceComplete: () => {
            resolve();
          },
        });
      });
    },
    [vibrate],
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
          candyAudio.playWinTierCelebration(result.winTier);
          vibrate(85);
          setCelebration({ visible: true, tier: result.winTier, amount: result.finalWin });
          if (shouldSkipFast) {
            await new Promise((r) => setTimeout(r, 1050));
          } else {
            await waitForOverlayDismiss();
          }
          setCelebration({ visible: false, tier: WinTier.NONE, amount: 0 });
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
          setIsSpinning(false);
          autoTimerRef.current = setTimeout(() => {
            void runSpinCycleRef.current(false);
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
        setIsSpinning(false);

        if (controller.getMode() === GameMode.FREE_SPINS) {
          const delay = settings.turboSpin ? 200 : settings.quickSpin ? 360 : 580;
          autoTimerRef.current = setTimeout(() => {
            void runSpinCycleRef.current(false);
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
          autoTimerRef.current = setTimeout(() => {
            void runSpinCycleRef.current(false);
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSplash || activeModal !== 'NONE' || cinematic.visible || bonusOutro.visible || celebration.visible) {
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handlePrimarySpinTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
        className="luxury-round-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#ffe48a] cursor-pointer"
        aria-label={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
      >
        {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-rose-400" />}
      </button>

      <SugarLogo compact className="min-w-0 flex-1" />

      <button
        type="button"
        onClick={() => {
          candyAudio.unlock();
          candyAudio.playClick();
          setActiveModal('SETTINGS');
        }}
        className="luxury-round-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#ffe48a] cursor-pointer"
        aria-label="System settings"
      >
        <Menu className="h-4 w-4" />
      </button>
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
        className="buy-feature-luxury flex flex-col items-center justify-center rounded-xl px-2 py-1.5 text-center transition active:scale-95 disabled:opacity-45 disabled:grayscale-[0.4] disabled:cursor-not-allowed cursor-pointer"
      >
        <span className="text-[10px] font-black tracking-wider text-pink-100 leading-none">
          BUY FEATURE
        </span>
        <span className="candy-font font-mono text-[17px] sm:text-[18px] font-bold leading-tight text-[#fff59d]">
          {formatCredits(buyCost)}
        </span>
      </button>

      <button
        type="button"
        disabled={betLocked}
        onClick={handleToggleDoubleChance}
        className="double-chance-luxury flex flex-col items-center justify-center rounded-xl px-2 py-1 text-center transition active:scale-95 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
      >
        <div className="text-[9.5px] font-black tracking-wide text-white leading-tight">
          BET <span className="font-mono text-[#fff59d]">{formatCredits(doublePreviewBet)}</span> · 2× CHANCE
        </div>
        <div className="mt-0.5 flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5">
          <span
            className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${
              betConfig.doubleChance ? 'bg-[#ffe866] text-[#144d00]' : 'bg-white/90 text-[#1b6e00]'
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
      className="luxury-status-strip flex w-full items-center justify-between rounded-xl px-3 py-1.5 shrink-0"
      aria-label="Free Spins progress"
    >
      <div className="text-[11px] font-black tracking-wider text-pink-200">
        FREE SPINS <span className="ml-1 font-mono text-[15px] text-[#ffe066]">{bonusSpinsLeft}</span>
      </div>
      <div className="text-[11px] font-black tracking-wider text-white/80">
        BONUS <span className="ml-1 font-mono text-[15px] text-[#ffe066]">{formatCredits(bonusTotalWin)}</span>
      </div>
    </section>
  );

  const mainControlsBlock = (
    <section
      className="flex w-full items-center justify-between gap-1.5 px-0.5 shrink-0"
      aria-label="Main game controls"
    >
      {/* Left utility cluster: Autoplay & Bet Modal */}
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
            autoplay.enabled ? '!bg-[#c2187a] !border-[#ffe88a]' : 'text-[#ffe48a]'
          }`}
          aria-label="Autoplay settings"
        >
          <Repeat className="h-4.5 w-4.5" />
        </button>

        <button
          type="button"
          disabled={betLocked}
          onClick={() => handleStepBet(-1)}
          className="luxury-round-btn flex h-10 w-10 items-center justify-center rounded-full text-white disabled:opacity-35 cursor-pointer"
          aria-label="Decrease bet"
        >
          <Minus className="h-5 w-5" strokeWidth={3} />
        </button>
      </div>

      {/* Central Metallic Gold Spin Button */}
      <button
        type="button"
        onClick={handlePrimarySpinTap}
        className="spin-btn-luxury flex h-[64px] w-[64px] sm:h-[68px] sm:w-[68px] shrink-0 items-center justify-center rounded-full text-[#fff6c2] transition-transform duration-150 cursor-pointer"
        aria-label={isSpinning ? 'Skip animation' : autoplay.enabled ? 'Stop autoplay' : 'Spin'}
      >
        {isSpinning ? (
          <Square className="h-6.5 w-6.5 fill-[#ff3864] text-[#ff3864] drop-shadow-[0_0_8px_rgba(255,56,100,0.85)]" />
        ) : autoplay.enabled ? (
          <div className="flex flex-col items-center leading-none">
            <span className="candy-font font-mono text-[19px] font-bold text-[#ffe066]">
              {autoplay.remainingSpins}
            </span>
            <span className="text-[7.5px] font-black tracking-widest text-white/85">STOP</span>
          </div>
        ) : (
          <RotateCw className="h-8.5 w-8.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]" strokeWidth={2.9} />
        )}
      </button>

      {/* Right utility cluster: Bet+, Turbo/Quick toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={betLocked}
          onClick={() => handleStepBet(1)}
          className="luxury-round-btn flex h-10 w-10 items-center justify-center rounded-full text-white disabled:opacity-35 cursor-pointer"
          aria-label="Increase bet"
        >
          <Plus className="h-5 w-5" strokeWidth={3} />
        </button>

        <div className="flex flex-col overflow-hidden rounded-xl border border-[#ffd866]/55 bg-[#20063d]/90">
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
              settings.quickSpin && !settings.turboSpin ? 'bg-[#e69800] text-white' : 'text-white/75'
            }`}
            aria-label="Toggle Quick Spin"
          >
            <ChevronsRight className="h-3.5 w-3.5" strokeWidth={2.8} />
          </button>
          <div className="h-[1px] w-full bg-[#ffd866]/25" />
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
              settings.turboSpin ? 'bg-[#e61e8c] text-white' : 'text-white/75'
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
      className="luxury-status-strip flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 shrink-0"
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
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 border border-[#ffd866]/45 text-[#ffe48a] cursor-pointer"
          aria-label="Game info and paytable"
        >
          <Info className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          disabled={inBonus}
          onClick={() => {
            candyAudio.unlock();
            candyAudio.playClick();
            setActiveModal('BET');
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 border border-[#ffd866]/45 text-[#ffe48a] disabled:opacity-40 cursor-pointer"
          aria-label="Bet settings"
        >
          <Coins className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-1 items-center justify-around gap-1.5 text-center leading-none min-w-0">
        <div className="min-w-0">
          <div className="text-[8px] font-black tracking-wider text-[#ffe066]">CREDIT</div>
          <div className="font-mono text-[11px] sm:text-[12px] font-extrabold text-white truncate">
            {formatCredits(credits)}
          </div>
        </div>
        <div className="h-5 w-[1px] bg-white/15 shrink-0" />
        <div className="min-w-0">
          <div className="text-[8px] font-black tracking-wider text-[#ffe066]">BET</div>
          <div className="font-mono text-[11px] sm:text-[12px] font-extrabold text-white truncate">
            {formatCredits(effectiveBet)}
          </div>
        </div>
        <div className="h-5 w-[1px] bg-white/15 shrink-0" />
        <div className="min-w-0">
          <div className="text-[8px] font-black tracking-wider text-[#ff99d6]">WIN</div>
          <div className={`font-mono text-[11px] sm:text-[12px] font-extrabold truncate ${lastWin > 0 ? 'text-[#8eff6b]' : 'text-white/65'}`}>
            {formatCredits(lastWin)}
          </div>
        </div>
      </div>
    </footer>
  );

  return (
    <div className="relative h-[100dvh] w-[100dvw] overflow-hidden bg-[#120322] safe-shell flex items-center justify-center">
      {/* Main Deep Purple Cosmic Candy Background */}
      <img
        src={EXTRA_CASINO_ASSETS.bgMain}
        alt="Deep purple cosmic candy kingdom"
        referrerPolicy="no-referrer"
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
          inBonus ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {/* Free Spins Twilight Background */}
      <img
        src={EXTRA_CASINO_ASSETS.bgFreeSpins}
        alt="Twilight snowy candy kingdom"
        referrerPolicy="no-referrer"
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
          inBonus ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#170230]/55 via-[#18032c]/28 to-[#0e011c]/75" />

      {/* ─── STRICT SINGLE-SCREEN 5-SECTION SHELL (Portrait Flex / Landscape 2-Col Grid) ─── */}
      <div className="relative z-10 h-full w-full max-w-[440px] flex flex-col justify-between gap-1.5 landscape:max-w-[960px] landscape:grid landscape:grid-cols-[minmax(0,1fr)_258px] landscape:items-center landscape:gap-3">
        {/* SECTION A (Portrait top header) */}
        <div className="landscape:hidden">{headerBlock}</div>

        {/* SECTION B — 6×5 GAME GRID (Auto-scales strictly inside remaining viewport!) */}
        <main className="relative flex-1 min-h-0 min-w-0 w-full h-full flex flex-col items-center justify-center overflow-hidden">
          {/* Compact Top Status / Tumble Multiplier Strip */}
          <div className="mb-1 flex h-[22px] w-full max-w-[420px] items-center justify-center shrink-0">
            {tumbleBanner.visible ? (
              <div className="tumble-banner-magenta flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[10.5px] font-black tracking-wide text-white animate-win-pop-in">
                <span className="text-pink-100">TUMBLE</span>
                <span className="font-mono text-[#fff59d]">
                  {tumbleBanner.multiplied
                    ? `${formatCredits(tumbleBanner.baseWin)} × ${tumbleBanner.multSum}x = ${formatCredits(tumbleBanner.finalWin)}`
                    : tumbleBanner.multSum > 0
                      ? `${formatCredits(tumbleBanner.baseWin)} × ${tumbleBanner.multSum}x`
                      : formatCredits(tumbleBanner.baseWin)}
                </span>
              </div>
            ) : (
              <div className="text-[10.5px] font-extrabold tracking-widest text-[#ffe89c]/95 truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                {statusLine}
              </div>
            )}
          </div>

          {/* Grid container sized mathematically to exact 6:5 inside available viewport */}
          <div ref={gridSlotRef} className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
            <div
              className={`relative rounded-[13px] p-[4px] transition-shadow duration-500 ${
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
          </div>
        </main>

        {/* Right Side Control Column on Landscape / Bottom Stack on Portrait */}
        <div className="flex flex-col gap-1.5 shrink-0 landscape:h-full landscape:justify-center landscape:gap-3 landscape:py-1">
          <div className="hidden landscape:block">{headerBlock}</div>
          {featureBlock}
          {mainControlsBlock}
          {statusBarBlock}
        </div>
      </div>

      {toastMsg && (
        <div className="pointer-events-none fixed top-12 z-40 rounded-full bg-[#1a0433]/92 border border-[#ffd866]/70 px-4 py-1.5 text-[11.5px] font-extrabold text-[#ffe48a] shadow-xl animate-win-pop-in">
          {toastMsg}
        </div>
      )}

      {/* Modals */}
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
            flashToast('Demo credits reset to 100,000.00');
          }}
          onClose={() => setActiveModal('NONE')}
        />
      )}
      {activeModal === 'INFO' && (
        <InfoModal
          betConfig={betConfig}
          stats={controller.getStats()}
          history={controller.getHistory()}
          onClose={() => setActiveModal('NONE')}
        />
      )}

      {/* Full-Screen Transitions & Celebrations */}
      <LollipopWipeOverlay visible={wipeVisible} />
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
          reducedMotion={settings.reducedMotion}
          onDismiss={dismissOverlay}
        />
      )}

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
