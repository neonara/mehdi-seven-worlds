/**
 * The lantern's flame under strain. Holding one of the Choir still wears it down; it sinks as a warning, then goes out for a few
 * seconds and catches again by itself. An embrace puts it out at once. Pure.
 */
import { FLAME } from './choir.config';

export interface Flame {
  /** 1 burning well, 0 about to go out. */
  left: number;
  /** Seconds until it catches again; 0 while it burns. */
  out: number;
}

export const newFlame = (): Flame => ({ left: 1, out: 0 });
export const snuffed = (): Flame => ({ left: 0, out: FLAME.dark });

export function stepFlame(f: Flame, strained: boolean, dt: number): Flame {
  if (f.out > 0) {
    const out = Math.max(0, f.out - dt);
    return out > 0 ? { left: 0, out } : { left: FLAME.again, out: 0 };
  }
  const left = Math.min(1, Math.max(0, f.left + (strained ? -dt / FLAME.lasts : dt / FLAME.recovers)));
  return left > 0 ? { left, out: 0 } : snuffed();
}

/** How bright it burns, 0 to 1: it can be seen sinking well before it goes. */
export const burning = (f: Flame) => (f.out > 0 ? 0 : FLAME.low + (1 - FLAME.low) * Math.min(1, f.left / 0.8));
