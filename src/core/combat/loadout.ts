/**
 * Weapon slots: what is in each, and the switch from one to another. Pure.
 *
 * Switching holsters what is in the hand, then draws the next: nothing can be swung in between.
 * A disabled slot cannot be chosen; the second weapon stays disabled until its model is approved.
 */
export interface Weapon {
  id: string;
  name: string;
  enabled: boolean;
}

/** Seconds to put the weapon away, and to bring the next one up. */
export const SWITCH = { holster: 0.25, draw: 0.45 } as const;

/** The slots, in key order (1, 2). Slot 2 is empty until a second weapon is approved. */
export const SLOTS: readonly Weapon[] = [
  { id: 'pipe', name: 'Steel pipe', enabled: true },
  { id: 'second', name: '', enabled: false },
];

export interface Loadout {
  /** The slot in hand (or being put away). */
  active: number;
  /** The slot being drawn, while the active one is put away. */
  to: number | null;
  /** Seconds left of the holstering, or after it of the drawing. */
  left: number;
}

export const newLoadout = (): Loadout => ({ active: 0, to: null, left: 0 });

/** In hand and ready: a swing may start. */
export const ready = (l: Loadout) => l.to === null && l.left <= 0;
/** Put away, or being put away: the hand is empty. */
export const holstered = (l: Loadout) => l.to !== null;

/** The next enabled slot after `from`, or null if there is none to change to. */
export function nextSlot(from: number, slots: readonly Weapon[] = SLOTS) {
  for (let step = 1; step < slots.length; step++) {
    const slot = (from + step) % slots.length;
    if (slots[slot].enabled) return slot;
  }
  return null;
}

/**
 * Asks for `slot`. Refused (null) when it is disabled, already in hand, or the player is
 * mid-swing, or already changing.
 */
export function choose(l: Loadout, slot: number, slots: readonly Weapon[], swinging: boolean): Loadout | null {
  if (!slots[slot]?.enabled || slot === l.active || swinging || !ready(l)) return null;
  return { active: l.active, to: slot, left: SWITCH.holster };
}

export interface LoadoutStep {
  loadout: Loadout;
  /** True on the frame the new weapon starts to come up. */
  drew: boolean;
}

export function stepLoadout(l: Loadout, dt: number): LoadoutStep {
  if (l.to === null) return { loadout: l.left > 0 ? { ...l, left: Math.max(0, l.left - dt) } : l, drew: false };
  const left = l.left - dt;
  if (left > 0) return { loadout: { ...l, left }, drew: false };
  return { loadout: { active: l.to, to: null, left: SWITCH.draw }, drew: true };
}
