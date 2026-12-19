/** A gun in the hand, as played: what the arms and the HUD read. The rules are in core/combat/firearm.ts. */
import { create } from 'zustand';
import type { Firearm } from '../../core/combat/arsenal';
import { newGun, type Gun } from '../../core/combat/firearm';

export const gunLive = { gun: newGun() as Gun, id: null as Firearm | null };

export function resetGun() {
  gunLive.gun = newGun();
  gunLive.id = null;
  useGunHud.setState({ reload: 0, empty: 0 });
}

/**
 * For the HUD: how far a reload has got (0 when not reloading), and a count that rises each time the trigger is
 * pulled on an empty gun, so the HUD can flash.
 */
export const useGunHud = create<{ reload: number; empty: number }>(() => ({ reload: 0, empty: 0 }));
