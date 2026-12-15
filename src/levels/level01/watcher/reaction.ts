/**
 * How the Watcher shows a pipe blow: it is bent back for a moment, held still for a few
 * frames as the pipe lands, and flashes. No three.js, so the timing is tested in Node.
 * `blow()` starts it afresh each time, so that blows close together each show.
 */
import { WATCHER } from './watcher.config';
import type { BlowRecord } from './brain';

export interface Reaction {
  /** Seconds since the last blow, or Infinity when there has been none. */
  age: number;
  /** How hard that blow was: 0 for none. */
  strength: number;
  /** Seconds of hit-stop left. */
  freeze: number;
  /** Seconds of flash left, and how long this flash lasts in all. */
  flash: number;
  flashFor: number;
  /** Which way it is bent, away from you. */
  dx: number;
  dz: number;
}

export const newReaction = (): Reaction => ({ age: Infinity, strength: 0, freeze: 0, flash: 0, flashFor: 1, dx: 0, dz: 1 });

const { react } = WATCHER;

export function blow(r: Reaction, b: BlowRecord) {
  const heavy = b.heavy || b.kind === 'break' || b.kind === 'finish';
  r.age = 0;
  r.strength = b.kind === 'flinch' ? react.flinch : heavy ? react.heavy : 1;
  r.freeze = b.kind === 'flinch' ? react.freeze.flinch : heavy ? react.freeze.heavy : react.freeze.light;
  r.flashFor = heavy ? react.flash.heavy : react.flash.seconds;
  r.flash = r.flashFor;
  r.dx = b.dx;
  r.dz = b.dz;
}

/** The speed the Watcher's animation should run at this frame: nearly stopped while it is held. */
export const HOLD = 0.1;

/** Advances by `dt` and returns the animation speed for this frame (1, or `HOLD` while held). */
export function step(r: Reaction, dt: number): number {
  const held = r.freeze > 0;
  r.freeze = Math.max(0, r.freeze - dt);
  r.flash = Math.max(0, r.flash - dt);
  // The bend waits out the hit-stop so that it is seen to begin when the pipe lands.
  if (!held) r.age += dt;
  return held ? HOLD : 1;
}

/** How far it is bent back, in radians, at this moment. Negative on the rebound. */
export function lean(r: Reaction): number {
  if (!Number.isFinite(r.age)) return 0;
  const a = react.lean * r.strength * Math.sin(react.rate * r.age) * Math.exp(-react.decay * r.age);
  return Math.abs(a) < 1e-4 ? 0 : a;
}

/** 0 to 1: how lit up it is. */
export function flash(r: Reaction): number {
  return r.flash > 0 ? Math.min(1, r.flash / r.flashFor) : 0;
}
