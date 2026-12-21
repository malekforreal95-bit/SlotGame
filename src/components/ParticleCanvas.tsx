import { useEffect, useRef } from 'react';

export interface ParticleBurstEvent {
  id: number;
  count: number;
  colorSet: 'GOLD' | 'BONUS' | 'MAGENTA' | 'COIN_SHOWER' | 'X1000';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  isCoin: boolean;
  rotation: number;
  vr: number;
}

const PALETTES: Record<ParticleBurstEvent['colorSet'], string[]> = {
  GOLD: ['#fef08a', '#facc15', '#f59e0b', '#fb923c', '#ffffff'],
  BONUS: ['#fde047', '#f59e0b', '#e879f9', '#f97316', '#ffffff'],
  MAGENTA: ['#f5d0fe', '#e879f9', '#c026d3', '#fde047', '#ffffff'],
  COIN_SHOWER: ['#fef9c3', '#facc15', '#eab308', '#d97706'],
  X1000: ['#ffffff', '#fef08a', '#ffd700', '#f97316', '#f472b6'],
};

interface ParticleCanvasProps {
  burst: ParticleBurstEvent | null;
  ambientBonus?: boolean;
}

/**
 * Isolated pooled 60fps Canvas particle layer — never triggers React re-renders.
 */
export function ParticleCanvas({ burst, ambientBonus = false }: ParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const ambientRef = useRef(ambientBonus);
  ambientRef.current = ambientBonus;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let ambientTimer = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Gentle ambient gold embers during Bonus mode
      if (ambientRef.current && particlesRef.current.length < 180) {
        ambientTimer += dt;
        if (ambientTimer > 0.09) {
          ambientTimer = 0;
          particlesRef.current.push({
            x: Math.random() * w,
            y: h + 10,
            vx: (Math.random() - 0.5) * 28,
            vy: -(45 + Math.random() * 75),
            size: 2 + Math.random() * 3,
            color: Math.random() > 0.3 ? '#fde047' : '#e879f9',
            alpha: 0.75,
            life: 0,
            maxLife: 3.2 + Math.random() * 2,
            isCoin: false,
            rotation: 0,
            vr: 0,
          });
        }
      }

      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y > h + 40) {
          list.splice(i, 1);
          continue;
        }
        if (p.isCoin) {
          p.vy += 420 * dt; // Gravity
          p.rotation += p.vr * dt;
        } else {
          p.vy += 120 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const progress = p.life / p.maxLife;
        const currentAlpha = p.alpha * (1 - progress * progress);

        ctx.save();
        ctx.globalAlpha = Math.max(0, currentAlpha);
        ctx.translate(p.x, p.y);
        if (p.isCoin) {
          const sx = Math.cos(p.rotation);
          ctx.scale(Math.abs(sx) < 0.15 ? 0.15 : sx, 1);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useEffect(() => {
    if (!burst) return;
    const palette = PALETTES[burst.colorSet];
    const w = window.innerWidth;
    const h = window.innerHeight;
    const originX = w * 0.5;
    const originY = burst.colorSet === 'COIN_SHOWER' ? h * 0.18 : h * 0.45;
    const cappedCount = Math.min(burst.count, 180);
    const isCoins = burst.colorSet === 'COIN_SHOWER' || burst.colorSet === 'X1000';

    for (let i = 0; i < cappedCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = isCoins ? 120 + Math.random() * 440 : 90 + Math.random() * 380;
      particlesRef.current.push({
        x: burst.colorSet === 'COIN_SHOWER' ? Math.random() * w : originX,
        y: originY,
        vx: Math.cos(angle) * speed * (burst.colorSet === 'COIN_SHOWER' ? 0.45 : 1),
        vy: isCoins ? -(180 + Math.random() * 340) : Math.sin(angle) * speed - 80,
        size: isCoins && Math.random() > 0.35 ? 6 + Math.random() * 5 : 2.5 + Math.random() * 4.5,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 0.95,
        life: 0,
        maxLife: 1.1 + Math.random() * 1.4,
        isCoin: isCoins && Math.random() > 0.3,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 14,
      });
    }
  }, [burst]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
}
