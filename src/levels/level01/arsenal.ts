/** What the player has found besides the pipe, as played. The rules are in core/combat/arsenal.ts. */
import { create } from 'zustand';
import { addAmmo, collect, newArsenal, take, withKit, type Find, type Taking, type Arsenal, type Firearm, type WeaponId } from '../../core/combat/arsenal';

interface Store {
  a: Arsenal;
  /** Finds a firearm (once: finding it again changes nothing). Returns whether it was new. */
  collect: (id: Firearm) => boolean;
  /** Picks a find up, if it can be. */
  take: (find: Find) => Taking;
  /** Ammunition found for a gun: returns how many rounds were taken (0 when full, or the gun is not found yet). */
  addAmmo: (id: Firearm, n: number) => number;
  /** The gun's magazine and reserve after shooting or reloading. */
  setKit: (id: Firearm, kit: Arsenal[Firearm]) => void;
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
  take(find) {
    const taking = take(get().a, find);
    if (taking.took) set({ a: taking.arsenal });
    return taking;
  },
  addAmmo(id, n) {
    const { arsenal, taken } = addAmmo(get().a, id, n);
    if (taken) set({ a: arsenal });
    return taken;
  },
  setKit(id, kit) {
    const a = withKit(get().a, id, kit);
    if (a !== get().a) set({ a });
  },
  setEquipped(id) {
    if (get().a.equipped !== id) set((s) => ({ a: { ...s.a, equipped: id } }));
  },
  load: (a) => set({ a: a ? { ...newArsenal(), ...a, taken: a.taken ?? [] } : newArsenal() }),
}));
