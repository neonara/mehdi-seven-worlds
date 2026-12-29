/** The Undertow as it is now. Kept apart from live.ts so that the quest can read it without the two importing each other. */
import { create } from 'zustand';
import type { Plan } from './closing';
import { newFight, type Hint, type Marks } from './brain';

export const liveUndertow = { f: newFight(), /** The closing scene, while it plays. */ plan: null as Plan | null };

interface View extends Marks {
  /** The fight is on, and the doors are shut. */
  on: boolean;
  hint: Hint | null;
  /** The closing scene plays, and until its lamp lights itself again it is dark. It can be skipped once it has been seen. */
  scene: boolean;
  dark: boolean;
  skips: boolean;
}
export const CALM: View = { on: false, hint: null, scene: false, dark: false, skips: false, left: false, right: false, behind: false };
export const useUndertow = create<View>(() => CALM);
