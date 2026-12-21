/**
 * AudioManager — Singleton procedural Web Audio API casino sound synthesizer
 * and ambient lounge music loop. Never creates duplicate AudioContexts and
 * never restarts music unexpectedly after every spin.
 */
import { MultiplierValue, SoundSettings, WinTier } from './types';

export class AudioManager {
  private static instance: AudioManager | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicInterval: number | null = null;
  private musicStep = 0;
  private musicStarted = false;
  private settings: SoundSettings = {
    muted: false,
    musicVolume: 0.35,
    sfxVolume: 0.75,
  };

  public static getInstance(): AudioManager {
    if (!AudioManager.instance) {
      AudioManager.instance = new AudioManager();
    }
    return AudioManager.instance;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public applySettings(settings: SoundSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.22, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.65, now, 0.04);
  }

  public unlockAndStartMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.musicStarted) return;
    this.musicStarted = true;

    // Gentle royal velvet arpeggiated pad progression (Dm9 -> Bbmaj7 -> Gm7 -> A7sus4)
    const chords: number[][] = [
      [146.83, 220.0, 261.63, 329.63, 349.23],
      [116.54, 174.61, 220.0, 293.66],
      [196.0, 233.08, 293.66, 349.23],
      [220.0, 293.66, 329.63, 392.0],
    ];

    this.musicInterval = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.settings.muted || this.settings.musicVolume <= 0.01) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const chord = chords[Math.floor(this.musicStep / 4) % chords.length];
      const note = chord[this.musicStep % chord.length];
      const isRoot = this.musicStep % 4 === 0;
      this.musicStep++;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isRoot ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(isRoot ? 0.14 : 0.075, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.2);
    }, 520);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume: number = 0.25,
    delay: number = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.settings.muted) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.tone(540, 320, 0.06, 'sine', 0.18);
  }

  public playSpinStart(isFreeSpin: boolean): void {
    if (isFreeSpin) {
      this.tone(330, 660, 0.18, 'triangle', 0.24, 0);
      this.tone(495, 990, 0.22, 'sine', 0.2, 0.06);
    } else {
      this.tone(220, 440, 0.14, 'triangle', 0.22, 0);
      this.tone(310, 180, 0.09, 'sawtooth', 0.06, 0.03);
    }
  }

  private lastTickTime = 0;

  public playReelTick(speedNorm: number = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx || this.settings.muted) return;
    const nowMs = performance.now();
    // Rate-limit ticks so 5 concurrent reels produce a crisp casino ratchet hum without clipping
    if (nowMs - this.lastTickTime < 46) return;
    this.lastTickTime = nowMs;
    const freq = 140 + speedNorm * 120;
    this.tone(freq, 78, 0.028, 'triangle', 0.055 + speedNorm * 0.03);
  }

  public playAnticipation(reelIndex: number): void {
    const base = 240 + reelIndex * 55;
    this.tone(base, base * 1.65, 0.55, 'sine', 0.16, 0);
    this.tone(base * 1.5, base * 2.1, 0.5, 'triangle', 0.1, 0.06);
  }

  public playCountTick(pitchFactor: number = 1): void {
    const f = 580 + Math.min(1, Math.max(0, pitchFactor)) * 420;
    this.tone(f, f * 1.04, 0.04, 'sine', 0.09);
  }

  public playReelStop(reelIndex: number, isScatterHit: boolean): void {
    // Low weighted mechanical thunk + crisp brass latch click
    const base = 105 + reelIndex * 14;
    this.tone(base, 46, 0.11, 'triangle', 0.34, 0);
    this.tone(880 + reelIndex * 90, 320, 0.035, 'square', 0.06, 0);
    if (isScatterHit) {
      const chime = 587.33 * Math.pow(1.122, reelIndex);
      this.tone(chime, chime * 1.02, 0.42, 'sine', 0.3, 0.015);
      this.tone(chime * 1.5, chime * 1.52, 0.32, 'triangle', 0.2, 0.05);
      this.tone(chime * 2, chime * 2, 0.24, 'sine', 0.11, 0.08);
    }
  }

  public playWin(tier: WinTier): void {
    if (tier === 'NONE') return;
    if (tier === 'SMALL') {
      [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, f, 0.18, 'triangle', 0.22, i * 0.075));
      return;
    }
    if (tier === 'BIG') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, f * 1.01, 0.28, 'triangle', 0.26, i * 0.08));
      return;
    }
    if (tier === 'MEGA') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1046.5, 1567.98];
      notes.forEach((f, i) => this.tone(f, f, 0.32, i % 2 === 0 ? 'triangle' : 'sawtooth', 0.18, i * 0.08));
      return;
    }
    // SUPER
    const fanfare = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
    fanfare.forEach((f, i) => this.tone(f, f, 0.45, 'triangle', 0.22, i * 0.075));
  }

  public playBonusActivated(): void {
    const chord = [293.66, 440, 587.33, 739.99, 880, 1174.66];
    chord.forEach((f, i) => {
      this.tone(f, f * 1.015, 0.7, 'triangle', 0.22, i * 0.09);
      this.tone(f * 2, f * 2, 0.45, 'sine', 0.12, i * 0.09 + 0.04);
    });
  }

  public playMultiplier(value: MultiplierValue): void {
    if (value >= 1000) {
      const epic = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
      epic.forEach((f, i) => {
        this.tone(f, f, 0.85, i > 4 ? 'sawtooth' : 'triangle', 0.16, i * 0.07);
      });
      return;
    }
    if (value >= 100) {
      const notes = [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98];
      notes.forEach((f, i) => this.tone(f, f, 0.55, 'triangle', 0.24, i * 0.065));
      return;
    }
    if (value >= 20) {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => this.tone(f, f, 0.38, 'triangle', 0.24, i * 0.07));
      return;
    }
    const base = value >= 10 ? 523.25 : 440;
    this.tone(base, base * 1.5, 0.25, 'sine', 0.24, 0);
  }

  public playBonusComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => this.tone(f, f, 0.65, 'triangle', 0.24, i * 0.1));
  }

  public destroy(): void {
    if (this.musicInterval !== null) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.musicStarted = false;
  }
}
