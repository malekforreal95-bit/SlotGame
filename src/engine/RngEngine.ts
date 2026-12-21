/**
 * RngEngine — Cryptographically secure, unbiased RNG using Web Crypto API.
 * Uses rejection sampling to guarantee zero modulo bias for integer and weighted draws.
 */

export interface RandomSource {
  /** Returns a uniform integer in [0, maxExclusive). */
  nextInt(maxExclusive: number): number;
  /** Returns a uniform float in [0, 1). */
  nextFloat(): number;
}

const UINT32_RANGE = 0x1_0000_0000; // 2^32

export class CryptoRandomSource implements RandomSource {
  private readonly buffer = new Uint32Array(1);
  private fallbackState = (Date.now() ^ 0x9e3779b9) >>> 0;

  private nextUint32(): number {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(this.buffer);
      return this.buffer[0] >>> 0;
    }
    // Deterministic xorshift32 fallback only for constrained runtimes lacking Web Crypto
    let x = this.fallbackState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.fallbackState = x >>> 0;
    return this.fallbackState;
  }

  public nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_RANGE) {
      throw new RangeError(`maxExclusive must be an integer in (0, 2^32], received ${maxExclusive}`);
    }
    if (maxExclusive === 1) return 0;

    // Rejection sampling eliminates modulo bias completely.
    const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
    let candidate = this.nextUint32();
    while (candidate >= limit) {
      candidate = this.nextUint32();
    }
    return candidate % maxExclusive;
  }

  public nextFloat(): number {
    return this.nextUint32() / UINT32_RANGE;
  }
}

export class SeededRandomSource implements RandomSource {
  private state: number;

  constructor(seed: number) {
    this.state = (seed >>> 0) || 1;
  }

  private nextUint32(): number {
    // Mulberry32 PRNG strictly for reproducible automated tests
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  public nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_RANGE) {
      throw new RangeError(`maxExclusive must be an integer in (0, 2^32], received ${maxExclusive}`);
    }
    if (maxExclusive === 1) return 0;
    const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
    let candidate = this.nextUint32();
    while (candidate >= limit) {
      candidate = this.nextUint32();
    }
    return candidate % maxExclusive;
  }

  public nextFloat(): number {
    return this.nextUint32() / UINT32_RANGE;
  }
}

export function selectWeighted<T extends { weight: number }>(
  items: readonly T[],
  rng: RandomSource,
): T {
  if (items.length === 0) {
    throw new Error('Cannot select from empty weighted list');
  }
  let totalWeight = 0;
  for (const item of items) {
    if (!Number.isInteger(item.weight) || item.weight < 0) {
      throw new Error(`Invalid weight: ${item.weight}`);
    }
    totalWeight += item.weight;
  }
  if (totalWeight <= 0) {
    throw new Error('Total weight must be > 0');
  }

  const roll = rng.nextInt(totalWeight);
  let cumulative = 0;
  for (const item of items) {
    cumulative += item.weight;
    if (roll < cumulative) {
      return item;
    }
  }
  return items[items.length - 1];
}

export function generateUniqueId(prefix: string): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
