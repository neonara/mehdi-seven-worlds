/** Runs the crossing: where the boat is, and the player in it. The view stays the player's own to turn. */
import { input } from '../../../core/input';
import type { Banded } from '../../../core/terrain';
import { body } from '../../../player/body';
import { PLAYER } from '../../../player/player.config';
import { useQuest } from '../quest/store';
import { harbourClock } from '../store';
import { levelAt } from '../water';
import { BOAT, LANDING } from './boat.config';
import { liveBoat } from './state';
import { aboard, DISTANCE, poseAt, runAt, type Pose } from './voyage';

export const resetBoat = () => void (liveBoat.v = null);

/** Metres the boat has run: none until it sails, and all of it from then on. */
const runNow = () => {
  const v = liveBoat.v;
  if (v) return v.phase === 'board' ? 0 : v.phase === 'sail' ? runAt(v.t) : DISTANCE;
  return useQuest.getState().q.sailed ? DISTANCE : 0;
};
/** Where the boat is now, and the height of its keel. */
export function boatNow(): Pose & { y: number } {
  const t = harbourClock.played;
  return { ...poseAt(runNow()), y: levelAt(t) - BOAT.draught + Math.sin((t / BOAT.swell) * Math.PI * 2) * BOAT.heave };
}

/** Solid from the water. Moved, never replaced. */
export const BOAT_COLLIDER: Banded & { kind: 'box' } = { kind: 'box', x: 1e4, z: 1e4, width: BOAT.beam, depth: BOAT.length, rotation: 0, band: { min: -Infinity, max: 1.1 } };

const ease = (k: number) => k * k * (3 - 2 * k);
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** One frame. True while the player is in it, or stepping in or out. */
export function tickBoat(dt: number): boolean {
  const v = liveBoat.v;
  const before = boatNow().yaw;
  if (v) {
    v.t += dt;
    if (v.phase === 'board' && v.t >= BOAT.board) Object.assign(v, { phase: 'sail', t: 0 });
    else if (v.phase === 'sail' && v.t >= BOAT.cross) Object.assign(v, { phase: 'land', t: 0 });
  }
  const boat = boatNow();
  Object.assign(BOAT_COLLIDER, { x: boat.x, z: boat.z, rotation: boat.yaw });
  if (!v) return false;

  // The player looks where they like; as the boat swings, they swing with it.
  body.yaw += input.yawDelta + turned(boat.yaw - before);
  body.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, body.pitch + input.pitchDelta));
  const seat = { ...aboard(boat, 0, BOAT.seat.z), ground: boat.y + BOAT.seat.y - PLAYER.eyeHeight };
  let at = seat;
  if (v.phase !== 'sail') {
    const k = ease(Math.min(1, v.t / BOAT[v.phase]));
    const [a, b] = v.phase === 'board' ? [v.from, seat] : [seat, { x: LANDING.x, z: LANDING.z, ground: LANDING.level }];
    // Over the rope, or the jetty's wall.
    at = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, ground: a.ground + (b.ground - a.ground) * k + Math.sin(Math.PI * k) * 0.45 };
    // He sits down facing the bow.
    if (v.phase === 'board') body.yaw += turned(boat.yaw - body.yaw) * Math.min(1, dt * 3) * k;
    // And steps out facing the island.
    else body.yaw += turned(-body.yaw) * Math.min(1, dt * 3.5) * k;
  }
  Object.assign(body, { x: at.x, z: at.z, ground: at.ground, y: 0, vx: 0, vy: 0, vz: 0, crouch: 0 });
  body.dash.left = 0;
  if (v.phase === 'land' && v.t >= BOAT.land) liveBoat.v = null;
  return true;
}
