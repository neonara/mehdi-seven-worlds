/**
 * Gameplay time. Everything that moves on a timer (player now, the Watcher later)
 * advances through `simulate`, so it covers the same ground at any frame rate.
 */

/** Longest single step. Keeps collision and easing behaving the same everywhere. */
export const MAX_STEP = 1 / 60;
/**
 * Longest frame that is caught up. Beyond this (tab was hidden, a long stall) time
 * is dropped instead of teleporting things, so below 4 fps the game does slow down.
 */
export const MAX_FRAME = 0.25;

export function simulate(delta: number, step: (dt: number) => void) {
  const time = Math.min(delta, MAX_FRAME);
  if (!(time > 0)) return;
  const steps = Math.ceil(time / MAX_STEP - 1e-6);
  for (let i = 0; i < steps; i++) step(time / steps);
}
