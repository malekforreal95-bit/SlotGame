export interface RngSource {
  /** Returns a float in [0, 1) */
  next(): number;
}

/** Deterministic Mulberry32 PRNG for reproducible tests & simulations */
export class SeededRng implements RngSource {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/** Unbiased cryptographic RNG using Web Crypto when available */
export class CryptoRng implements RngSource {
  private buffer = new Uint32Array(1);

  next(): number {
    const g = globalThis as { crypto?: { getRandomValues?: (arr: Uint32Array) => Uint32Array } };
    if (g.crypto && typeof g.crypto.getRandomValues === 'function') {
      g.crypto.getRandomValues(this.buffer);
      return this.buffer[0] / 4294967296;
    }
    return Math.random();
  }
}

export interface WeightedEntry<T> {
  value: T;
  weight: number;
}

export function pickWeighted<T>(entries: WeightedEntry<T>[], rng: RngSource): T {
  let total = 0;
  for (let i = 0; i < entries.length; i++) {
    total += entries[i].weight;
  }
  if (total <= 0) {
    throw new Error('pickWeighted: total weight must be positive');
  }
  let target = rng.next() * total;
  for (let i = 0; i < entries.length; i++) {
    target -= entries[i].weight;
    if (target < 0) {
      return entries[i].value;
    }
  }
  return entries[entries.length - 1].value;
}

export function randomInt(min: number, maxInclusive: number, rng: RngSource): number {
  return min + Math.floor(rng.next() * (maxInclusive - min + 1));
}
