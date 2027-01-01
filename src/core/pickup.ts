/**
 * Picking something up, step by step. Pure: it knows how long each step lasts, when the thing is taken and what an
 * interruption does; it does not know what the thing is, draw anything or touch the inventory.
 *
 *   clear    the hand that will reach puts its weapon away (left out when it is empty)
 *   approach the player steps up to it
 *   reach    the hand goes to it and opens
 *   grip     the fingers close on it
 *   lift     it comes up and towards the player, in the hand
 *   stow     hand and thing go down out of sight
 *   return   the empty hand, or the weapon, comes back; anything else may start
 *
 * `taken` is said once: when the grip has closed, or for a few things once they are lifted. Before that an interruption
 * leaves the thing where it lay; after it the thing is the player's, and an interruption only hurries the end.
 */
export type PickupPhase = 'clear' | 'approach' | 'reach' | 'grip' | 'lift' | 'stow' | 'return';

export interface PickupTimes {
  clear: number;
  /** The most the approach may last. */
  approach: number;
  reach: number;
  grip: number;
  lift: number;
  stow: number;
  return: number;
}

export interface Pickup {
  phase: PickupPhase;
  /** Seconds into the phase. */
  t: number;
  times: PickupTimes;
  /** When it is the player's. */
  commit: 'grip' | 'lift';
  taken: boolean;
  /** Ended before it was taken. */
  cancelled: boolean;
}

export interface PickupInput {
  /** The hand has nothing in it now. */
  handFree: boolean;
  /** Close enough to reach, or as close as the player can get. */
  near: boolean;
  /** It can no longer be reached: walked away from, or behind a wall. */
  lost: boolean;
}

const ORDER: readonly PickupPhase[] = ['clear', 'approach', 'reach', 'grip', 'lift', 'stow', 'return'];
/** A hurried stow, and the hand coming back from one, in seconds. */
const HURRY = 0.14;
const BACK = 0.18;

export const newPickup = (times: PickupTimes, commit: Pickup['commit'] = 'grip', handFull = false): Pickup => ({
  phase: handFull ? 'clear' : 'approach',
  t: 0,
  times,
  commit,
  taken: false,
  cancelled: false,
});

/** How far through its phase it is, 0 to 1. */
export const progress = (p: Pickup) => Math.min(1, p.times[p.phase] > 0 ? p.t / p.times[p.phase] : 1);

/** The hands are at it: nothing else may be started with them. */
export const busy = (p: Pickup | null) => p !== null && p.phase !== 'return';

export type PickupEvent = 'taken' | 'cancelled' | 'done';

/** Advances by `dt`. A long frame passes through several steps, and still says `taken` exactly once. */
export function stepPickup(p: Pickup, dt: number, input: PickupInput): { pickup: Pickup | null; events: PickupEvent[] } {
  const events: PickupEvent[] = [];
  const next: Pickup = { ...p, t: p.t + dt };
  if (input.lost && !next.taken && next.phase !== 'return' && next.phase !== 'lift') return interrupt(next);
  for (;;) {
    const length = next.times[next.phase];
    const over =
      next.phase === 'clear' ? input.handFree && next.t >= length : next.phase === 'approach' ? input.near || next.t >= length : next.t >= length;
    if (!over) return { pickup: next, events };
    if (next.phase === next.commit && !next.taken) {
      next.taken = true;
      events.push('taken');
    }
    if (next.phase === 'return') return { pickup: null, events: [...events, 'done'] };
    // What waits for the world starts the next step afresh; a timed one hands on what it ran over by.
    next.t = next.phase === 'clear' || next.phase === 'approach' ? 0 : next.t - length;
    next.phase = ORDER[ORDER.indexOf(next.phase) + 1];
  }
}

/** Something else needs the hands, or a blow has landed. What is already off its place and in the hand is kept. */
export function interrupt(p: Pickup): { pickup: Pickup; events: PickupEvent[] } {
  if (p.phase === 'return') return { pickup: p, events: [] };
  if (!p.taken && p.phase !== 'lift') return { pickup: { ...p, phase: 'return', t: 0, cancelled: true }, events: ['cancelled'] };
  const events: PickupEvent[] = p.taken ? [] : ['taken'];
  const next = { ...p, taken: true };
  // Put away quickly rather than dropped.
  const times = { ...p.times, return: Math.min(p.times.return, BACK) };
  if (p.phase === 'stow') return { pickup: { ...next, times: { ...times, stow: Math.min(p.times.stow, p.t + HURRY) } }, events };
  return { pickup: { ...next, phase: 'stow', t: 0, times: { ...times, stow: HURRY } }, events };
}
