/**
 * A small seeded random generator (mulberry32). The director draws every chance
 * from it, so a run is reproducible from its seed, and the position in the
 * sequence can be saved and resumed.
 */
export interface Seeded {
  /** The generator's whole state: one 32-bit number. */
  rng: number;
}

/** A fresh seed from the clock, for a new run. Tests pass their own. */
export const newSeed = () => (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;

/** Next number in [0, 1). Moves the state on. */
export function draw(s: Seeded): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A random number in [min, max). */
export const between = (s: Seeded, min: number, max: number) => min + draw(s) * (max - min);

/** One entry at random, or undefined for an empty list. */
export const pick = <T>(s: Seeded, list: readonly T[]): T | undefined => list[Math.floor(draw(s) * list.length)];
