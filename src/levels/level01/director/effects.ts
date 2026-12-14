/**
 * What the active events do to the world, as plain numbers the renderer reads
 * each frame. The shapes of the lights going out, the knock, the window, the torch
 * and the mist are all here, so they can be tested without a screen.
 */
import type { Active, DirectorState } from './types';

/** Linear steps through [seconds, value] pairs; holds the last value. */
export function curve(points: readonly (readonly [number, number])[], t: number): number {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [t1, v1] = points[i];
    if (t <= t1) {
      const [t0, v0] = points[i - 1];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return points[points.length - 1][1];
}

/** A lamp that dips, comes back, dips again and goes out for a breath before it steadies. */
const STUTTER = [[0, 1], [0.25, 0.15], [0.45, 1], [0.7, 0.05], [0.85, 0.6], [1.1, 0], [1.9, 0], [2.1, 0.9], [2.3, 0.2], [2.6, 1]] as const;
export const lampGain = (t: number) => curve(STUTTER, t);

/** Three knocks at these times (seconds), each a small shudder of the door that dies away. */
export const KNOCKS = [0.4, 1.7, 3.2] as const;
export const KNOCK = { decay: 9, rate: 38, size: 0.05 };
export function doorShudder(t: number): number {
  let sum = 0;
  for (const at of KNOCKS) {
    const dt = t - at;
    if (dt >= 0 && dt < 1) sum += Math.exp(-dt * KNOCK.decay) * Math.sin(dt * KNOCK.rate);
  }
  return sum * KNOCK.size;
}

/** A window that warms to a flicker and cools: 0 dark, 1 full. */
const WINDOW = [[0, 0], [0.5, 0.8], [1.2, 0.45], [1.6, 0.9], [3.6, 0.85], [4.2, 0.3], [4.6, 0.7], [5.4, 0]] as const;
export const windowGlow = (t: number) => curve(WINDOW, t);

/** The torch's lamp, in the order it goes: a flicker, a long dark, a flicker back. */
const TORCH = [[0, 1], [0.3, 0.3], [0.6, 1], [0.9, 0.1], [1.2, 0.7], [1.6, 0], [2, 0], [8, 0], [8.2, 0.6], [8.4, 0.1], [8.8, 1]] as const;
export const torchGain = (t: number) => curve(TORCH, t);

/** The mist thickens over 4 s, holds, and thins over 6 s: a multiple of the normal fog. */
export const MIST = { scale: 2.15, rise: 4, hold: 20, fall: 6 };
export function mistScale(t: number): number {
  return 1 + (MIST.scale - 1) * curve([[0, 0], [MIST.rise, 1], [MIST.rise + MIST.hold, 1], [MIST.rise + MIST.hold + MIST.fall, 0]], t);
}

export interface Effects {
  /** Lamp source id to brightness (0 to 1). Lamps not listed are normal. */
  lamps: Map<number, number>;
  /** How far the House C front windows glow. */
  window: number;
  /** A multiple of the normal fog density. */
  fog: number;
  /** A multiple of the flashlight's brightness. */
  torch: number;
  /** Radians the church door leaves are knocked off true. */
  door: number;
}

export const NO_EFFECTS = (): Effects => ({ lamps: new Map(), window: 0, fog: 1, torch: 1, door: 0 });

const age = (a: Active, now: number) => now - a.start;

/** What the world looks like at `now`, written into `out` so a frame allocates nothing. */
export function effectsAt(s: DirectorState, now: number, out: Effects = NO_EFFECTS()): Effects {
  out.lamps.clear();
  out.window = 0;
  out.fog = 1;
  out.torch = 1;
  out.door = 0;
  for (const a of s.active) {
    const t = age(a, now);
    switch (a.id) {
      case 'lamp-stutter':
        out.lamps.set(a.params.lamp as number, lampGain(t));
        break;
      case 'church-knock':
        out.door = doorShudder(t);
        break;
      case 'lit-window':
        out.window = windowGlow(t);
        break;
      case 'torch-stutter':
        out.torch = torchGain(t);
        break;
      case 'mist-comes-in':
        out.fog = mistScale(t);
        break;
    }
  }
  return out;
}
