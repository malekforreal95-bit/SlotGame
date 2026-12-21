import React, { useEffect, useRef, useState } from 'react';
import {
  BonusCinematicKind,
  BonusCinematicPhase,
  bonusCinematicManager,
  normalizeScatterOrigins,
  ScatterOrigin,
} from '../../candy/BonusCinematicManager';
import { BONUS_LOLLIPOP_ASSET, EXTRA_CASINO_ASSETS } from '../../candy/SymbolRegistry';
import { candyAudio } from '../../candy/AudioManager';

export interface CinematicBonusOverlayProps {
  requestId: string;
  kind: BonusCinematicKind;
  spinsAwarded: number;
  origins: ScatterOrigin[];
  reducedMotion: boolean;
  batterySaver: boolean;
  onSwitchWorld: () => void;
  onComplete: () => void;
}

interface CandyParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'shard' | 'star' | 'ribbon' | 'spark' | 'ring';
}

interface TrailPoint {
  x: number;
  y: number;
  size: number;
  rot: number;
  alpha: number;
}

const MAX_PARTICLES = 180;
const CANDY_COLORS = [
  '#ff44a6',
  '#ffe24d',
  '#56f0ff',
  '#a65cff',
  '#7cff6b',
  '#ff8a3d',
  '#ffffff',
];
const HALO_COLORS = [
  '255, 72, 168',
  '255, 218, 72',
  '78, 224, 255',
  '196, 102, 255',
  '120, 255, 134',
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeOutElasticSoft = (t: number) => {
  if (t === 0 || t === 1) return t;
  return Math.pow(2, -9 * t) * Math.sin((t * 8 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

export const CinematicBonusOverlay: React.FC<CinematicBonusOverlayProps> = ({
  requestId,
  kind,
  spinsAwarded,
  origins,
  reducedMotion,
  batterySaver,
  onSwitchWorld,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<BonusCinematicPhase>(
    kind === 'retrigger' ? 'RETRIGGER_GATHER' : 'DISCOVER',
  );
  const [showTitle, setShowTitle] = useState(false);
  const [titleFadeOut, setTitleFadeOut] = useState(false);

  const onSwitchRef = useRef(onSwitchWorld);
  const onCompleteRef = useRef(onComplete);
  onSwitchRef.current = onSwitchWorld;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const startNow = performance.now();
    const started = bonusCinematicManager.start(
      { id: requestId, kind, spinsAwarded, origins, reducedMotion },
      startNow,
    );
    if (!started) {
      // Prevent duplicate/concurrent bonus scene cleanly without hanging game flow
      onSwitchRef.current();
      onCompleteRef.current();
      return;
    }

    const timeline = bonusCinematicManager.getActiveTimeline()!;
    let finished = false;
    let rafId: number | null = null;
    let lastNow = startNow;
    let currentPhaseLocal: BonusCinematicPhase = bonusCinematicManager.getPhase();
    let announceAudioPlayed = false;
    let worldTransitionAudioPlayed = false;
    let retriggerBurstPlayed = false;
    let discoverAudioPlayed = false;
    const burstPlayed: boolean[] = [];

    // Preload bonus lollipop & optional fruit confetti accents safely (never blocks timeline!)
    const lollipopImg = new Image();
    lollipopImg.decoding = 'async';
    lollipopImg.referrerPolicy = 'no-referrer';
    lollipopImg.src = BONUS_LOLLIPOP_ASSET;

    const fruitImgs: HTMLImageElement[] = [];
    for (const src of [EXTRA_CASINO_ASSETS.cherries, EXTRA_CASINO_ASSETS.strawberry]) {
      const fi = new Image();
      fi.decoding = 'async';
      fi.referrerPolicy = 'no-referrer';
      fi.src = src;
      fruitImgs.push(fi);
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let vw = window.innerWidth || 360;
    let vh = window.innerHeight || 640;
    let dpr = Math.min(window.devicePixelRatio || 1, batterySaver ? 1.5 : 2);

    const resize = () => {
      vw = window.innerWidth || 360;
      vh = window.innerHeight || 640;
      dpr = Math.min(window.devicePixelRatio || 1, batterySaver ? 1.5 : 2);
      if (canvas) {
        canvas.width = Math.round(vw * dpr);
        canvas.height = Math.round(vh * dpr);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const activeOrigins = normalizeScatterOrigins(
      origins,
      kind === 'retrigger' ? 3 : 4,
      vw,
      vh,
    );

    const particleLimit = batterySaver
      ? Math.round(MAX_PARTICLES * 0.5)
      : MAX_PARTICLES;
    const particles: CandyParticle[] = Array.from({ length: particleLimit }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      rotation: 0,
      vRot: 0,
      color: '#fff',
      life: 0,
      maxLife: 0.6,
      kind: 'spark',
    }));

    const trails: TrailPoint[][] = activeOrigins.map(() => []);

    const allocParticle = (p: Omit<CandyParticle, 'active' | 'life'>) => {
      for (let i = 0; i < particles.length; i++) {
        if (!particles[i].active) {
          const slot = particles[i];
          slot.active = true;
          slot.x = p.x;
          slot.y = p.y;
          slot.vx = p.vx;
          slot.vy = p.vy;
          slot.size = p.size;
          slot.rotation = p.rotation;
          slot.vRot = p.vRot;
          slot.color = p.color;
          slot.life = 0;
          slot.maxLife = p.maxLife;
          slot.kind = p.kind;
          return;
        }
      }
    };

    const spawnCandyBurst = (cx: number, cy: number, count: number, ringRadius = 110) => {
      if (reducedMotion) return;
      allocParticle({
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        size: ringRadius,
        rotation: 0,
        vRot: 0,
        color: '#fff4c2',
        maxLife: 0.42,
        kind: 'ring',
      });
      const n = batterySaver ? Math.ceil(count * 0.55) : count;
      for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
        const speed = 110 + Math.random() * 290;
        const kinds: CandyParticle['kind'][] = ['shard', 'star', 'ribbon', 'spark'];
        allocParticle({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (60 + Math.random() * 70),
          size: 5 + Math.random() * 9,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 14,
          color: CANDY_COLORS[i % CANDY_COLORS.length],
          maxLife: 0.65 + Math.random() * 0.55,
          kind: kinds[i % kinds.length],
        });
      }
    };

    const spawnConfettiRain = (count: number) => {
      if (reducedMotion) return;
      const n = batterySaver ? Math.ceil(count * 0.5) : count;
      for (let i = 0; i < n; i++) {
        allocParticle({
          x: Math.random() * vw,
          y: -16 - Math.random() * vh * 0.25,
          vx: (Math.random() - 0.5) * 140,
          vy: 140 + Math.random() * 220,
          size: 6 + Math.random() * 7,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
          color: CANDY_COLORS[i % CANDY_COLORS.length],
          maxLife: 1.5 + Math.random() * 0.8,
          kind: i % 3 === 0 ? 'star' : 'ribbon',
        });
      }
    };

    let shakePower = 0;
    let flashAlpha = 0;

    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.clearTimeout(safetyTimer);
      if (bonusCinematicManager.markWorldSwitched()) {
        onSwitchRef.current();
      }
      bonusCinematicManager.finish();
      onCompleteRef.current();
    };

    // Safety fallback timeout so delayed assets or throttled tabs can NEVER freeze the game
    const safetyTimer = window.setTimeout(finishOnce, timeline.totalMs + 1600);

    // Trigger opening sound immediately
    if (kind === 'activation') {
      discoverAudioPlayed = true;
      candyAudio.playBonusDiscoverRise();
    } else {
      candyAudio.playSpinStart();
    }

    const drawLollipop = (
      x: number,
      y: number,
      size: number,
      rot: number,
      alpha: number,
      haloRgb: string,
      glowBoost: number,
    ) => {
      if (!ctx || alpha <= 0.01) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = clamp01(alpha);

      // Multi-color radial bloom halo
      if (glowBoost > 0.02) {
        const haloR = size * (0.85 + glowBoost * 0.45);
        const grad = ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, haloR);
        grad.addColorStop(0, `rgba(255, 252, 224, ${clamp01(0.75 * glowBoost)})`);
        grad.addColorStop(0.42, `rgba(${haloRgb}, ${clamp01(0.58 * glowBoost)})`);
        grad.addColorStop(1, `rgba(${haloRgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(rot);
      if (lollipopImg.complete && lollipopImg.naturalWidth > 0) {
        ctx.drawImage(lollipopImg, -size * 0.5, -size * 0.5, size, size);
      } else {
        // Ultra-safe graceful fallback swirl disc if asset is still decoding
        const fg = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.42);
        fg.addColorStop(0, '#fff4fa');
        fg.addColorStop(0.55, '#ff459d');
        fg.addColorStop(1, '#c4005c');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawParticle = (p: CandyParticle) => {
      if (!ctx) return;
      const t = p.life / p.maxLife;
      const alpha = p.kind === 'ring' ? (1 - easeOutCubic(t)) * 0.9 : 1 - Math.pow(t, 1.8);
      if (alpha <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = clamp01(alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'ring') {
        const radius = p.size * (0.25 + easeOutCubic(t) * 1.15);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, (1 - t) * 10);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.color;
        const r = p.size;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = k % 2 === 0 ? r : r * 0.36;
          const a = (k * Math.PI) / 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'ribbon') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.85, -p.size * 0.28, p.size * 1.7, p.size * 0.56);
      } else if (p.kind === 'shard') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 0.8);
        ctx.lineTo(p.size * 0.65, p.size * 0.2);
        ctx.lineTo(0, p.size * 0.8);
        ctx.lineTo(-p.size * 0.65, p.size * 0.2);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const tick = (now: number) => {
      if (finished) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const snap = bonusCinematicManager.update(now);
      if (!snap) {
        finishOnce();
        return;
      }

      if (snap.shouldSwitchWorld && bonusCinematicManager.markWorldSwitched()) {
        onSwitchRef.current();
      }

      if (snap.phase !== currentPhaseLocal) {
        currentPhaseLocal = snap.phase;
        setPhase(snap.phase);
      }

      if (snap.phase === 'DONE') {
        finishOnce();
        return;
      }

      // Compute measured screen shake
      shakePower = Math.max(0, shakePower - dt * 28);
      flashAlpha = Math.max(0, flashAlpha - dt * 2.6);

      if (rootRef.current) {
        if (!reducedMotion && shakePower > 0.3) {
          const sx = (Math.random() - 0.5) * 2 * shakePower;
          const sy = (Math.random() - 0.5) * 2 * shakePower;
          rootRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        } else if (rootRef.current.style.transform) {
          rootRef.current.style.transform = '';
        }
      }

      // Update particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        if (p.kind !== 'ring') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += (p.kind === 'ribbon' ? 210 : 340) * dt;
          p.vx *= 0.985;
          p.rotation += p.vRot * dt;
        }
      }

      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);

        const cx = vw * 0.5;
        const cy = vh * 0.48;
        const orbitRx = Math.min(vw * 0.33, 155);
        const orbitRy = Math.min(vh * 0.16, 108);
        const baseLSize = Math.max(66, Math.min(96, vw * 0.21));

        // Backdrop dimming per phase
        let dimAlpha = 0;
        if (kind === 'activation') {
          if (snap.phase === 'DISCOVER') {
            dimAlpha = easeOutCubic(snap.phaseProgress) * 0.68;
          } else if (snap.phase === 'ORBIT_BURST') {
            dimAlpha = 0.68 + snap.phaseProgress * 0.14;
          } else if (snap.phase === 'ANNOUNCEMENT') {
            dimAlpha = 0.82;
          } else if (snap.phase === 'WORLD_TRANSITION') {
            dimAlpha = (1 - easeInOutCubic(snap.phaseProgress)) * 0.82;
          }
        } else {
          if (snap.phase === 'RETRIGGER_GATHER') {
            dimAlpha = easeOutCubic(snap.phaseProgress) * 0.56;
          } else if (snap.phase === 'RETRIGGER_BURST') {
            dimAlpha = 0.62;
          } else if (snap.phase === 'RETRIGGER_ANNOUNCE') {
            dimAlpha = (1 - Math.pow(snap.phaseProgress, 1.8)) * 0.62;
          }
        }

        if (dimAlpha > 0.01) {
          const vig = ctx.createRadialGradient(cx, cy, Math.min(vw, vh) * 0.12, cx, cy, Math.max(vw, vh) * 0.78);
          vig.addColorStop(0, `rgba(48, 8, 88, ${dimAlpha * 0.72})`);
          vig.addColorStop(1, `rgba(10, 1, 24, ${Math.min(0.92, dimAlpha * 1.15)})`);
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, vw, vh);
        }

        // Rotating aurora rays during Announcement phase (lightweight Canvas conic wedge rays)
        if (
          !reducedMotion &&
          (snap.phase === 'ANNOUNCEMENT' || snap.phase === 'RETRIGGER_ANNOUNCE')
        ) {
          const rayAlpha =
            snap.phase === 'ANNOUNCEMENT'
              ? 0.24 * Math.min(1, snap.phaseProgress * 3)
              : 0.22 * (1 - snap.phaseProgress);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(now * 0.00075);
          const rayLen = Math.max(vw, vh) * 0.95;
          const rays = 14;
          for (let r = 0; r < rays; r++) {
            const a0 = (r / rays) * Math.PI * 2;
            const a1 = a0 + Math.PI / (rays * 2.1);
            const g = ctx.createLinearGradient(0, 0, Math.cos(a0) * rayLen, Math.sin(a0) * rayLen);
            g.addColorStop(0, `rgba(255, 232, 128, ${rayAlpha})`);
            g.addColorStop(0.55, `rgba(255, 88, 198, ${rayAlpha * 0.45})`);
            g.addColorStop(1, 'rgba(255, 88, 198, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, rayLen, a0, a1);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }

        // ─── BASE GAME 4-LOLLIPOP CINEMATIC ──────────────────────────
        if (kind === 'activation') {
          if (snap.phase === 'DISCOVER') {
            if (!discoverAudioPlayed) {
              discoverAudioPlayed = true;
              candyAudio.playBonusDiscoverRise();
            }
            const t = snap.phaseProgress;
            activeOrigins.forEach((o, i) => {
              const buzz = reducedMotion ? 0 : Math.sin(now * 0.05 + i * 2.1) * (3 + t * 4);
              const bounce = reducedMotion
                ? 1
                : 1 + Math.abs(Math.sin(t * Math.PI * 3.5 + i * 0.7)) * 0.22;
              const rot = reducedMotion ? 0 : Math.sin(now * 0.025 + i * 1.4) * (0.14 + t * 0.12);
              const size = o.size * 1.05 * bounce;
              drawLollipop(
                o.x + buzz,
                o.y - (bounce - 1) * 28,
                size,
                rot,
                1,
                HALO_COLORS[i % HALO_COLORS.length],
                0.4 + t * 0.9,
              );
              // Gentle rising discovery sparkles
              if (!reducedMotion && Math.random() < (batterySaver ? 0.12 : 0.28)) {
                allocParticle({
                  x: o.x + (Math.random() - 0.5) * o.size * 0.9,
                  y: o.y + (Math.random() - 0.5) * o.size * 0.6,
                  vx: (Math.random() - 0.5) * 45,
                  vy: -75 - Math.random() * 85,
                  size: 3.5 + Math.random() * 4.5,
                  rotation: 0,
                  vRot: 4,
                  color: CANDY_COLORS[i % CANDY_COLORS.length],
                  maxLife: 0.45,
                  kind: 'star',
                });
              }
            });
          } else if (snap.phase === 'ORBIT_BURST') {
            const t = snap.phaseProgress;
            const orbitSpin = easeInOutCubic(t) * Math.PI * 2.8;
            const renderList: Array<{
              depth: number;
              x: number;
              y: number;
              size: number;
              rot: number;
              alpha: number;
              i: number;
              glow: number;
            }> = [];

            activeOrigins.forEach((o, i) => {
              const baseAngle = (i / activeOrigins.length) * Math.PI * 2;
              const angle = baseAngle + orbitSpin;
              const lerpToOrbit = easeOutBack(clamp01(t / 0.38));
              const orbX = cx + Math.cos(angle) * orbitRx;
              const orbY = cy + Math.sin(angle) * orbitRy;
              const x = o.x + (orbX - o.x) * lerpToOrbit;
              const y = o.y + (orbY - o.y) * lerpToOrbit;
              const depth = Math.sin(angle); // -1 back, +1 front (3D orbit!)
              const depthScale = 0.78 + (depth + 1) * 0.2;

              // Staggered Candy Burst timing per lollipop
              const burstTrigger = 0.42 + i * (0.42 / Math.max(1, activeOrigins.length));
              let burstScale = 1;
              let alpha = 1;
              let glow = 0.9;
              if (t >= burstTrigger) {
                if (!burstPlayed[i]) {
                  burstPlayed[i] = true;
                  spawnCandyBurst(x, y, 24, baseLSize * 1.15);
                  candyAudio.playCandyBurstExplosion(i);
                  flashAlpha = Math.max(flashAlpha, 0.42);
                  shakePower = Math.max(shakePower, 9.5);
                }
                const bt = clamp01((t - burstTrigger) / 0.22);
                burstScale = bt < 0.4 ? 1 + (bt / 0.4) * 0.55 : 1.55 - ((bt - 0.4) / 0.6) * 0.42;
                glow = 1.35 - bt * 0.35;
              } else if (t > burstTrigger - 0.14) {
                const pre = (t - (burstTrigger - 0.14)) / 0.14;
                burstScale = 1 + pre * 0.24;
                glow = 0.95 + pre * 0.45;
              }

              const size = baseLSize * depthScale * (1 + t * 0.14) * burstScale;
              const rot = orbitSpin * 1.8 + i * 0.9;

              // Motion-blur ghost trail
              if (!reducedMotion && !batterySaver) {
                const tr = trails[i];
                tr.push({ x, y, size, rot, alpha: 0.42 });
                if (tr.length > 5) tr.shift();
                for (let k = 0; k < tr.length - 1; k++) {
                  const pt = tr[k];
                  drawLollipop(
                    pt.x,
                    pt.y,
                    pt.size * 0.92,
                    pt.rot,
                    ((k + 1) / tr.length) * 0.24,
                    HALO_COLORS[i % HALO_COLORS.length],
                    0.2,
                  );
                }
              }

              renderList.push({ depth, x, y, size, rot, alpha, i, glow });
            });

            // Painter's algorithm sort for convincing 3D orbital occlusion
            renderList.sort((a, b) => a.depth - b.depth);
            for (const item of renderList) {
              drawLollipop(
                item.x,
                item.y,
                item.size,
                item.rot,
                item.alpha,
                HALO_COLORS[item.i % HALO_COLORS.length],
                item.glow,
              );
            }
          } else if (snap.phase === 'ANNOUNCEMENT') {
            if (!announceAudioPlayed) {
              announceAudioPlayed = true;
              setShowTitle(true);
              candyAudio.playBonusFanfare10Spins();
              flashAlpha = 0.55;
              shakePower = reducedMotion ? 0 : 12;
              spawnCandyBurst(cx, cy, 38, Math.min(vw, vh) * 0.34);
              spawnConfettiRain(48);
            }
            const t = snap.phaseProgress;
            const formEase = easeOutElasticSoft(clamp01(t * 1.6));
            const crownCount = Math.min(activeOrigins.length, 6);
            const spread = Math.min(vw * 0.38, 168);

            for (let i = 0; i < crownCount; i++) {
              const frac = crownCount === 1 ? 0 : i / (crownCount - 1) - 0.5;
              const targetX = cx + frac * spread * 2;
              const targetY =
                cy - Math.min(vh * 0.21, 138) + Math.abs(frac) * 52 +
                (reducedMotion ? 0 : Math.sin(now * 0.005 + i) * 7);
              const lSize = baseLSize * (0.76 + (0.5 - Math.abs(frac)) * 0.38) * Math.min(1, 0.72 + formEase * 0.28);
              drawLollipop(
                cx + (targetX - cx) * formEase,
                cy + (targetY - cy) * formEase,
                lSize,
                frac * 0.55 + (reducedMotion ? 0 : Math.sin(now * 0.004 + i) * 0.08),
                1,
                HALO_COLORS[i % HALO_COLORS.length],
                0.85,
              );
            }
          } else if (snap.phase === 'WORLD_TRANSITION') {
            if (!titleFadeOut) setTitleFadeOut(true);
            if (!worldTransitionAudioPlayed) {
              worldTransitionAudioPlayed = true;
              candyAudio.playLollipopWipe();
            }
            const t = snap.phaseProgress;
            // Smooth radiant lollipop portal sweep into Free Spins twilight world
            const sweepScale =
              t < 0.5
                ? easeOutBack(t * 2) * 1.25
                : (1 - easeInOutCubic((t - 0.5) * 2)) * 1.25;
            const portalAlpha = t < 0.5 ? Math.min(1, t * 2.6) : 1 - (t - 0.5) * 2;

            // Radiant magenta-gold aurora veil across the viewport at midpoint
            const veilAlpha = Math.sin(t * Math.PI) * 0.85;
            const veil = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(vw, vh) * 0.85);
            veil.addColorStop(0, `rgba(255, 248, 212, ${veilAlpha})`);
            veil.addColorStop(0.38, `rgba(255, 64, 178, ${veilAlpha * 0.78})`);
            veil.addColorStop(1, `rgba(42, 8, 86, ${veilAlpha * 0.92})`);
            ctx.fillStyle = veil;
            ctx.fillRect(0, 0, vw, vh);

            const giantSize = Math.max(vw, vh) * 0.78 * Math.max(0.08, sweepScale);
            drawLollipop(
              cx,
              cy,
              giantSize,
              t * Math.PI * 2.4,
              portalAlpha,
              '255, 118, 210',
              1.1,
            );
          }
        } else {
          // ─── FREE SPINS RETRIGGER (3+ LOLLIPOPS → +5 FREE SPINS) ───
          if (snap.phase === 'RETRIGGER_GATHER') {
            const t = easeInOutCubic(snap.phaseProgress);
            activeOrigins.forEach((o, i) => {
              const x = o.x + (cx - o.x) * t;
              const y = o.y + (cy - o.y) * t - Math.sin(t * Math.PI) * 46;
              const size = o.size * (1 + t * 0.42);
              const rot = t * Math.PI * 2.2 * (i % 2 === 0 ? 1 : -1);
              drawLollipop(
                x,
                y,
                size,
                rot,
                1,
                HALO_COLORS[i % HALO_COLORS.length],
                0.7 + t * 0.6,
              );
            });
          } else if (snap.phase === 'RETRIGGER_BURST') {
            if (!retriggerBurstPlayed) {
              retriggerBurstPlayed = true;
              setShowTitle(true);
              candyAudio.playRetriggerSurge();
              flashAlpha = 0.52;
              shakePower = reducedMotion ? 0 : 10;
              spawnCandyBurst(cx, cy, 34, Math.min(vw, vh) * 0.3);
              spawnConfettiRain(26);
            }
            const t = snap.phaseProgress;
            const ringScale = 1 + easeOutCubic(t) * 0.5;
            drawLollipop(
              cx,
              cy,
              baseLSize * 1.38 * ringScale,
              t * Math.PI * 1.8,
              Math.max(0, 1 - t * 1.35),
              '255, 102, 200',
              1.25 - t,
            );
          } else if (snap.phase === 'RETRIGGER_ANNOUNCE') {
            if (snap.phaseProgress > 0.72 && !titleFadeOut) {
              setTitleFadeOut(true);
            }
          }
        }

        // Draw pooled particles on top of lollipops for crisp Candy Burst impact
        for (let i = 0; i < particles.length; i++) {
          if (particles[i].active) drawParticle(particles[i]);
        }

        // Bright synchronized flash frame on explosions
        if (flashAlpha > 0.01 && !reducedMotion) {
          ctx.fillStyle = `rgba(255, 250, 224, ${Math.min(0.65, flashAlpha)})`;
          ctx.fillRect(0, 0, vw, vh);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      finished = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.clearTimeout(safetyTimer);
      bonusCinematicManager.forceReset();
    };
  }, [requestId, kind, spinsAwarded, origins, reducedMotion, batterySaver]);

  const isRetrigger = kind === 'retrigger';

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      aria-live="assertive"
      data-bonus-phase={phase}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
      />

      {showTitle && (
        <div
          className={`relative z-10 flex flex-col items-center justify-center px-4 text-center transition-all duration-300 ${
            titleFadeOut ? 'scale-110 opacity-0' : 'opacity-100'
          }`}
        >
          {isRetrigger ? (
            <div className={reducedMotion ? '' : 'animate-cinematic-zoom-bounce'}>
              <div className="cinematic-3d-number text-[62px] sm:text-[78px] font-black leading-none tracking-tight">
                +{spinsAwarded}
              </div>
              <div className="cinematic-3d-title mt-1 text-[28px] sm:text-[36px] font-black tracking-wider">
                FREE SPINS
              </div>
            </div>
          ) : (
            <div className={reducedMotion ? '' : 'animate-cinematic-zoom-bounce'}>
              <div className="cinematic-3d-title text-[30px] sm:text-[42px] font-black leading-[1.04] tracking-wide">
                BONUS ACTIVATED
              </div>
              <div className="cinematic-3d-number mt-2 text-[72px] sm:text-[92px] font-black leading-none tracking-tight">
                {spinsAwarded}
              </div>
              <div className="cinematic-3d-subtitle text-[28px] sm:text-[38px] font-black leading-tight tracking-[0.09em]">
                FREE SPINS
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
