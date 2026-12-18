/**
 * Deterministic PRNG (Mulberry32) so offline catch-up and breeding/molt rolls
 * are 100% pure and reproducible across client and server.
 */
export interface SeededRng {
  next(): number;
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T | undefined;
}

export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    range(min: number, max: number): number {
      return min + next() * (max - min);
    },
    int(min: number, maxInclusive: number): number {
      return Math.floor(min + next() * (maxInclusive - min + 1));
    },
    pick<T>(items: readonly T[]): T | undefined {
      if (items.length === 0) return undefined;
      return items[Math.floor(next() * items.length)];
    },
  };
}

export function hashStringToSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministically derives a UUID-shaped identifier from a seed string.
 * Used by pure simulation so offspring IDs are reproducible across client/server replays.
 */
export function deterministicUuidFromSeed(seed: string): string {
  let hex = '';
  for (let i = 0; i < 4; i++) {
    hex += hashStringToSeed(`${seed}#${i}`).toString(16).padStart(8, '0');
  }
  const chars = hex.split('');
  chars[12] = '4';
  chars[16] = ((parseInt(chars[16] ?? '0', 16) & 0x3) | 0x8).toString(16);
  const normalized = chars.join('');
  return `${normalized.slice(0, 8)}-${normalized.slice(8, 12)}-${normalized.slice(12, 16)}-${normalized.slice(16, 20)}-${normalized.slice(20, 32)}`;
}
