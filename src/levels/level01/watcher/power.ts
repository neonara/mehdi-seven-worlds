/**
 * What killing every bug earns: a power that freezes the Watcher, and a Watcher that can now be killed.
 * Pure rules; the live state is in levels/level01/freeze.ts.
 */
import { BAZOOKA } from '../../../core/combat/config';
import { BUG_SPAWNS } from '../bugSpawns';
import { WATCHER } from './watcher.config';

/** Its name in the story's list of what has been killed (StoryState.foesDown). */
export const WATCHER_FOE = 'watcher';

/** Bugs killed and bugs there are, from what the score has given. The score is saved, so the power is too. */
export function bugsDown(given: readonly string[]) {
  const down = BUG_SPAWNS.filter((s) => given.includes(`${s.kind}:${s.id}`)).length;
  return { down, total: BUG_SPAWNS.length };
}

export const hasPower = (given: readonly string[]) => {
  const { down, total } = bugsDown(given);
  return down === total;
};

/** Clean pipe blows of each kind that would finish it from here. One that glances takes half, a counter double. */
export const hitsLeft = (resolve: number) => ({
  light: Math.ceil(resolve / WATCHER.blow.light - 1e-9),
  heavy: Math.ceil(resolve / WATCHER.blow.heavy - 1e-9),
  rockets: Math.ceil(resolve / BAZOOKA.blast.resolve - 1e-9),
});
