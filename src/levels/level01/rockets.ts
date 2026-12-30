/** Rockets in the air, and what they do where they land. RocketsView draws them. */
import { segmentHitsBox } from '../../core/collision';
import { blastShare } from '../../core/combat/blast';
import { BAZOOKA } from '../../core/combat/config';
import type { Vec3 } from '../../core/combat/hitscan';
import { trace } from './aiming';
import { combatEvents } from './combatEvents';
import { wallsFor } from './level01.colliders';
import { useGame } from './story/store';
import { bullets, hittables } from './targets';
import { watcherBody } from './watcher/encounter';

export interface Rocket {
  at: Vec3;
  direction: Vec3;
  /** Metres still to fly. */
  left: number;
  speed: number;
  /** Metres flown since its last puff of smoke. */
  trail: number;
}

export const rockets: Rocket[] = [];

export const launch = (from: Vec3, direction: Vec3, distance: number, speed: number = BAZOOKA.speed) =>
  void rockets.push({ at: { ...from }, direction, left: distance, speed, trail: 0 });

export function stepRockets(dt: number) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    const step = Math.min(r.left, r.speed * dt);
    // What is in its way now, not when it was fired: the Watcher walks into a rocket, or out from under one.
    const met = trace(r.at, r.direction, step);
    r.at = met.point;
    r.trail += met.distance;
    r.left -= step;
    if (met.kind === 'none' && r.left > 0) continue;
    rockets.splice(i, 1);
    explode(r.at, r.direction, met.head);
  }
}

function explode(at: Vec3, direction: Vec3, head: boolean) {
  combatEvents.emit({ kind: 'blast', ...at });
  // Measured from just short of what it hit, so the wall it landed on shields only what is behind it.
  const from = { x: at.x - direction.x * 0.25, y: at.y, z: at.z - direction.z * 0.25 };
  const walls = wallsFor({ churchOpen: useGame.getState().story.churchOpen });
  const share = (x: number, z: number, radius: number) =>
    walls.some((w) => segmentHitsBox(from, { x, z }, w)) ? 0 : blastShare(Math.max(0, Math.hypot(x - from.x, z - from.z) - radius));
  if (head) bullets.headshots += 1;
  else if (watcherBody.radius > 0 && share(watcherBody.x, watcherBody.z, watcherBody.radius) > 0) bullets.blasts += 1;
  for (const h of [...hittables.values()]) {
    const t = h.target();
    if (!t) continue;
    const s = share(t.x, t.z, t.shape === 'cylinder' ? t.radius : Math.min(t.width, t.depth) / 2);
    if (s > 0) h.hit({ damage: Math.round(BAZOOKA.blast.damage * s), gun: 'bazooka', point: { x: t.x, y: (t.y0 + t.y1) / 2, z: t.z }, direction });
  }
}
