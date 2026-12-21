/**
 * AnimationManager — Classifies win presentation tiers and provides
 * multiplier rarity VFX configurations without altering game calculations.
 */
import { MultiplierValue, WinTier } from './types';

export interface MultiplierVisualConfig {
  value: MultiplierValue;
  label: string;
  durationMs: number;
  particleCount: number;
  glowColor: string;
  gradientClass: string;
  borderColor: string;
  screenFlash: boolean;
  slowMotion: boolean;
  fullScreenOverlay: boolean;
  coinExplosion: boolean;
}

export const MULTIPLIER_VISUALS: Record<MultiplierValue, MultiplierVisualConfig> = {
  3: {
    value: 3,
    label: 'X3',
    durationMs: 900,
    particleCount: 16,
    glowColor: 'rgba(250, 204, 21, 0.45)',
    gradientClass: 'from-amber-200 via-yellow-400 to-amber-500',
    borderColor: '#eab308',
    screenFlash: false,
    slowMotion: false,
    fullScreenOverlay: false,
    coinExplosion: false,
  },
  5: {
    value: 5,
    label: 'X5',
    durationMs: 1100,
    particleCount: 28,
    glowColor: 'rgba(251, 191, 36, 0.6)',
    gradientClass: 'from-yellow-100 via-amber-300 to-orange-500',
    borderColor: '#f59e0b',
    screenFlash: false,
    slowMotion: false,
    fullScreenOverlay: false,
    coinExplosion: false,
  },
  10: {
    value: 10,
    label: 'X10',
    durationMs: 1500,
    particleCount: 48,
    glowColor: 'rgba(232, 121, 249, 0.7)',
    gradientClass: 'from-fuchsia-300 via-amber-300 to-yellow-500',
    borderColor: '#e879f9',
    screenFlash: true,
    slowMotion: false,
    fullScreenOverlay: false,
    coinExplosion: false,
  },
  20: {
    value: 20,
    label: 'X20',
    durationMs: 1900,
    particleCount: 68,
    glowColor: 'rgba(249, 115, 22, 0.8)',
    gradientClass: 'from-orange-200 via-amber-400 to-fuchsia-500',
    borderColor: '#fb923c',
    screenFlash: true,
    slowMotion: false,
    fullScreenOverlay: true,
    coinExplosion: false,
  },
  50: {
    value: 50,
    label: 'X50',
    durationMs: 2500,
    particleCount: 95,
    glowColor: 'rgba(251, 191, 36, 0.9)',
    gradientClass: 'from-amber-100 via-yellow-400 to-orange-600',
    borderColor: '#fbbf24',
    screenFlash: true,
    slowMotion: true,
    fullScreenOverlay: true,
    coinExplosion: true,
  },
  100: {
    value: 100,
    label: 'X100',
    durationMs: 3200,
    particleCount: 130,
    glowColor: 'rgba(244, 114, 182, 0.95)',
    gradientClass: 'from-yellow-100 via-fuchsia-300 to-amber-500',
    borderColor: '#f472b6',
    screenFlash: true,
    slowMotion: true,
    fullScreenOverlay: true,
    coinExplosion: true,
  },
  1000: {
    value: 1000,
    label: 'X1000',
    durationMs: 4500,
    particleCount: 200,
    glowColor: 'rgba(255, 215, 0, 1)',
    gradientClass: 'from-white via-yellow-300 to-orange-500',
    borderColor: '#ffd700',
    screenFlash: true,
    slowMotion: true,
    fullScreenOverlay: true,
    coinExplosion: true,
  },
};

export class AnimationManager {
  public classifyWinTier(finalWin: number, bet: number): WinTier {
    if (finalWin <= 0) return 'NONE';
    const ratio = bet > 0 ? finalWin / bet : 0;
    if (ratio >= 50) return 'SUPER';
    if (ratio >= 20) return 'MEGA';
    if (ratio >= 8) return 'BIG';
    return 'SMALL';
  }

  public getMultiplierVisual(value: MultiplierValue): MultiplierVisualConfig {
    return MULTIPLIER_VISUALS[value];
  }

  public getWinPresentationDuration(tier: WinTier, turbo: boolean): number {
    if (turbo && tier === 'SMALL') return 420;
    switch (tier) {
      case 'SMALL':
        return 750;
      case 'BIG':
        return 1700;
      case 'MEGA':
        return 2500;
      case 'SUPER':
        return 3200;
      default:
        return 0;
    }
  }
}
