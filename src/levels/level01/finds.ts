/**
 * The guns and ammunition lying in the village: optional discoveries, scarce. Nothing in the story reads any of
 * this. Where each lies is level data; what taking one does is core/combat/arsenal.ts.
 */
import { segmentHitsBox } from '../../core/collision';
import type { Find } from '../../core/combat/arsenal';
import { FIREARMS } from '../../core/combat/config';
import { combatEvents } from './combatEvents';
import { useArsenal } from './arsenal';
import { AIM, REACH } from './interactables';
import { BUILDINGS } from './level01.config';
import { toWorld } from './structures';
import { create } from 'zustand';
import { useGame } from './story/store';
import { wallsFor } from './level01.colliders';

export interface FindSpot extends Find {
  /** The structure x and z are local to. */
  building: string;
  x: number;
  y: number;
  z: number;
  /** Radians, relative to the structure. */
  yaw: number;
}

const f = (id: string, gun: FindSpot['gun'], kind: FindSpot['kind'], building: string, x: number, y: number, z: number, yaw = 0): FindSpot => ({
  id, gun, kind, building, x, y, z, yaw,
});

/**
 * One gun and one magazine of ammunition for each, as the brief asks. The handgun is early and easy to miss
 * (on the stacked crates in the second house); the rifle is late and off the story's path (the church).
 * `y` is the height of what each lies on, found by looking.
 */
export const FINDS: readonly FindSpot[] = [
  f('handgun', 'handgun', 'gun', 'house-b', 2.95, 0.93, -2.4, 0.4),
  f('handgun-ammo', 'handgun', 'ammo', 'garage', -4.75, 0.93, -1.05, 0.3),
  f('rifle', 'rifle', 'gun', 'church', 1.45, 0.62, 1.5, 0),
  f('rifle-ammo', 'rifle', 'ammo', 'church', 1.45, 0.62, -1.6, 0.2),
];

export const spotOf = (s: FindSpot) => {
  const b = BUILDINGS.find((b) => b.id === s.building)!;
  return { ...toWorld(b, s.x, s.z), y: s.y, yaw: b.rotation + s.yaw };
};

export const labelOf = (s: Find) =>
  s.kind === 'gun' ? `Take the ${FIREARMS[s.gun].name.toLowerCase()}` : `Take ${FIREARMS[s.gun].name.toLowerCase()} ammunition`;

/** The find the player is pointing at and could take now: its id, or null. */
export const useFindOffer = create<{ offered: string | null }>(() => ({ offered: null }));

const near = (from: { x: number; z: number; yaw: number }, at: { x: number; z: number }) => {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const distance = Math.hypot(dx, dz);
  const facing = (-Math.sin(from.yaw) * dx - Math.cos(from.yaw) * dz) / (distance || 1);
  return distance <= REACH && Math.acos(Math.max(-1, Math.min(1, facing))) <= AIM;
};

/** What the player could take from where they stand, or null: reachable, in front, not through a wall, takeable. */
export function offerFor(player: { x: number; z: number; yaw: number }, a = useArsenal.getState().a, churchOpen = true) {
  const walls = wallsFor({ churchOpen });
  let best: { id: string; d: number } | null = null;
  for (const s of FINDS) {
    if (!canTake(s, a)) continue;
    const at = spotOf(s);
    if (!near(player, at) || walls.some((w) => segmentHitsBox(player, at, w))) continue;
    const d = Math.hypot(at.x - player.x, at.z - player.z);
    if (!best || d < best.d) best = { id: s.id, d };
  }
  return best?.id ?? null;
}

/** Whether a find is still there to be taken, and there is room for it. */
export function canTake(s: Find, a = useArsenal.getState().a) {
  if (a.taken.includes(s.id)) return false;
  return s.kind === 'gun' || (a[s.gun].owned && a[s.gun].mag + a[s.gun].reserve < FIREARMS[s.gun].carry);
}

/** Takes a find: the offered one, if none is named. Returns whether it did. */
export function takeFind(id = useFindOffer.getState().offered) {
  const s = FINDS.find((s) => s.id === id);
  if (!s) return false;
  const taking = useArsenal.getState().take(s);
  if (!taking.took) return false;
  useFindOffer.setState({ offered: null });
  const text =
    s.kind === 'gun'
      ? `Found a ${FIREARMS[s.gun].name.toLowerCase()} (${FIREARMS[s.gun].magazine} in the magazine, ${useArsenal.getState().a[s.gun].reserve} spare)`
      : `Found ${FIREARMS[s.gun].name.toLowerCase()} ammunition: +${FIREARMS[s.gun].ammoFind}`;
  useGame.setState({ notice: { text, left: 4 } });
  combatEvents.emit({ kind: 'found', what: s.kind });
  if (s.kind === 'gun') useGame.getState().armed();
  // The pickup is part of the run: a retry does not take it back.
  useGame.getState().checkpoint();
  return true;
}
