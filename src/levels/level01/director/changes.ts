/**
 * The quiet changes the director makes to a room: a chair drawn back from its
 * table, the radio turned. They are applied to where a prop is drawn, never to
 * where it collides, and they never move anything by more than a few
 * decimetres, so a doorway or a path cannot be blocked by one.
 */
import { BUILDINGS } from '../level01.config';
import type { Placed } from '../props';
import type { Change } from './types';

export const CHANGE = {
  /** Metres a chair is drawn back from its table, and the turn it is given. */
  chairBack: 0.35,
  chairTurn: 0.45,
  /** Radians the radio is turned. */
  radioTurn: 0.9,
};

/** Where a prop is drawn once the changes are made. */
export function changedProp(p: Placed, changes: readonly Change[]): Placed {
  const house = p.tag?.split('.')[0] as Change['house'] | undefined;
  if (!house || !changes.some((c) => c.house === house && c.kind === 'chair') || !p.tag?.endsWith('.chair')) return p;
  const b = BUILDINGS.find((x) => x.id === house)!;
  // Away from the table, which is towards the back wall: local -z.
  return {
    ...p,
    x: p.x - Math.sin(b.rotation) * CHANGE.chairBack,
    z: p.z - Math.cos(b.rotation) * CHANGE.chairBack,
    yaw: p.yaw + CHANGE.chairTurn,
  };
}

/** How far the radio on House A's table is turned. */
export const radioTurn = (changes: readonly Change[]) =>
  changes.some((c) => c.house === 'house-a' && c.kind === 'radio') ? CHANGE.radioTurn : 0;
