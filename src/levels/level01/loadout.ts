/** The player's three weapon slots in play. The rules are in core/combat/loadout.ts and core/combat/arsenal.ts. */
import { useMemo } from 'react';
import { create } from 'zustand';
import { slotsFor, WEAPON_ORDER, type WeaponId } from '../../core/combat/arsenal';
import { ask, newLoadout, nextSlot, stepLoadout, type Loadout, type Weapon } from '../../core/combat/loadout';
import { useArsenal } from './arsenal';
import { hands } from './hands';
import { pipe } from './melee';
import { useGame } from './story/store';
import { activeWorld, useWorld } from '../../core/activeWorld';

/** Whether the pipe is carried, in a world after the first. World 1's own story decides it there. */
export const useCarriedPipe = create<{ has: boolean }>(() => ({ has: false }));
const pipeOwned = () => (activeWorld() === 1 ? useGame.getState().story.weapon : useCarriedPipe.getState().has);

/** The slots as they stand: the pipe once it is taken, a firearm once it is found. */
export const currentSlots = (): Weapon[] => slotsFor(useArsenal.getState().a, pipeOwned());

export function useSlots(): Weapon[] {
  const a = useArsenal((s) => s.a);
  const first = useWorld((s) => s.number === 1);
  const found = useGame((s) => s.story.weapon);
  const carried = useCarriedPipe((s) => s.has);
  const hasPipe = first ? found : carried;
  return useMemo(() => slotsFor(a, hasPipe), [a, hasPipe]);
}

/** More than one weapon to change between. */
export const useCanSwitch = () => useSlots().filter((w) => w.enabled).length > 1;

/** What holds the hand: a swing, or taking something. */
const busy = () => !!pipe.melee.swing || hands.left;

interface Store {
  l: Loadout;
  /** Goes up when a new weapon starts to come up, so the arms play the draw. */
  drew: number;
  /** Goes up when a slot was asked for and could not be had. */
  refused: number;
  /** Which slot that was. */
  refusedSlot: number;
  choose: (slot: number) => void;
  /** To the next slot that has a weapon in it, if there is one. */
  cycle: () => void;
  /** Straight into the hand, which has just picked it up. */
  equip: (slot: number) => void;
  tick: (dt: number) => void;
  /** A new run, or a continued one: the weapon that was in hand, if it can still be. */
  reset: () => void;
}

const slotOf = (id: WeaponId) => WEAPON_ORDER.indexOf(id);

export const useLoadout = create<Store>((set, get) => ({
  l: newLoadout(),
  drew: 0,
  refused: 0,
  refusedSlot: -1,
  choose(slot) {
    const { loadout, refused } = ask(get().l, slot, currentSlots(), busy());
    set((s) => ({ l: loadout, ...(refused ? { refused: s.refused + 1, refusedSlot: slot } : {}) }));
  },
  cycle() {
    const { l } = get();
    const slot = nextSlot(l.to ?? l.active, currentSlots());
    if (slot !== null) get().choose(slot);
  },
  equip(slot) {
    if (!currentSlots()[slot]?.enabled) return;
    set({ l: newLoadout(slot) });
    useArsenal.getState().setEquipped(WEAPON_ORDER[slot]);
    if (activeWorld() === 1) useGame.getState().checkpoint();
  },
  tick(dt) {
    const { l } = get();
    if (l.to === null && l.left <= 0 && l.queued === null) return;
    const step = stepLoadout(l, dt, currentSlots(), busy());
    if (!step.drew) return set({ l: step.loadout });
    set({ l: step.loadout, drew: get().drew + 1 });
    useArsenal.getState().setEquipped(WEAPON_ORDER[step.loadout.active]);
    // World 1's save only: another world must never write over it.
    if (activeWorld() === 1) useGame.getState().checkpoint();
  },
  reset() {
    const slots = currentSlots();
    const wanted = slotOf(useArsenal.getState().a.equipped);
    set({ l: newLoadout(slots[wanted]?.enabled ? wanted : 0), drew: 0, refused: 0, refusedSlot: -1 });
  },
}));
