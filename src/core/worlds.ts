/**
 * The seven worlds and which of them can be entered. No React or three.
 *
 * `status` says how far a world is built: `playable` can be played, `building` is being made (its name shows once it is
 * unlocked, and choosing it says so instead of loading anything), `planned` does not exist yet. Locked worlds never show
 * their name, so Mehdi discovers each one when he gets there.
 */
export type WorldStatus = 'playable' | 'building' | 'planned';

export interface World {
  number: number;
  /** Null until the world has one. */
  name: string | null;
  status: WorldStatus;
}

export const WORLDS: World[] = [
  { number: 1, name: 'Forgotten Village', status: 'playable' },
  { number: 2, name: 'The Drowned Lighthouse', status: 'playable' },
  { number: 3, name: 'The Night Ward', status: 'playable' },
  ...Array.from({ length: 4 }, (_, i): World => ({ number: i + 4, name: null, status: 'planned' })),
];

export const worldOf = (number: number): World | undefined => WORLDS.find((w) => w.number === number);

const KEY = 'mehdi.worlds';

export function completedWorlds(): number[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

/** A world is unlocked once the one before it is complete; the first always is. */
export const isUnlocked = (number: number, done: readonly number[] = completedWorlds()) =>
  number === 1 || done.includes(number - 1);

/** What the World select shows for a world: its name only once it is unlocked. */
export function worldLabel(world: World, done: readonly number[]): { name: string; note: string | null; open: boolean } {
  const unlocked = isUnlocked(world.number, done);
  if (!unlocked) return { name: 'Locked', note: null, open: false };
  if (world.status === 'playable') return { name: world.name ?? `World ${world.number}`, note: null, open: true };
  if (world.status === 'building') return { name: world.name ?? 'Unlocked', note: 'Being built', open: true };
  return { name: 'Unlocked', note: 'Not built yet', open: false };
}

export function completeWorld(number: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...completedWorlds(), number])]));
  } catch {
    // Without storage the world simply is not remembered.
  }
}
