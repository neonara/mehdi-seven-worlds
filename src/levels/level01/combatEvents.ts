/**
 * What happens in a fight, said once for whoever shows or sounds it: the sparks, the sounds.
 * Nothing here changes a rule; it only tells. Listeners must not throw.
 */
import type { BlowRecord } from './watcher/brain';

export type CombatEvent =
  /** The pipe left the hand; `heavy` for a charged swing. */
  | { kind: 'swing'; heavy: boolean }
  /** A blow reached the Watcher. */
  | { kind: 'blow'; blow: BlowRecord }
  /** The Watcher began a strike. */
  | { kind: 'windup' }
  /** The Watcher has been driven off. */
  | { kind: 'driven' };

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
