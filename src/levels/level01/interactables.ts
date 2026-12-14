/** Where each story object stands, and which one the player is pointing at. */
import { inBox, segmentHitsBox, type Vec2 } from '../../core/collision';
import { BUILDINGS, CAR } from './level01.config';
import { prompt, type StoryState, type Target } from './story/story';
import { CHURCH_DOOR, toWorld } from './structures';

export interface Spot {
  id: Target;
  x: number;
  y: number;
  z: number;
  /** Rotation of the object drawn there. */
  yaw: number;
}

const on = (id: Target, building: string, x: number, y: number, z: number, yaw = 0): Spot => {
  const b = BUILDINGS.find((b) => b.id === building)!;
  return { id, ...toWorld(b, x, z), y, yaw: b.rotation + yaw };
};
const church = BUILDINGS.find((b) => b.id === 'church')!;

export const SPOTS: Spot[] = [
  { id: 'flashlight', ...toWorld(CAR, 0, -0.3), y: 1.12, yaw: CAR.rotation },
  on('radio', 'house-a', -2.05, 0.8, -1.2),
  on('fuse', 'house-a', -0.05, 1.19, -3.2),
  // Where the props were shown for review: on the workbench, and on the wall clear of the window.
  on('canister', 'garage', -1.3, 0.92, -3.55),
  on('gear', 'house-b', 3.52, 1.16, 1.6, -Math.PI / 2),
  // In front of the three bookshelves in the houses and the garage.
  on('supplies-house-a', 'house-a', 2.3, 1, -3),
  on('supplies-house-b', 'house-b', -3, 1, -0.6, Math.PI / 2),
  on('supplies-garage', 'garage', 4.4, 1, 0.6, -Math.PI / 2),
  on('generator', 'church', 6, 0, 4.2),
  on('key', 'church', 5.07, 1.35, 5.6, Math.PI / 2),
  on('church-door', 'church', CHURCH_DOOR.x, 1.3, church.depth / 2 - 0.1),
  on('note', 'church', -3.55, 0.57, -5.4, Math.PI / 2),
  // The rope hangs down the inner face of the tower; `y` is the height it is pulled at.
  on('bell', 'church', -3.1, 1.2, 3.72, Math.PI / 2),
  // On the altar.
  on('fragment', 'church', 0, 1.23, -6.05),
];

export const spot = (id: Target) => SPOTS.find((s) => s.id === id)!;

/** Footprint of the generator, which is solid. */
export const GENERATOR_COLLIDER = (() => {
  const s = spot('generator');
  return { kind: 'box' as const, x: s.x, z: s.z, width: 1, depth: 1.8, rotation: s.yaw };
})();

export const REACH = 2.2;
/** How far off-centre an object can be and still be picked, in radians. */
export const AIM = 0.85;

type Wall = Parameters<typeof segmentHitsBox>[2];

/**
 * The object within reach that the player is facing, if it has something to do.
 * `walls` stop reaching through a building; a wall the object is mounted in does not.
 */
export function findTarget(from: Vec2, yaw: number, story: StoryState, walls: readonly Wall[]): Target | null {
  let best: Target | null = null;
  let score = Infinity;
  for (const s of SPOTS) {
    const dx = s.x - from.x;
    const dz = s.z - from.z;
    const distance = Math.hypot(dx, dz);
    if (distance > REACH || prompt(story, s.id) === null) continue;
    const facing = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / (distance || 1);
    const angle = Math.acos(Math.max(-1, Math.min(1, facing)));
    if (angle > AIM || distance + angle >= score) continue;
    if (walls.some((w) => !inBox(s, w) && segmentHitsBox(from, s, w))) continue;
    [best, score] = [s.id, distance + angle];
  }
  return best;
}
