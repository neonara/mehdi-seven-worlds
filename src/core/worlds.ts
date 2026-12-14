/** The seven worlds. Only the first is built; the rest keep their places. */
export interface World {
  number: number;
  /** Null until the world exists. */
  name: string | null;
}

export const WORLDS: World[] = Array.from({ length: 7 }, (_, i) => ({
  number: i + 1,
  name: i === 0 ? 'Forgotten Village' : null,
}));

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

export function completeWorld(number: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...completedWorlds(), number])]));
  } catch {
    // Without storage the world simply is not remembered.
  }
}
