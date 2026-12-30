/**
 * What a bullet can hit besides the Watcher and the walls: bugs and breakable things register themselves here while
 * they exist, and are asked what they are made of when a shot reaches them. It holds no rules of its own.
 */
import type { Firearm } from '../../core/combat/arsenal';
import type { Shape, Vec3 } from '../../core/combat/hitscan';

export interface Strike {
  damage: number;
  gun: Firearm;
  point: Vec3;
  /** The way the bullet was travelling (a unit vector). */
  direction: Vec3;
}

export interface Hittable {
  kind: 'bug' | 'prop';
  /** Where it is to be hit now, or null if it cannot be (dead, broken, not yet there). */
  target(): Shape | null;
  /** A bullet reached it. */
  hit(strike: Strike): void;
}

export const hittables = new Map<string, Hittable>();

/** Registers one; returns the function that takes it away. */
export function register(id: string, hittable: Hittable) {
  hittables.set(id, hittable);
  return () => void (hittables.get(id) === hittable && hittables.delete(id));
}

/** What the Watcher is told: bullets, blasts and rockets to the head that reached it since the brain last looked. */
export const bullets = { hits: 0, blasts: 0, headshots: 0 };
