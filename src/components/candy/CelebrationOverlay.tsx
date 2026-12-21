import React, { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { WinTier } from '../../candy/types';
import { EXTRA_CASINO_ASSETS } from '../../candy/SymbolRegistry';
import { formatCredits } from '../../candy/BetManager';
import { classifyCelebrationLabel, WinCelebrationLabel } from '../../candy/TumbleEngine';
import { candyAudio } from '../../candy/AudioManager';
import { detectDeviceProfile } from '../../candy/PerformanceManager';

export { classifyCelebrationLabel };
export type { WinCelebrationLabel };

export const LollipopWipeOverlay: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#ffe4f1]/48 backdrop-blur-[2px]">
      <img
        src={EXTRA_CASINO_ASSETS.lollipopWipe}
        alt="Swirl Lollipop transition"
        referrerPolicy="no-referrer"
        className="w-[105vmin] h-[105vmin] max-w-none object-contain animate-lollipop-wipe drop-shadow-[0_0_48px_rgba(255,92,198,0.85)]"
      />
    </div>
  );
};

export const BonusIntroOverlay: React.FC<{
  spinsAwarded: number;
  onContinue: () => void;
}> = ({ spinsAwarded, onContinue }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden cursor-pointer p-4"
    onClick={onContinue}
  >
    <img
      src={EXTRA_CASINO_ASSETS.bgBonusIntro}
      alt="Enchanted pastel sugar aurora"
      decoding="async"
      referrerPolicy="no-referrer"
      className="absolute inset-0 h-full w-full object-cover object-center"
    />
    <div className="absolute inset-0 bg-[#fff0f7]/18" />
    <div className="relative z-10 flex flex-col items-center text-center px-6 py-5 rounded-3xl candy-modal-panel max-w-[360px] w-full animate-win-pop-in">
      <div className="flex items-center gap-4 mb-1">
        <img src={EXTRA_CASINO_ASSETS.cherries} alt="" referrerPolicy="no-referrer" className="h-10 w-10 object-contain" />
        <img src={EXTRA_CASINO_ASSETS.strawberry} alt="" referrerPolicy="no-referrer" className="h-10 w-10 object-contain" />
      </div>
      <div className="candy-font text-[26px] font-bold tracking-wide gold-text">
        CONGRATULATIONS
      </div>
      <div className="candy-font mt-0.5 text-[15px] font-bold text-[#9c2868]">
        YOU HAVE WON
      </div>
      <div className="candy-font my-1 text-[78px] leading-none font-bold gold-text animate-pulse-glow">
        {spinsAwarded}
      </div>
      <div className="candy-font text-[28px] font-bold tracking-wider text-[#c2186e]">
        FREE SPINS
      </div>
      <div className="mt-5 rounded-full bg-gradient-to-r from-[#ff62b0] to-[#ff9124] px-5 py-1.5 text-[12px] font-extrabold tracking-widest text-white shadow-md animate-pulse">
        TAP TO CONTINUE
      </div>
    </div>
  </div>
);

export const BonusOutroOverlay: React.FC<{
  totalWin: number;
  totalSpins: number;
  onContinue: () => void;
}> = ({ totalWin, totalSpins, onContinue }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden cursor-pointer p-4"
    onClick={onContinue}
  >
    <img
      src={EXTRA_CASINO_ASSETS.bgBigWin}
      alt="Golden candy celebration backdrop"
      decoding="async"
      referrerPolicy="no-referrer"
      className="absolute inset-0 h-full w-full object-cover object-center"
    />
    <div className="absolute inset-0 bg-[#fff5e6]/22" />
    <div className="relative z-10 flex flex-col items-center text-center px-6 py-5 rounded-3xl candy-modal-panel max-w-[360px] w-full animate-win-pop-in">
      <div className="candy-font text-[26px] font-bold gold-text">
        BONUS COMPLETE
      </div>
      <div className="candy-font mt-1 text-[15px] font-bold text-[#9c2868]">
        TOTAL WON
      </div>
      <div className="candy-font my-2 text-[42px] leading-none font-bold font-mono gold-text">
        {formatCredits(totalWin)}
      </div>
      <div className="candy-font text-[17px] font-bold text-[#6e1e4e]">
        IN {totalSpins} FREE SPINS
      </div>
      <div className="mt-5 rounded-full bg-gradient-to-r from-[#ff62b0] to-[#ff9124] px-5 py-1.5 text-[12px] font-extrabold tracking-widest text-white shadow-md">
        TAP TO CONTINUE
      </div>
    </div>
  </div>
);

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  rot: number;
  rotSpeed: number;
  shape: 'confetti' | 'spark' | 'dot';
}

const CELEBRATION_COLORS = ['#ffe46b', '#ffb830', '#ff78bf', '#fff6c9', '#ffd1e8'];

function getCountDurationMs(
  label: WinCelebrationLabel,
  reducedMotion: boolean,
  autoSkipFast: boolean,
): number {
  if (reducedMotion) return 500;
  if (autoSkipFast) return 800;
  switch (label) {
    case 'SUPER MEGA WIN':
      return 4400;
    case 'EPIC WIN':
      return 3800;
    case 'MEGA WIN':
      return 3200;
    default:
      return 2400;
  }
}

export const WinCelebrationOverlay: React.FC<{
  tier: WinTier;
  amount: number;
  baseBet: number;
  reducedMotion: boolean;
  autoSkipFast?: boolean;
  onDismiss: () => void;
}> = ({ tier, amount, baseBet, reducedMotion, autoSkipFast = false, onDismiss }) => {
  const [displayAmount, setDisplayAmount] = useState(0);
  const [isDoneCounting, setIsDoneCounting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dismissedRef = useRef(false);
  const countingDoneRef = useRef(false);
  const rafRef = useRef<number>(0);
  const autoCloseTimerRef = useRef<number | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const label: WinCelebrationLabel =
    baseBet > 0
      ? classifyCelebrationLabel(amount, baseBet)
      : tier === WinTier.SUPER
        ? 'SUPER MEGA WIN'
        : tier === WinTier.MEGA
          ? 'MEGA WIN'
          : 'BIG WIN';

  const triggerDismiss = () => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    onDismissRef.current();
  };

  const scheduleAutoClose = (delayMs: number) => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
    }
    autoCloseTimerRef.current = window.setTimeout(() => {
      triggerDismiss();
    }, delayMs);
  };

  const finishImmediately = () => {
    if (countingDoneRef.current) {
      triggerDismiss();
      return;
    }
    countingDoneRef.current = true;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setDisplayAmount(amount);
    setIsDoneCounting(true);
    candyAudio.playWinCounterFinal(label);
    scheduleAutoClose(650);
  };

  // Smooth progressive USD counter ($0.00 -> exact final win) with easeInOutCubic & tiered chime ticks
  useEffect(() => {
    dismissedRef.current = false;
    countingDoneRef.current = false;
    setDisplayAmount(0);
    setIsDoneCounting(false);

    const start = performance.now();
    const duration = getCountDurationMs(label, reducedMotion, autoSkipFast);

    const tick = (now: number) => {
      if (countingDoneRef.current) return;
      const t = Math.min(1, (now - start) / duration);
      // Smooth accelerate-then-decelerate curve for luxurious casino feel
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setDisplayAmount(t >= 1 ? amount : amount * eased);
      if (t < 1) {
        if (!reducedMotion && !autoSkipFast) {
          candyAudio.playWinCounterTick(label, t);
        }
        rafRef.current = requestAnimationFrame(tick);
      } else {
        countingDoneRef.current = true;
        rafRef.current = 0;
        setIsDoneCounting(true);
        candyAudio.playWinCounterFinal(label);
        scheduleAutoClose(autoSkipFast ? 600 : 1500);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (autoCloseTimerRef.current !== null) {
        window.clearTimeout(autoCloseTimerRef.current);
        autoCloseTimerRef.current = null;
      }
    };
  }, [amount, label, reducedMotion, autoSkipFast]);

  // Subtle golden particle burst, tiny sparkles & light confetti strictly BEHIND the centered panel
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const profile = detectDeviceProfile();
    const resize = () => {
      const dpr = Math.min(profile.maxDpr, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cx = vw / 2;
    const cy = vh / 2;

    const particleCount = profile.isLowEnd ? 22 : 44;
    const particles: SparkParticle[] = Array.from({ length: particleCount }, (_, i) => {
      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.4;
      const isBurst = i < Math.floor(particleCount * 0.45);
      const speed = isBurst ? 75 + Math.random() * 115 : 22 + Math.random() * 55;
      return {
        x: isBurst ? cx + Math.cos(angle) * 45 : Math.random() * vw,
        y: isBurst ? cy + Math.sin(angle) * 35 : -20 - Math.random() * vh * 0.4,
        vx: isBurst ? Math.cos(angle) * speed : (Math.random() - 0.5) * 38,
        vy: isBurst ? Math.sin(angle) * speed - 20 : 65 + Math.random() * 95,
        size: isBurst ? 3 + Math.random() * 3.5 : 5 + Math.random() * 4,
        color: CELEBRATION_COLORS[i % CELEBRATION_COLORS.length],
        alpha: 0.65 + Math.random() * 0.3,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 5,
        shape: i % 3 === 0 ? 'spark' : i % 3 === 1 ? 'confetti' : 'dot',
      };
    });

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      if (document.hidden) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.rotSpeed * dt;
        if (p.shape === 'confetti') {
          p.vy += 40 * dt;
          if (p.y > h + 20) {
            p.y = -18;
            p.x = Math.random() * w;
            p.vy = 65 + Math.random() * 85;
          }
        } else {
          if (p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) {
            const ang = Math.random() * Math.PI * 2;
            p.x = w / 2 + Math.cos(ang) * 75;
            p.y = h / 2 + Math.sin(ang) * 55;
            p.vx = Math.cos(ang) * (50 + Math.random() * 85);
            p.vy = Math.sin(ang) * (50 + Math.random() * 85);
          }
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'confetti') {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.3, p.size * 1.3, p.size * 0.6);
        } else if (p.shape === 'spark') {
          const s = p.size * 1.3;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.28, -s * 0.28);
          ctx.lineTo(s, 0);
          ctx.lineTo(s * 0.28, s * 0.28);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.28, s * 0.28);
          ctx.lineTo(-s, 0);
          ctx.lineTo(-s * 0.28, -s * 0.28);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.62, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  const titleColorClass =
    label === 'SUPER MEGA WIN'
      ? 'text-[26px] sm:text-[29px] tracking-[0.06em]'
      : label === 'EPIC WIN'
        ? 'text-[30px] sm:text-[34px] tracking-[0.08em]'
        : 'text-[32px] sm:text-[36px] tracking-[0.08em]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#220718]/44 backdrop-blur-[2px]"
      onClick={() => {
        if (isDoneCounting) triggerDismiss();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${label} ${formatCredits(amount)}`}
      data-win-label={label}
    >
      {/* Controlled golden rays strictly BEHIND the centered panel */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-0 w-[135vmax] h-[135vmax] opacity-22 animate-sunburst-spin"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(255,236,142,0.75) 0deg 8deg, transparent 8deg 24deg)',
          }}
        />
      )}

      {/* Controlled sparkles & confetti canvas strictly BEHIND the panel (never covers win text) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
      />

      {/* ONE compact centered rectangular candy celebration panel */}
      <div
        className="bigwin-panel-luxury relative z-10 flex w-[calc(100%-32px)] max-w-[326px] flex-col items-center rounded-2xl px-5 py-5 text-center animate-win-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-center justify-center gap-1.5" aria-hidden="true">
          <Star className="h-5 w-5 fill-[#ffe042] text-[#a34d00] -rotate-12" />
          <Star className="h-7 w-7 fill-[#fff27a] text-[#a34d00] -translate-y-0.5" />
          <Star className="h-5 w-5 fill-[#ffe042] text-[#a34d00] rotate-12" />
        </div>

        <div className={`candy-font font-bold leading-tight gold-text ${titleColorClass}`}>
          {label}
        </div>

        <div className="candy-font mt-2 w-full rounded-xl border border-[#ffd86b]/70 bg-[#fffaf2]/90 px-3 py-2 font-mono text-[32px] sm:text-[36px] font-bold leading-none text-[#c4146b] shadow-[inset_0_2px_4px_rgba(168,36,96,0.12)] tabular-nums">
          {formatCredits(displayAmount)}
        </div>

        <div className="mt-4 flex w-full items-center justify-center">
          {!isDoneCounting ? (
            <button
              type="button"
              onClick={finishImmediately}
              className="bigwin-skip-btn rounded-xl px-6 py-2 text-[12px] font-black tracking-[0.16em] text-white transition active:scale-95 cursor-pointer"
            >
              SKIP
            </button>
          ) : (
            <button
              type="button"
              onClick={triggerDismiss}
              className="bigwin-skip-btn rounded-xl px-6 py-2 text-[12px] font-black tracking-[0.14em] text-white transition active:scale-95 cursor-pointer"
            >
              CLOSE
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
