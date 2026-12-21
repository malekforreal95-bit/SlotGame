import React, { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { WinTier } from '../../candy/types';
import { EXTRA_CASINO_ASSETS } from '../../candy/SymbolRegistry';
import { formatCredits } from '../../candy/BetManager';

export const LollipopWipeOverlay: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#1a0433]/48 backdrop-blur-[2px]">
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
      alt="Enchanted twilight sugar aurora"
      referrerPolicy="no-referrer"
      className="absolute inset-0 h-full w-full object-cover object-center"
    />
    <div className="absolute inset-0 bg-[#14042e]/52" />
    <div className="relative z-10 flex flex-col items-center text-center px-6 py-5 rounded-3xl candy-modal-panel max-w-[360px] w-full animate-win-pop-in">
      <div className="flex items-center gap-4 mb-1">
        <img src={EXTRA_CASINO_ASSETS.cherries} alt="" referrerPolicy="no-referrer" className="h-10 w-10 object-contain" />
        <img src={EXTRA_CASINO_ASSETS.strawberry} alt="" referrerPolicy="no-referrer" className="h-10 w-10 object-contain" />
      </div>
      <div className="candy-font text-[26px] font-bold tracking-wide gold-text">
        CONGRATULATIONS
      </div>
      <div className="candy-font mt-0.5 text-[15px] font-bold text-pink-100/90">
        YOU HAVE WON
      </div>
      <div className="candy-font my-1 text-[78px] leading-none font-bold gold-text animate-pulse-glow">
        {spinsAwarded}
      </div>
      <div className="candy-font text-[28px] font-bold tracking-wider text-white drop-shadow-[0_3px_8px_rgba(0,0,0,0.7)]">
        FREE SPINS
      </div>
      <div className="mt-5 rounded-full bg-[#ff2f92]/25 border border-[#ffd866]/70 px-5 py-1.5 text-[12px] font-extrabold tracking-widest text-[#ffe88a] animate-pulse">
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
      referrerPolicy="no-referrer"
      className="absolute inset-0 h-full w-full object-cover object-center"
    />
    <div className="absolute inset-0 bg-[#1a0433]/50" />
    <div className="relative z-10 flex flex-col items-center text-center px-6 py-5 rounded-3xl candy-modal-panel max-w-[360px] w-full animate-win-pop-in">
      <div className="candy-font text-[26px] font-bold gold-text">
        BONUS COMPLETE
      </div>
      <div className="candy-font mt-1 text-[15px] font-bold text-pink-100/90">
        TOTAL WON
      </div>
      <div className="candy-font my-2 text-[42px] leading-none font-bold font-mono gold-text">
        {formatCredits(totalWin)}
      </div>
      <div className="candy-font text-[17px] font-bold text-white/95">
        IN {totalSpins} FREE SPINS
      </div>
      <div className="mt-5 rounded-full bg-white/15 border border-[#ffd866]/70 px-5 py-1.5 text-[12px] font-extrabold tracking-widest text-white">
        TAP TO CONTINUE
      </div>
    </div>
  </div>
);

interface CoinParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  spin: number;
  spinSpeed: number;
}

export const WinCelebrationOverlay: React.FC<{
  tier: WinTier;
  amount: number;
  reducedMotion: boolean;
  onDismiss: () => void;
}> = ({ tier, amount, reducedMotion, onDismiss }) => {
  const [displayAmount, setDisplayAmount] = useState(0);
  const coinCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const label = tier === WinTier.SUPER ? 'SUPER!' : tier === WinTier.MEGA ? 'MEGA!' : 'BIG WIN!';

  useEffect(() => {
    const start = performance.now();
    const duration = reducedMotion ? 220 : 1400;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setDisplayAmount(amount * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [amount, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) return;
    const canvas = coinCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const coins: CoinParticle[] = Array.from({ length: 42 }, () => ({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height * 0.9,
      vx: (Math.random() - 0.5) * 85,
      vy: 185 + Math.random() * 230,
      r: 10 + Math.random() * 9,
      spin: Math.random() * Math.PI * 2,
      spinSpeed: 4 + Math.random() * 6,
    }));

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      if (document.hidden) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const c of coins) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += c.spinSpeed * dt;
        if (c.y > canvas.height + 28) {
          c.y = -22;
          c.x = Math.random() * canvas.width;
        }
        const scaleX = Math.max(0.18, Math.abs(Math.cos(c.spin)));
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(scaleX, 1);
        ctx.beginPath();
        ctx.arc(0, 0, c.r, 0, Math.PI * 2);
        const grad = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.3, 1, 0, 0, c.r);
        grad.addColorStop(0, '#fffce0');
        grad.addColorStop(0.5, '#ffd426');
        grad.addColorStop(1, '#b86800');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#6e3800';
        ctx.stroke();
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden cursor-pointer"
      onClick={onDismiss}
    >
      <img
        src={EXTRA_CASINO_ASSETS.bgBigWin}
        alt="Celebration backdrop"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-[#18032e]/48" />

      {!reducedMotion && (
        <div
          className="pointer-events-none absolute w-[150vmax] h-[150vmax] opacity-28 animate-sunburst-spin"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(255,222,100,0.8) 0deg 9deg, transparent 9deg 24deg)',
          }}
        />
      )}

      <canvas ref={coinCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      <div className="relative z-10 flex flex-col items-center text-center px-4 animate-win-pop-in">
        <div className="flex items-end gap-2 mb-1">
          <Star className="h-8 w-8 fill-[#ffe042] text-[#7a3f00] -rotate-12 drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)]" />
          <Star className="h-11 w-11 fill-[#fff275] text-[#7a3f00] -translate-y-2 drop-shadow-[0_4px_10px_rgba(0,0,0,0.7)]" />
          <Star className="h-8 w-8 fill-[#ffe042] text-[#7a3f00] rotate-12 drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)]" />
        </div>
        <div className="candy-font text-[58px] sm:text-[72px] font-bold leading-none tracking-wide gold-text animate-pulse-glow">
          {label}
        </div>
        <div className="candy-font mt-2 text-[42px] sm:text-[50px] font-mono font-bold text-white drop-shadow-[0_5px_14px_rgba(25,0,40,0.92)]">
          {formatCredits(displayAmount)}
        </div>
        <div className="mt-5 rounded-full bg-black/48 border border-[#ffd866]/55 px-5 py-1.5 text-[11px] font-extrabold tracking-widest text-[#ffe89c]">
          TAP TO CONTINUE
        </div>
      </div>
    </div>
  );
};
