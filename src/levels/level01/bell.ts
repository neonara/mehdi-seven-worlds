/**
 * Ringing the church bell: the player holds the rope and the bell fills up. A
 * blow knocks them off it for a moment, and what was already pulled stays. No
 * three.js or React: the rule is a plain step function, tested in Node.
 */
import { create } from 'zustand';

export const BELL = {
  /** Seconds of pulling, unbroken, to ring it from nothing. */
  seconds: 8,
  /** Seconds a blow keeps the player off the rope. */
  stagger: 1.2,
};

export interface Pull {
  progress: number;
  /** Seconds left in which a blow keeps the player off the rope. */
  stagger: number;
  /** How many blows had landed when last looked at. */
  hits: number;
  pulling: boolean;
}

export const newPull = (progress = 0, hits = 0): Pull => ({ progress, stagger: 0, hits, pulling: false });

/**
 * One step. `held` is the use button, `aimed` whether the rope is what the
 * player is facing within reach, `hits` the running count of blows taken.
 */
export function stepPull(p: Pull, dt: number, { held, aimed, hits }: { held: boolean; aimed: boolean; hits: number }): Pull {
  const struck = hits > p.hits;
  const stagger = struck ? BELL.stagger : Math.max(0, p.stagger - dt);
  const pulling = held && aimed && stagger <= 0;
  return { progress: Math.min(1, p.progress + (pulling ? dt / BELL.seconds : 0)), stagger, hits, pulling };
}

/** What the screen shows while the bell is being rung. */
export const useBell = create<{ progress: number; pulling: boolean; staggered: boolean }>(() => ({
  progress: 0,
  pulling: false,
  staggered: false,
}));
