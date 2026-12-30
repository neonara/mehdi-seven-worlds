/** What a line through the village meets, as it stands now: walls, cover, bugs, breakables, the Watcher and its head. */
import { BULLET } from '../../core/combat/config';
import { intoSphere, shoot, type Shot, type Target, type Vec3 } from '../../core/combat/hitscan';
import { coverNow } from './cover';
import { wallsFor } from './level01.colliders';
import { useGame } from './story/store';
import { hittables } from './targets';
import { watcherBody, watcherHead } from './watcher/encounter';

/** Its head is inside the cylinder its body stops shots with: this far past the edge of it still counts. */
const INSIDE = 1;

export type Traced = Shot & { head: boolean };

export function trace(origin: Vec3, direction: Vec3, range: number): Traced {
  const targets: Target[] = [...coverNow()];
  if (watcherBody.radius > 0) {
    targets.push({ id: 'watcher', shape: 'cylinder', x: watcherBody.x, z: watcherBody.z, radius: watcherBody.radius, y0: 0, y1: BULLET.watcherHeight });
  }
  for (const [key, h] of hittables) {
    const t = h.target();
    if (t) targets.push({ ...t, id: key });
  }
  const shot = shoot(origin, direction, range, targets, wallsFor({ churchOpen: useGame.getState().story.churchOpen }));
  if (watcherBody.radius <= 0) return { ...shot, head: false };
  // Its head leans out of the cylinder as it runs and strikes, so it is looked for on its own as well.
  const onBody = shot.kind === 'target' && shot.id === 'watcher';
  const t = intoSphere(origin, direction, watcherHead, onBody ? shot.distance + INSIDE : shot.distance);
  if (t === null) return { ...shot, head: false };
  return {
    kind: 'target',
    id: 'watcher',
    distance: t,
    point: { x: origin.x + direction.x * t, y: origin.y + direction.y * t, z: origin.z + direction.z * t },
    head: true,
  };
}
