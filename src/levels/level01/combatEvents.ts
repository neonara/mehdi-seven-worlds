/**
 * What happens in a fight, said once for whoever shows or sounds it: the sparks, the sounds.
 * Nothing here changes a rule; it only tells. Listeners must not throw.
 */
import type { Firearm } from '../../core/combat/arsenal';
import type { BlowRecord } from './watcher/brain';

export type CombatEvent =
  /** The pipe left the hand; `heavy` for a charged swing. */
  | { kind: 'swing'; heavy: boolean }
  /** A blow reached the Watcher. */
  | { kind: 'blow'; blow: BlowRecord }
  /** The Watcher began a strike. */
  | { kind: 'windup' }
  /** The Watcher has been driven off. */
  | { kind: 'driven' }
  /** Something broke: a crate, a barrel, glass, a barricade. */
  | { kind: 'broke'; what: 'crate' | 'barrel' | 'barricade' | 'glass'; x: number; y: number; z: number }
  /** Something a bug did or had done to it: for the sound. */
  | { kind: 'bug'; bug: 'crawler' | 'shellback'; what: 'noticed' | 'step' | 'windup' | 'strike' | 'hurt' | 'died'; x: number; z: number }
  /** World 3's staff: a blow that hurt, one that did nothing, a death. `y` is where to show it. */
  | { kind: 'staff'; who: 'orderly' | 'matron'; what: 'hurt' | 'glance' | 'died'; heavy: boolean; x: number; y: number; z: number }
  /** A gun or ammunition was picked up. */
  | { kind: 'found'; what: 'gun' | 'ammo' }
  /** A hand closed on something: how it sounds there. */
  | { kind: 'handled'; sound: 'soft' | 'metal' | 'heavy' | 'weapon'; x: number; y: number; z: number }
  /** A gun fired. */
  | { kind: 'shot'; gun: Firearm }
  /** The trigger was pulled on nothing: a click. */
  | { kind: 'dry'; gun: Firearm }
  /** A reload began, finished, or was dropped (the weapon was changed). */
  | { kind: 'reload'; gun: Firearm; phase: 'start' | 'end' | 'cancel' }
  /** A rocket went off. */
  | { kind: 'blast'; x: number; y: number; z: number }
  /** A bullet landed: on the Watcher, on a wall or the ground, on a bug, on something breakable. */
  | { kind: 'bullet'; gun: Firearm; on: 'watcher' | 'wall' | 'ground' | 'bug' | 'prop'; x: number; y: number; z: number };

type Listener = (event: CombatEvent) => void;

const listeners = new Set<Listener>();

export const combatEvents = {
  emit(event: CombatEvent) {
    for (const listener of listeners) listener(event);
  },
  /** Returns the function that stops listening. */
  on(listener: Listener) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
