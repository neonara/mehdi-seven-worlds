/**
 * What passes between the pipe's rules, the arms that show it and the Watcher it
 * hits.
 */
import { create } from 'zustand';
import { newMelee, type SwingKind } from '../../core/combat/melee';
import { useGame } from './story/store';

/** `offered` while it is what the interact button would take. */
export const usePipeItem = create<{ offered: boolean }>(() => ({ offered: false }));

/** Takes it, if it is on offer, or already in the hand. */
export function takePipe(held = false) {
  if (!held && !usePipeItem.getState().offered) return false;
  usePipeItem.setState({ offered: false });
  useGame.getState().takeWeapon();
  return true;
}

/** Goes up with every swing that starts, so that the arms show it. */
export const useSwing = create<{ count: number; kind: SwingKind; cut: number }>(() => ({
  count: 0,
  kind: 'light',
  /** Goes up when a blow Mehdi takes knocks the swing away. */
  cut: 0,
}));

export const pipe = {
  melee: newMelee(),
  /** Swings that have just met the Watcher, waiting for it to feel them. */
  hits: [] as SwingKind[],
  /** Seconds left in which the arms stop on contact. */
  hitStop: 0,
};

export function resetPipe() {
  pipe.melee = newMelee();
  pipe.hits.length = 0;
  pipe.hitStop = 0;
}
