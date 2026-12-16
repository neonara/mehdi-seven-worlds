/** What the player has found besides the pipe, as played. The rules are in core/combat/arsenal.ts. */
import { create } from 'zustand';
import { collect, newArsenal, type Arsenal, type Firearm, type WeaponId } from '../../core/combat/arsenal';

interface Store {
  a: Arsenal;
  /** Finds a firearm (once: finding it again changes nothing). Returns whether it was new. */
  collect: (id: Firearm) => boolean;
  /** The weapon now in hand, to be saved. */
  setEquipped: (id: WeaponId) => void;
  /** A saved arsenal, or an empty one for a new run. */
  load: (a?: Arsenal) => void;
}

export const useArsenal = create<Store>((set, get) => ({
  a: newArsenal(),
  collect(id) {
    const next = collect(get().a, id);
    if (next === get().a) return false;
    set({ a: next });
    return true;
  },
  setEquipped(id) {
    if (get().a.equipped !== id) set((s) => ({ a: { ...s.a, equipped: id } }));
  },
  load: (a) => set({ a: a ?? newArsenal() }),
}));
