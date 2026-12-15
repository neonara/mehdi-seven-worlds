/** The player's live health and stamina, for the controller and the HUD. */
import { create } from 'zustand';
import { COMBAT } from '../core/combat/config';
import { heal, lacksStamina, newVitals, spend, strike, tickVitals, tryDodge, type Blow, type Vitals } from '../core/combat/vitals';

interface Store {
  v: Vitals;
  /** Blows that landed, so the screen can flash for each one. */
  hits: number;
  /**
   * Swings and dodges refused for lack of stamina, and what the last one needed, so the bar can say why.
   * Only ever counts up (not reset), so a screen that mounts later does not replay an old refusal.
   */
  refused: number;
  refusedCost: number;
  reset: (health?: number) => void;
  tick: (dt: number, running: boolean) => void;
  dodge: () => boolean;
  spend: (cost: number) => boolean;
  strike: (damage: number) => Blow;
  heal: () => boolean;
}

export const useVitals = create<Store>((set, get) => ({
  v: newVitals(),
  hits: 0,
  refused: 0,
  refusedCost: 0,
  reset: (health) => set({ v: newVitals(health), hits: 0 }),
  tick: (dt, running) => {
    const v = tickVitals(get().v, dt, running);
    if (v !== get().v) set({ v });
  },
  dodge: () => {
    const v = tryDodge(get().v);
    if (v) set({ v });
    else if (lacksStamina(get().v, COMBAT.dodgeCost)) set({ refused: get().refused + 1, refusedCost: COMBAT.dodgeCost });
    return !!v;
  },
  spend: (cost) => {
    const v = spend(get().v, cost);
    if (v) set({ v });
    else if (lacksStamina(get().v, cost)) set({ refused: get().refused + 1, refusedCost: cost });
    return !!v;
  },
  strike: (damage) => {
    const { vitals, blow } = strike(get().v, damage);
    set({ v: vitals, hits: get().hits + (blow === 'hit' || blow === 'killed' ? 1 : 0) });
    return blow;
  },
  heal: () => {
    const v = heal(get().v);
    if (v) set({ v });
    return !!v;
  },
}));
