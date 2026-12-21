/**
 * Premium Casino Audio Engine — Original Studio-Grade Web Audio Synthesis.
 *
 * Identity: Cinematic, Luxurious, Mature, Powerful.
 * Zero extracted video clips. Zero cartoon beeps. Zero temporary background music.
 *
 * Mastering Chain:
 *   SFX Voices -> (Dry + Silk-Hall Convolution Reverb Send) -> sfxGain -> masterGain -> Limiter -> Output
 *   User background-music.mp3 (optional, drop-in) ---------> musicGain -> masterGain -> Limiter -> Output
 */

import { WinTier } from './types';

export const BACKGROUND_MUSIC_URL = '/assets/audio/background-music.mp3';

export type SoundEventKey =
  | 'click'
  | 'spin_start'
  | 'col_drop'
  | 'tumble_fall'
  | 'win_small'
  | 'win_medium'
  | 'win_big'
  | 'win_mega'
  | 'win_super'
  | 'mult_land'
  | 'mult_low'
  | 'mult_mid'
  | 'mult_x1000'
  | 'scatter_land'
  | 'bonus_discover'
  | 'candy_burst'
  | 'bonus_10fs'
  | 'bonus_retrigger_5fs'
  | 'bonus_world_transition';

export interface SoundRegistryEntry {
  key: SoundEventKey;
  category: 'UI' | 'REELS' | 'WINS' | 'MULTIPLIERS' | 'BONUS';
  minIntervalMs: number;
  description: string;
}

export const SOUND_ENGINE_REGISTRY: readonly SoundRegistryEntry[] = [
  { key: 'click',                  category: 'UI',          minIntervalMs: 42,  description: 'Brushed-metal tactile switch' },
  { key: 'spin_start',             category: 'REELS',       minIntervalMs: 110, description: 'Electro-mechanical smooth turbine spin' },
  { key: 'col_drop',               category: 'REELS',       minIntervalMs: 40,  description: 'Weighted magnetic column lock (deeper final stop)' },
  { key: 'tumble_fall',            category: 'REELS',       minIntervalMs: 90,  description: 'Refined weighted cascade settle' },
  { key: 'win_small',              category: 'WINS',        minIntervalMs: 90,  description: 'Crisp electronic bell chime (small hit)' },
  { key: 'win_medium',             category: 'WINS',        minIntervalMs: 95,  description: 'Layered harmonic chord rise (escalating tumble)' },
  { key: 'win_big',                category: 'WINS',        minIntervalMs: 300, description: 'Cinematic brass swell + sub punch (Big Win)' },
  { key: 'win_mega',               category: 'WINS',        minIntervalMs: 300, description: 'Deep bass celebratory surge + shimmer (Mega Win)' },
  { key: 'win_super',              category: 'WINS',        minIntervalMs: 350, description: 'Royal jackpot climax suite (Super Win)' },
  { key: 'mult_land',              category: 'MULTIPLIERS', minIntervalMs: 70,  description: 'Deep glossy metallic bomb arrival' },
  { key: 'mult_low',               category: 'MULTIPLIERS', minIntervalMs: 65,  description: 'Sleek electronic activation (X2–X10)' },
  { key: 'mult_mid',               category: 'MULTIPLIERS', minIntervalMs: 75,  description: 'Escalating turbine surge (X15–X100)' },
  { key: 'mult_x1000',             category: 'MULTIPLIERS', minIntervalMs: 450, description: 'Rare legendary cinematic bass drop + brass burst (X1000)' },
  { key: 'scatter_land',           category: 'BONUS',       minIntervalMs: 75,  description: 'Resonant tension bell rising per Scatter' },
  { key: 'bonus_discover',         category: 'BONUS',       minIntervalMs: 400, description: 'Dramatic sudden discovery riser (4+ Lollipops)' },
  { key: 'candy_burst',            category: 'BONUS',       minIntervalMs: 65,  description: 'Mature crystal shatter & sub-pop burst' },
  { key: 'bonus_10fs',             category: 'BONUS',       minIntervalMs: 450, description: 'Cinematic 10 Free Spins celebration suite' },
  { key: 'bonus_retrigger_5fs',    category: 'BONUS',       minIntervalMs: 400, description: 'Distinct +5 Free Spins dual-stage power surge' },
  { key: 'bonus_world_transition', category: 'BONUS',       minIntervalMs: 300, description: 'Wide velvet portal swell into Free Spins' },
] as const;

const MIN_INTERVAL_MAP: Record<SoundEventKey, number> = SOUND_ENGINE_REGISTRY.reduce(
  (acc, item) => {
    acc[item.key] = item.minIntervalMs;
    return acc;
  },
  {} as Record<SoundEventKey, number>,
);

export type MusicStatus = 'IDLE' | 'MISSING' | 'READY' | 'PLAYING' | 'PAUSED';

export interface AudioConfigInput {
  soundEnabled: boolean;
  musicEnabled: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
}

class CandyAudioManager {
  private ctx: AudioContext | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxDryGain: GainNode | null = null;
  private sfxReverbSend: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private readonly lastPlayedAt = new Map<SoundEventKey, number>();
  private readonly activeNodes = new Set<AudioNode>();
  private readonly maxConcurrentVoices = 48;

  // Separate persistent background music element (user supplies /assets/audio/background-music.mp3)
  private musicAudio: HTMLAudioElement | null = null;
  private musicSourceNode: MediaElementAudioSourceNode | null = null;
  private musicStatus: MusicStatus = 'IDLE';
  private musicCheckDone = false;
  private musicAvailable = false;
  private musicFadeTimer: ReturnType<typeof setTimeout> | null = null;

  private soundEnabled = true;
  private musicEnabled = true;
  private masterVolume = 0.9;
  private sfxVolume = 0.85;
  private musicVolume = 0.55;
  private unlocked = false;
  private inFreeSpins = false;
  private assetsWarmed = false;

  // ─── INITIALIZATION & STUDIO MASTERING BUS ──────────────────────────
  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Gentle mastering limiter/compressor to keep phone speakers rich & distortion-free
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-10, ctx.currentTime);
      limiter.knee.setValueAtTime(14, ctx.currentTime);
      limiter.ratio.setValueAtTime(4, ctx.currentTime);
      limiter.attack.setValueAtTime(0.004, ctx.currentTime);
      limiter.release.setValueAtTime(0.16, ctx.currentTime);

      const masterGain = ctx.createGain();
      const sfxGain = ctx.createGain();
      const sfxDryGain = ctx.createGain();
      const sfxReverbSend = ctx.createGain();
      const musicGain = ctx.createGain();

      // Studio silk-hall convolution reverb send for expensive depth
      const convolver = ctx.createConvolver();
      convolver.buffer = this.buildHallImpulse(ctx, 1.75, 2.9);

      const reverbWetGain = ctx.createGain();
      reverbWetGain.gain.setValueAtTime(0.32, ctx.currentTime);

      sfxDryGain.connect(sfxGain);
      sfxReverbSend.connect(convolver);
      convolver.connect(reverbWetGain);
      reverbWetGain.connect(sfxGain);

      sfxGain.connect(masterGain);
      musicGain.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      this.limiter = limiter;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.sfxDryGain = sfxDryGain;
      this.sfxReverbSend = sfxReverbSend;
      this.musicGain = musicGain;
      this.convolver = convolver;
      this.noiseBuffer = this.buildNoiseBuffer(ctx, 2.0);
      this.assetsWarmed = true;

      this.applyGains(true);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Synthesizes a smooth stereo silk-hall reverb impulse once at boot */
  private buildHallImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        // Soft high-frequency damping so tails feel silky & warm
        lp = lp * 0.42 + white * 0.58;
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  /** Pre-builds reusable pink-tilted white noise buffer (zero allocations per SFX) */
  private buildNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      out[i] = (b0 + b1 + b2 + white * 0.18) * 0.9;
    }
    return buf;
  }

  private clamp01(v: number): number {
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(1, v));
  }

  private applyGains(immediate = false): void {
    const targetMaster = this.soundEnabled ? this.clamp01(this.masterVolume) : 0;
    const targetSfx = this.soundEnabled ? this.clamp01(this.sfxVolume) : 0;
    const targetMusic =
      this.soundEnabled && this.musicEnabled ? this.clamp01(this.musicVolume) : 0;

    if (this.ctx && this.masterGain && this.sfxGain && this.musicGain) {
      const now = this.ctx.currentTime;
      const tau = immediate ? 0.005 : 0.025;
      this.masterGain.gain.setTargetAtTime(targetMaster, now, tau);
      this.sfxGain.gain.setTargetAtTime(targetSfx, now, tau);
      this.musicGain.gain.setTargetAtTime(targetMusic, now, 0.08);
    }
    if (this.musicAudio && !this.musicSourceNode) {
      this.musicAudio.volume = targetMaster * targetMusic;
    }
  }

  private canTrigger(key: SoundEventKey, ignoreCooldown = false): boolean {
    if (!this.soundEnabled || this.masterVolume <= 0 || this.sfxVolume <= 0) {
      return false;
    }
    if (this.activeNodes.size >= this.maxConcurrentVoices) {
      return false;
    }
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!ignoreCooldown) {
      const last = this.lastPlayedAt.get(key) ?? -Infinity;
      if (nowMs - last < (MIN_INTERVAL_MAP[key] ?? 45)) {
        return false;
      }
    }
    this.lastPlayedAt.set(key, nowMs);
    return true;
  }

  private trackSource(src: AudioScheduledSourceNode, toDisconnect: AudioNode[]): void {
    this.activeNodes.add(src);
    src.onended = () => {
      this.activeNodes.delete(src);
      for (const n of toDisconnect) {
        try {
          n.disconnect();
        } catch {
          // Ignore already disconnected
        }
      }
    };
  }

  /** Connects a node cleanly to dry + hall reverb send */
  private routeSfx(node: AudioNode, reverbAmount = 0.25): void {
    if (!this.ctx || !this.sfxDryGain || !this.sfxReverbSend) return;
    node.connect(this.sfxDryGain);
    if (reverbAmount > 0.01) {
      const send = this.ctx.createGain();
      send.gain.setValueAtTime(reverbAmount, this.ctx.currentTime);
      node.connect(send);
      send.connect(this.sfxReverbSend);
    }
  }

  /** Helper: schedules a rich enveloped oscillator voice */
  private tone(opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    startTime: number;
    attack: number;
    decay: number;
    peakGain: number;
    detune?: number;
    filterHz?: number;
    filterEndHz?: number;
    reverb?: number;
    pan?: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxDryGain) return;

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), opts.startTime);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        opts.startTime + opts.attack + opts.decay,
      );
    }
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, opts.startTime);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, opts.startTime);
    g.gain.linearRampToValueAtTime(opts.peakGain, opts.startTime + Math.max(0.003, opts.attack));
    g.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.attack + opts.decay);

    const chain: AudioNode[] = [osc, g];
    let tail: AudioNode = g;

    if (opts.filterHz) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.setValueAtTime(0.85, opts.startTime);
      flt.frequency.setValueAtTime(opts.filterHz, opts.startTime);
      if (opts.filterEndHz) {
        flt.frequency.exponentialRampToValueAtTime(
          Math.max(40, opts.filterEndHz),
          opts.startTime + opts.attack + opts.decay,
        );
      }
      osc.connect(flt);
      flt.connect(g);
      chain.push(flt);
    } else {
      osc.connect(g);
    }

    if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), opts.startTime);
      g.connect(panner);
      tail = panner;
      chain.push(panner);
    }

    this.routeSfx(tail, opts.reverb ?? 0.22);
    this.trackSource(osc, chain);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.attack + opts.decay + 0.03);
  }

  /** Helper: schedules a filtered pink-noise swoosh/impact */
  private noise(opts: {
    startTime: number;
    duration: number;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    attack?: number;
    peakGain: number;
    reverb?: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const flt = ctx.createBiquadFilter();
    flt.type = opts.filterType;
    flt.Q.setValueAtTime(opts.q ?? 1.2, opts.startTime);
    flt.frequency.setValueAtTime(Math.max(40, opts.freqStart), opts.startTime);
    if (opts.freqEnd !== undefined) {
      flt.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.freqEnd),
        opts.startTime + opts.duration,
      );
    }

    const g = ctx.createGain();
    const atk = opts.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, opts.startTime);
    g.gain.linearRampToValueAtTime(opts.peakGain, opts.startTime + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    src.connect(flt);
    flt.connect(g);
    this.routeSfx(g, opts.reverb ?? 0.18);
    this.trackSource(src, [src, flt, g]);
    src.start(opts.startTime);
    src.stop(opts.startTime + opts.duration + 0.03);
  }

  /** Helper: lush stereo detuned brass/pad chord voice */
  private brassChord(
    freqs: number[],
    startTime: number,
    duration: number,
    peakGain: number,
    filterPeak = 2400,
    reverb = 0.45,
  ): void {
    freqs.forEach((f, idx) => {
      const spread = freqs.length > 1 ? (idx / (freqs.length - 1) - 0.5) * 0.7 : 0;
      // Dual detuned sawtooth oscillators softened through warm lowpass filter
      this.tone({
        type: 'sawtooth',
        freqStart: f,
        startTime,
        attack: Math.min(0.09, duration * 0.16),
        decay: duration,
        peakGain: peakGain * 0.48,
        detune: -7,
        filterHz: 320,
        filterEndHz: filterPeak,
        reverb,
        pan: spread - 0.12,
      });
      this.tone({
        type: 'sawtooth',
        freqStart: f,
        startTime,
        attack: Math.min(0.09, duration * 0.16),
        decay: duration,
        peakGain: peakGain * 0.48,
        detune: 7,
        filterHz: 320,
        filterEndHz: filterPeak,
        reverb,
        pan: spread + 0.12,
      });
    });
  }

  // ─── PUBLIC LIFECYCLE & SETTINGS ───────────────────────────────────
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.unlocked = true;
    this.syncBackgroundMusic();
  }

  configure(opts: AudioConfigInput): void {
    this.soundEnabled = Boolean(opts.soundEnabled);
    this.musicEnabled = Boolean(opts.musicEnabled);
    this.masterVolume = this.clamp01(opts.masterVolume);
    this.sfxVolume = this.clamp01(opts.sfxVolume);
    this.musicVolume = this.clamp01(opts.musicVolume);
    this.applyGains();
    if (this.unlocked) {
      this.syncBackgroundMusic();
    }
  }

  setFreeSpinsMusic(active: boolean): void {
    this.inFreeSpins = active;
    if (this.ctx && this.musicGain && this.soundEnabled && this.musicEnabled) {
      const target = this.clamp01(this.musicVolume);
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.3);
    }
  }

  getMusicStatus(): MusicStatus {
    return this.musicStatus;
  }

  isWarmed(): boolean {
    return this.assetsWarmed;
  }

  getRegistry(): readonly SoundRegistryEntry[] {
    return SOUND_ENGINE_REGISTRY;
  }

  getActiveVoiceCount(): number {
    return this.activeNodes.size;
  }

  isFreeSpinsMode(): boolean {
    return this.inFreeSpins;
  }

  // ─── INDEPENDENT BACKGROUND MUSIC SLOT (NO TEMPORARY MUSIC) ────────
  private async initBackgroundMusicIfNeeded(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.musicCheckDone) return this.musicAvailable;
    this.musicCheckDone = true;

    try {
      const head = await fetch(BACKGROUND_MUSIC_URL, { method: 'HEAD' });
      const contentType = head.headers.get('content-type') || '';
      if (!head.ok || contentType.includes('text/html')) {
        this.musicAvailable = false;
        this.musicStatus = 'MISSING';
        return false;
      }

      const audio = new Audio(BACKGROUND_MUSIC_URL);
      audio.loop = true;
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      audio.volume = 1;

      const ctx = this.ensureContext();
      if (ctx && this.musicGain && !this.musicSourceNode) {
        try {
          this.musicSourceNode = ctx.createMediaElementSource(audio);
          this.musicSourceNode.connect(this.musicGain);
        } catch {
          this.musicSourceNode = null;
        }
      }

      this.musicAudio = audio;
      this.musicAvailable = true;
      this.musicStatus = 'READY';
      return true;
    } catch {
      this.musicAvailable = false;
      this.musicStatus = 'MISSING';
      return false;
    }
  }

  private clearMusicFade(): void {
    if (this.musicFadeTimer) {
      clearTimeout(this.musicFadeTimer);
      this.musicFadeTimer = null;
    }
  }

  private syncBackgroundMusic(): void {
    if (typeof window === 'undefined' || !this.unlocked) return;
    const shouldPlay =
      this.soundEnabled &&
      this.musicEnabled &&
      this.masterVolume > 0 &&
      this.musicVolume > 0;

    void (async () => {
      const ready = await this.initBackgroundMusicIfNeeded();
      if (!ready || !this.musicAudio) return;

      this.clearMusicFade();
      if (shouldPlay) {
        this.applyGains();
        if (this.musicAudio.paused) {
          if (this.ctx && this.musicGain) {
            this.musicGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
            this.musicGain.gain.setTargetAtTime(
              this.clamp01(this.musicVolume),
              this.ctx.currentTime,
              0.38,
            );
          }
          this.musicAudio.play().then(
            () => {
              this.musicStatus = 'PLAYING';
            },
            () => {
              this.musicStatus = 'PAUSED';
            },
          );
        }
      } else if (!this.musicAudio.paused) {
        if (this.ctx && this.musicGain) {
          this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.14);
        }
        this.musicFadeTimer = setTimeout(() => {
          this.musicAudio?.pause();
          this.musicStatus = 'PAUSED';
          this.musicFadeTimer = null;
        }, 280);
      }
    })();
  }

  stopAll(): void {
    this.clearMusicFade();
    for (const node of Array.from(this.activeNodes)) {
      try {
        (node as AudioScheduledSourceNode).stop?.();
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeNodes.clear();
    if (this.musicAudio && !this.musicAudio.paused) {
      this.musicAudio.pause();
      this.musicStatus = 'PAUSED';
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // 1. UI & SPIN / MECHANICAL REEL SOUNDS
  // ═══════════════════════════════════════════════════════════════════

  /** Brushed-metal luxury micro-switch click (zero cartoon pop) */
  playClick(): void {
    if (!this.canTrigger('click')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone({
      type: 'sine',
      freqStart: 220,
      freqEnd: 92,
      startTime: t,
      attack: 0.002,
      decay: 0.045,
      peakGain: 0.18,
      reverb: 0.06,
    });
    this.noise({
      startTime: t,
      duration: 0.028,
      filterType: 'bandpass',
      freqStart: 2600,
      q: 3.0,
      attack: 0.002,
      peakGain: 0.12,
      reverb: 0.05,
    });
  }

  /** Smooth electro-mechanical turbine spin initiation */
  playSpinStart(): void {
    if (!this.canTrigger('spin_start')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Velvet sub ignition pulse
    this.tone({
      type: 'sine',
      freqStart: 120,
      freqEnd: 58,
      startTime: t,
      attack: 0.008,
      decay: 0.22,
      peakGain: 0.24,
      reverb: 0.12,
    });
    // Sleek turbine swoosh
    this.noise({
      startTime: t,
      duration: 0.28,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 1850,
      q: 1.5,
      attack: 0.04,
      peakGain: 0.16,
      reverb: 0.22,
    });
    // Subtle precision mechanical whirr harmonic
    this.tone({
      type: 'triangle',
      freqStart: 185,
      freqEnd: 370,
      startTime: t,
      attack: 0.03,
      decay: 0.19,
      peakGain: 0.09,
      filterHz: 1100,
      reverb: 0.18,
    });
  }

  /** Weighted magnetic column stop — deeper vault-lock sub thud on final column (col 5) */
  playColumnDrop(colIndex: number): void {
    if (!this.canTrigger('col_drop')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const isFinal = colIndex >= 5;
    const base = 135 - Math.min(colIndex, 5) * 9;

    // Weighted body thud
    this.tone({
      type: 'sine',
      freqStart: isFinal ? 128 : base * 1.15,
      freqEnd: isFinal ? 40 : 52 + colIndex * 2,
      startTime: t,
      attack: 0.003,
      decay: isFinal ? 0.22 : 0.11,
      peakGain: isFinal ? 0.34 : 0.2,
      reverb: isFinal ? 0.28 : 0.12,
    });
    // Precision damped metallic lock tick
    this.tone({
      type: 'triangle',
      freqStart: isFinal ? 310 : 420 + colIndex * 36,
      freqEnd: isFinal ? 140 : 210,
      startTime: t,
      attack: 0.002,
      decay: isFinal ? 0.08 : 0.045,
      peakGain: isFinal ? 0.14 : 0.09,
      filterHz: 1600,
      reverb: 0.1,
    });
    this.noise({
      startTime: t,
      duration: isFinal ? 0.085 : 0.042,
      filterType: 'bandpass',
      freqStart: isFinal ? 900 : 1200 + colIndex * 140,
      q: 2.2,
      attack: 0.002,
      peakGain: isFinal ? 0.14 : 0.08,
      reverb: 0.12,
    });
  }

  /** Refined soft weighted cascade settle after tumble */
  playTumbleFall(): void {
    if (!this.canTrigger('tumble_fall')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    this.tone({
      type: 'sine',
      freqStart: 112,
      freqEnd: 46,
      startTime: t,
      attack: 0.005,
      decay: 0.16,
      peakGain: 0.22,
      reverb: 0.16,
    });
    this.noise({
      startTime: t,
      duration: 0.15,
      filterType: 'lowpass',
      freqStart: 1100,
      freqEnd: 280,
      q: 0.9,
      attack: 0.01,
      peakGain: 0.12,
      reverb: 0.15,
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  // 2. TIERED WIN SOUNDS (Distinct mature architecture per win size)
  // ═══════════════════════════════════════════════════════════════════

  /**
   * Small & Medium cascading cluster wins:
   * - stepIndex === 0 (Small): short, classy electronic crystalline chime
   * - stepIndex >= 1 (Medium): richer layered chord rise with shimmer
   */
  playClusterPop(stepIndex: number): void {
    const isMedium = stepIndex >= 1;
    const key: SoundEventKey = isMedium ? 'win_medium' : 'win_small';
    if (!this.canTrigger(key)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Luxury D-major / Lydian progression
    const roots = [293.66, 329.63, 369.99, 440.0, 493.88, 554.37, 587.33, 659.25];
    const root = roots[Math.min(stepIndex, roots.length - 1)];

    if (!isMedium) {
      // SMALL WIN: concise, refined electronic crystalline dyad + subtle sub ping
      this.tone({
        type: 'sine',
        freqStart: root * 0.5,
        startTime: t,
        attack: 0.005,
        decay: 0.22,
        peakGain: 0.16,
        reverb: 0.16,
      });
      [1, 1.5, 2].forEach((m, i) => {
        this.tone({
          type: i === 0 ? 'triangle' : 'sine',
          freqStart: root * m,
          startTime: t + i * 0.032,
          attack: 0.004,
          decay: 0.26,
          peakGain: 0.13 / (i + 1),
          filterHz: 3400,
          reverb: 0.34,
          pan: (i - 1) * 0.25,
        });
      });
      return;
    }

    // MEDIUM WIN: clear musical climb with warm analog chord + crystalline upper layer
    this.tone({
      type: 'sine',
      freqStart: root * 0.5,
      freqEnd: root * 0.5,
      startTime: t,
      attack: 0.008,
      decay: 0.44,
      peakGain: 0.24,
      reverb: 0.2,
    });
    this.brassChord([root, root * 1.25, root * 1.5], t, 0.38, 0.085, 2100, 0.42);
    [1, 1.25, 1.5, 2.0].forEach((m, i) => {
      this.tone({
        type: 'triangle',
        freqStart: root * m * 2,
        startTime: t + i * 0.036,
        attack: 0.005,
        decay: 0.38,
        peakGain: 0.11 / (1 + i * 0.2),
        filterHz: 4200,
        reverb: 0.44,
        pan: (i / 3 - 0.5) * 0.65,
      });
    });
  }

  /** Distinct celebratory suites for BIG WIN, MEGA WIN, and SUPER WIN */
  playWinTierCelebration(tier: WinTier): void {
    if (tier === WinTier.SUPER) {
      this.playSuperWinFanfare();
    } else if (tier === WinTier.MEGA) {
      this.playMegaWinFanfare();
    } else {
      this.playBigWinFanfare();
    }
  }

  /** BIG WIN: Strong cinematic brass chord + deep sub impact + golden shimmer */
  playBigWinFanfare(): void {
    if (!this.canTrigger('win_big')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Deep punchy impact
    this.tone({
      type: 'sine',
      freqStart: 130,
      freqEnd: 42,
      startTime: t,
      attack: 0.006,
      decay: 0.58,
      peakGain: 0.42,
      reverb: 0.22,
    });
    // Wide luxury D-maj9 brass hit
    this.brassChord([146.83, 220.0, 293.66, 369.99, 440.0], t, 1.25, 0.12, 2600, 0.52);
    // Ascending golden arpeggio
    const arp = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
    arp.forEach((f, i) => {
      this.tone({
        type: 'triangle',
        freqStart: f,
        startTime: t + 0.06 + i * 0.075,
        attack: 0.008,
        decay: 0.68,
        peakGain: 0.13,
        filterHz: 4600,
        reverb: 0.52,
        pan: (i / (arp.length - 1) - 0.5) * 0.75,
      });
    });
  }

  /** MEGA WIN: Escalating festival crescendo with deep bass & electric shimmer */
  playMegaWinFanfare(): void {
    if (!this.canTrigger('win_mega')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Dramatic riser into double sub bass hits
    this.noise({
      startTime: t,
      duration: 0.35,
      filterType: 'bandpass',
      freqStart: 300,
      freqEnd: 4200,
      q: 1.6,
      attack: 0.24,
      peakGain: 0.18,
      reverb: 0.32,
    });
    [0, 0.52].forEach((offset, idx) => {
      this.tone({
        type: 'sine',
        freqStart: idx === 0 ? 138 : 110,
        freqEnd: 36,
        startTime: t + offset,
        attack: 0.006,
        decay: 0.72,
        peakGain: 0.46,
        reverb: 0.24,
      });
    });

    // Two-bar ascending majestic brass progression (Dmaj9 -> Emaj9)
    this.brassChord([146.83, 220, 293.66, 369.99, 493.88], t + 0.02, 0.62, 0.13, 2900, 0.55);
    this.brassChord([164.81, 246.94, 329.63, 415.30, 554.37], t + 0.52, 1.35, 0.15, 3400, 0.62);

    const sparkle = [587.33, 739.99, 880, 1108.73, 1174.66, 1318.51, 1479.98, 1760];
    sparkle.forEach((f, i) => {
      this.tone({
        type: 'sine',
        freqStart: f,
        startTime: t + 0.14 + i * 0.095,
        attack: 0.006,
        decay: 0.85,
        peakGain: 0.12,
        reverb: 0.62,
        pan: Math.sin(i * 1.1) * 0.75,
      });
    });
  }

  /** SUPER WIN: Royal jackpot climax suite */
  playSuperWinFanfare(): void {
    if (!this.canTrigger('win_super')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    this.playMegaWinFanfare();
    this.tone({
      type: 'sawtooth',
      freqStart: 73.42,
      startTime: t + 0.8,
      attack: 0.04,
      decay: 1.5,
      peakGain: 0.22,
      filterHz: 260,
      filterEndHz: 680,
      reverb: 0.4,
    });
    this.brassChord([196.0, 293.66, 392.0, 493.88, 587.33, 739.99], t + 0.95, 1.75, 0.14, 3800, 0.68);
  }

  // ═══════════════════════════════════════════════════════════════════
  // 3. MULTIPLIER BOMB SOUNDS (Landing + X2–10 / X15–100 / X1000)
  // ═══════════════════════════════════════════════════════════════════

  /** Deep, glossy entrance when a multiplier bomb lands on the board */
  playMultiplierLand(value = 2): void {
    if (!this.canTrigger('mult_land')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const isHigh = value >= 15;
    const isHuge = value >= 100;

    // Obsidian sub drop
    this.tone({
      type: 'sine',
      freqStart: isHuge ? 148 : 132,
      freqEnd: isHuge ? 38 : 48,
      startTime: t,
      attack: 0.005,
      decay: isHuge ? 0.45 : 0.26,
      peakGain: isHuge ? 0.4 : isHigh ? 0.32 : 0.26,
      reverb: 0.22,
    });
    // Glossy metallic ring
    const ringFreq = isHuge ? 880 : isHigh ? 659.25 : 523.25;
    this.tone({
      type: 'triangle',
      freqStart: ringFreq,
      startTime: t,
      attack: 0.004,
      decay: isHuge ? 0.58 : 0.34,
      peakGain: 0.14,
      filterHz: 3800,
      reverb: 0.45,
    });
    this.tone({
      type: 'sine',
      freqStart: ringFreq * 1.5,
      startTime: t + 0.02,
      attack: 0.004,
      decay: isHuge ? 0.52 : 0.28,
      peakGain: 0.09,
      reverb: 0.5,
    });
  }

  /**
   * Multiplier activation sound scaled by exact bomb value:
   * - X2 to X10: crisp short electronic chime
   * - X15 to X100: stronger escalating harmonic surge + sub punch
   * - X1000: delegated to playX1000Fanfare()
   */
  playMultiplierBlast(value = 2): void {
    if (value >= 1000) {
      this.playX1000Fanfare();
      return;
    }

    const isMid = value >= 15;
    if (!this.canTrigger(isMid ? 'mult_mid' : 'mult_low', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (!isMid) {
      // X2 – X10: sleek, concise electronic pulse + glossy glass snap
      const pitch = 392 + Math.min(value, 10) * 18;
      this.tone({
        type: 'sine',
        freqStart: 130,
        freqEnd: 58,
        startTime: t,
        attack: 0.004,
        decay: 0.16,
        peakGain: 0.22,
        reverb: 0.15,
      });
      this.tone({
        type: 'triangle',
        freqStart: pitch,
        freqEnd: pitch * 1.498,
        startTime: t,
        attack: 0.004,
        decay: 0.22,
        peakGain: 0.16,
        filterHz: 3200,
        reverb: 0.34,
      });
      this.tone({
        type: 'sine',
        freqStart: pitch * 2,
        startTime: t + 0.025,
        attack: 0.004,
        decay: 0.2,
        peakGain: 0.08,
        reverb: 0.38,
      });
      return;
    }

    // X15 – X100: escalating power surge with deep bass & richer chord
    const intensity = Math.min(1, (value - 15) / 85); // 0..1
    const base = 329.63 + intensity * 110;
    this.tone({
      type: 'sine',
      freqStart: 145,
      freqEnd: 38,
      startTime: t,
      attack: 0.005,
      decay: 0.42,
      peakGain: 0.32 + intensity * 0.12,
      reverb: 0.24,
    });
    this.noise({
      startTime: t,
      duration: 0.24,
      filterType: 'bandpass',
      freqStart: 500,
      freqEnd: 3200 + intensity * 1600,
      q: 1.8,
      attack: 0.03,
      peakGain: 0.16,
      reverb: 0.32,
    });
    this.brassChord([base, base * 1.25, base * 1.5, base * 2], t, 0.5 + intensity * 0.3, 0.10 + intensity * 0.04, 2900, 0.48);
  }

  /** X1000: Ultra-rare legendary cinematic bass drop + brass explosion */
  playX1000Fanfare(): void {
    if (!this.canTrigger('mult_x1000', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // 1. Sudden cinematic tension rise
    this.noise({
      startTime: t,
      duration: 0.28,
      filterType: 'bandpass',
      freqStart: 260,
      freqEnd: 4600,
      q: 2.0,
      attack: 0.22,
      peakGain: 0.22,
      reverb: 0.4,
    });
    // 2. Thunderous 808 sub bass explosion
    this.tone({
      type: 'sine',
      freqStart: 165,
      freqEnd: 29,
      startTime: t + 0.18,
      attack: 0.006,
      decay: 1.25,
      peakGain: 0.55,
      reverb: 0.28,
    });
    this.noise({
      startTime: t + 0.18,
      duration: 0.42,
      filterType: 'lowpass',
      freqStart: 2600,
      freqEnd: 180,
      q: 0.8,
      attack: 0.006,
      peakGain: 0.24,
      reverb: 0.38,
    });
    // 3. Majestic royal brass impact (D-power -> D-maj9)
    this.brassChord([73.42, 146.83, 220, 293.66, 369.99, 440, 587.33], t + 0.19, 1.85, 0.145, 3900, 0.68);
    // 4. Platinum crystalline crown cascade
    const crown = [587.33, 739.99, 880, 1174.66, 1479.98, 1760, 2349.32];
    crown.forEach((f, idx) => {
      this.tone({
        type: 'triangle',
        freqStart: f,
        startTime: t + 0.22 + idx * 0.068,
        attack: 0.005,
        decay: 1.15,
        peakGain: 0.14,
        filterHz: 5600,
        reverb: 0.65,
        pan: (idx / (crown.length - 1) - 0.5) * 0.85,
      });
    });
  }

  // ═══════════════════════════════════════════════════════════════════
  // 4. BONUS ACTIVATION, BURSTS, 10 FREE SPINS & +5 RETRIGGER
  // ═══════════════════════════════════════════════════════════════════

  /** Resonant anticipation crystal bell rising with each Bonus Lollipop landed */
  playScatterLand(scatterNum: number): void {
    if (!this.canTrigger('scatter_land', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const idx = Math.max(0, Math.min(scatterNum - 1, 5));
    const freqs = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
    const f = freqs[idx];

    this.tone({
      type: 'sine',
      freqStart: f * 0.5,
      startTime: t,
      attack: 0.005,
      decay: 0.36,
      peakGain: 0.24,
      reverb: 0.22,
    });
    this.tone({
      type: 'triangle',
      freqStart: f,
      startTime: t,
      attack: 0.004,
      decay: 0.45,
      peakGain: 0.18,
      filterHz: 3800,
      reverb: 0.48,
    });
    this.tone({
      type: 'sine',
      freqStart: f * 2,
      startTime: t + 0.018,
      attack: 0.004,
      decay: 0.38,
      peakGain: 0.09,
      reverb: 0.52,
    });
  }

  /** Phase 1: Sudden dramatic discovery riser when 4+ lollipops lock in */
  playBonusDiscoverRise(): void {
    if (!this.canTrigger('bonus_discover', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Tension noise sweep
    this.noise({
      startTime: t,
      duration: 1.05,
      filterType: 'bandpass',
      freqStart: 220,
      freqEnd: 3400,
      q: 1.9,
      attack: 0.85,
      peakGain: 0.18,
      reverb: 0.42,
    });
    // Rising filtered sub-brass tension
    this.tone({
      type: 'sawtooth',
      freqStart: 146.83,
      freqEnd: 293.66,
      startTime: t,
      attack: 0.25,
      decay: 0.88,
      peakGain: 0.13,
      filterHz: 260,
      filterEndHz: 2100,
      reverb: 0.48,
    });
    // Accelerating crystalline anticipation pulse
    const offsets = [0, 0.28, 0.52, 0.72, 0.88];
    const notes = [293.66, 369.99, 440, 587.33, 739.99];
    offsets.forEach((off, i) => {
      this.tone({
        type: 'sine',
        freqStart: notes[i],
        startTime: t + off,
        attack: 0.006,
        decay: 0.32,
        peakGain: 0.12 + i * 0.02,
        reverb: 0.52,
        pan: (i % 2 === 0 ? -0.35 : 0.35),
      });
    });
  }

  /** Phase 2: Mature crystal-vault shatter & sub punch for each lollipop opening */
  playCandyBurstExplosion(burstIndex = 0): void {
    if (!this.canTrigger('candy_burst', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const lift = Math.pow(1.07, Math.min(burstIndex, 5));

    // Tight cinema sub-pop punch
    this.tone({
      type: 'sine',
      freqStart: 155 * lift,
      freqEnd: 42,
      startTime: t,
      attack: 0.004,
      decay: 0.28,
      peakGain: 0.36,
      reverb: 0.2,
    });
    // Glossy filtered shatter transient
    this.noise({
      startTime: t,
      duration: 0.22,
      filterType: 'bandpass',
      freqStart: 1800 * lift,
      freqEnd: 650,
      q: 1.3,
      attack: 0.004,
      peakGain: 0.2,
      reverb: 0.34,
    });
    // Rich crystalline burst chord
    [440, 554.37, 659.25].forEach((f, i) => {
      this.tone({
        type: 'triangle',
        freqStart: f * lift,
        startTime: t + i * 0.018,
        attack: 0.004,
        decay: 0.42,
        peakGain: 0.11 / (1 + i * 0.25),
        filterHz: 4200,
        reverb: 0.52,
        pan: (i - 1) * 0.4,
      });
    });
  }

  /** Phase 3: Short cinematic celebratory fanfare for 10 FREE SPINS */
  playBonusFanfare10Spins(): void {
    if (!this.canTrigger('bonus_10fs', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Timpani/sub opening strike
    this.tone({
      type: 'sine',
      freqStart: 146.83,
      freqEnd: 38,
      startTime: t,
      attack: 0.006,
      decay: 0.85,
      peakGain: 0.44,
      reverb: 0.3,
    });
    // Regal brass major-9th swell
    this.brassChord([146.83, 220, 293.66, 369.99, 440, 554.37], t, 1.35, 0.125, 3100, 0.58);

    // Memorable 6-note cinematic motif
    const motif = [293.66, 440.0, 587.33, 554.37, 587.33, 880.0];
    const times = [0.02, 0.14, 0.26, 0.40, 0.52, 0.66];
    motif.forEach((f, i) => {
      this.tone({
        type: 'triangle',
        freqStart: f,
        startTime: t + times[i],
        attack: 0.008,
        decay: i === motif.length - 1 ? 1.15 : 0.45,
        peakGain: 0.16,
        filterHz: 4800,
        reverb: 0.55,
        pan: (i / (motif.length - 1) - 0.5) * 0.65,
      });
    });
  }

  /** Distinct dual-stage power surge specifically for +5 FREE SPINS retrigger */
  playRetriggerSurge(): void {
    if (!this.canTrigger('bonus_retrigger_5fs', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Dual rising brass/sub hits (clearly different rhythm from 10 FS suite)
    [0, 0.22].forEach((off, idx) => {
      const root = idx === 0 ? 329.63 : 440.0;
      this.tone({
        type: 'sine',
        freqStart: root * 0.35,
        freqEnd: 46,
        startTime: t + off,
        attack: 0.005,
        decay: 0.34,
        peakGain: 0.34,
        reverb: 0.22,
      });
      this.brassChord([root, root * 1.25, root * 1.5], t + off, 0.55, 0.11, 3200, 0.5);
    });
    // Silver harmonic shimmer cap
    [659.25, 880, 1108.73, 1318.51].forEach((f, i) => {
      this.tone({
        type: 'sine',
        freqStart: f,
        startTime: t + 0.24 + i * 0.048,
        attack: 0.005,
        decay: 0.65,
        peakGain: 0.13,
        reverb: 0.58,
        pan: (i - 1.5) * 0.35,
      });
    });
  }

  /** Phase 4: Wide, atmospheric velvet portal sweep entering Free Spins world */
  playLollipopWipe(): void {
    if (!this.canTrigger('bonus_world_transition', true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Deep velvet swell
    this.tone({
      type: 'sine',
      freqStart: 73.42,
      freqEnd: 110.0,
      startTime: t,
      attack: 0.35,
      decay: 1.05,
      peakGain: 0.28,
      reverb: 0.45,
    });
    // Wide filtered atmospheric sweep
    this.noise({
      startTime: t,
      duration: 1.25,
      filterType: 'bandpass',
      freqStart: 180,
      freqEnd: 2800,
      q: 1.0,
      attack: 0.42,
      peakGain: 0.16,
      reverb: 0.56,
    });
    // Shimmering open fifth chord wash
    this.brassChord([146.83, 220.0, 293.66, 440.0], t + 0.1, 1.1, 0.06, 1750, 0.68);
  }
}

export const candyAudio = new CandyAudioManager();
