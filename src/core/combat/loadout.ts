/**
 * Weapon slots: what is in each, and the switch from one to another. Pure.
 *
 * Switching holsters what is in the hand, then draws the next: nothing can be swung or fired in between.
 * A slot whose weapon has not been collected cannot be chosen. A change asked for while the hand is busy
 * (a swing, a reload) is held for a moment and made when the hand is free, then dropped; one asked for during
 * another change waits for it.
 */
export interface Weapon {
  id: string;
  name: string;
  /** Collected, so it can be chosen. */
  enabled: boolean;
}

/** Seconds to put the weapon away, and to bring the next one up. */
export const SWITCH = { holster: 0.25, draw: 0.45 } as const;

/** How long a change asked for while the hand is busy is kept before it is dropped. */
export const QUEUE_SECONDS = 0.4;

export interface Loadout {
  /** The slot in hand (or being put away). */
  active: number;
  /** The slot being drawn, while the active one is put away. */
  to: number | null;
  /** Seconds left of the holstering, or after it of the drawing. */
  left: number;
  /** A change asked for while busy, and how long it is kept. */
  queued: { slot: number; left: number } | null;
}

export const newLoadout = (active = 0): Loadout => ({ active, to: null, left: 0, queued: null });

/** In hand and ready: a swing or a shot may start. */
export const ready = (l: Loadout) => l.to === null && l.left <= 0;
/** Put away, or being put away: the hand is empty. */
export const holstered = (l: Loadout) => l.to !== null;

/** The next enabled slot after `from`, or null if there is none to change to. */
export function nextSlot(from: number, slots: readonly Weapon[]) {
  for (let step = 1; step < slots.length; step++) {
    const slot = (from + step) % slots.length;
    if (slots[slot].enabled) return slot;
  }
  return null;
}

/** Starts a change if the hand is free, else null. */
function start(l: Loadout, slot: number, busy: boolean): Loadout | null {
  if (busy || !ready(l)) return null;
  return { active: l.active, to: slot, left: SWITCH.holster, queued: null };
}

/**
 * Asks for `slot`. Refused (`refused`) when it is not collected or already in hand. Asked during a swing, a reload
 * or a change, it is kept for `QUEUE_SECONDS` and made when the hand is free.
 */
export function ask(l: Loadout, slot: number, slots: readonly Weapon[], busy: boolean): { loadout: Loadout; refused: boolean } {
  if (!slots[slot]?.enabled) return { loadout: l, refused: true };
  // Already coming up: nothing to do. In hand: nothing to change to (and a held request is taken back).
  if (slot === l.to) return { loadout: l, refused: false };
  if (slot === l.active && l.to === null) return l.queued ? { loadout: { ...l, queued: null }, refused: false } : { loadout: l, refused: true };
  const started = start(l, slot, busy);
  if (started) return { loadout: started, refused: false };
  return { loadout: { ...l, queued: { slot, left: QUEUE_SECONDS } }, refused: false };
}

export interface LoadoutStep {
  loadout: Loadout;
  /** True on the frame the new weapon starts to come up. */
  drew: boolean;
}

/** One tick. `busy` is true while a swing, a reload or a shot holds the hand. */
export function stepLoadout(l: Loadout, dt: number, slots: readonly Weapon[], busy = false): LoadoutStep {
  let next = l;
  let drew = false;
  if (next.to !== null) {
    const left = next.left - dt;
    if (left > 0) next = { ...next, left };
    else {
      next = { ...next, active: next.to, to: null, left: SWITCH.draw };
      drew = true;
    }
  } else if (next.left > 0) {
    next = { ...next, left: Math.max(0, next.left - dt) };
  }
  if (next.queued) {
    // The time a request is kept runs only while the hand is held by a swing or a reload: a change in progress
    // is not a reason to forget it.
    const left = next.queued.left - (ready(next) ? dt : 0);
    if (left <= 0 || !slots[next.queued.slot]?.enabled || next.queued.slot === next.active) next = { ...next, queued: null };
    else {
      const started = start({ ...next, queued: { ...next.queued, left } }, next.queued.slot, busy);
      next = started ?? { ...next, queued: { ...next.queued, left } };
    }
  }
  return { loadout: next, drew };
}
