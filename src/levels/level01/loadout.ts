/** The player's weapon slots in play (behind `?slots`). The rules are in core/combat/loadout.ts. */
import { create } from 'zustand';
import { choose, newLoadout, nextSlot, SLOTS, stepLoadout, type Loadout, type Weapon } from '../../core/combat/loadout';
import { SLOTS_TEST } from '../../player/arms/preview';
import { pipe } from './melee';

/**
 * The slots as played. `?slots=test` (with `?debug`) fills slot 2 with a second copy of the pipe, only so
 * that the holster-and-draw can be felt before a second weapon model has been approved.
 */
export const weapons: readonly Weapon[] = SLOTS_TEST
  ? [SLOTS[0], { id: 'test-pipe', name: 'Test pipe', enabled: true }]
  : SLOTS;

interface Store {
  l: Loadout;
  /** Goes up when a new weapon starts to come up, so the arms play the draw. */
  drew: number;
  /** Goes up when a slot was asked for and could not be had. */
  refused: number;
  choose: (slot: number) => void;
  /** To the next slot that has a weapon in it, if there is one. */
  cycle: () => void;
  tick: (dt: number) => void;
  reset: () => void;
}

export const useLoadout = create<Store>((set, get) => ({
  l: newLoadout(),
  drew: 0,
  refused: 0,
  choose(slot) {
    const next = choose(get().l, slot, weapons, !!pipe.melee.swing);
    if (next) set({ l: next });
    else if (slot !== get().l.active) set((s) => ({ refused: s.refused + 1 }));
  },
  cycle() {
    const slot = nextSlot(get().l.active, weapons);
    if (slot !== null) get().choose(slot);
  },
  tick(dt) {
    const { l } = get();
    if (l.to === null && l.left <= 0) return;
    const step = stepLoadout(l, dt);
    set(step.drew ? { l: step.loadout, drew: get().drew + 1 } : { l: step.loadout });
  },
  reset: () => set({ l: newLoadout(), drew: 0, refused: 0 }),
}));

/** More than one weapon to change between. */
export const canSwitch = weapons.filter((w) => w.enabled).length > 1;
