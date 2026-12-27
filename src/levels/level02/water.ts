/**
 * What the tide does to someone standing in the harbour. Pure functions of position, feet height and seconds played:
 * no React or three, tested in Node. Numbers are in harbour.config.ts (TIDE, WATER).
 */
import { groundAt, STEP } from '../../core/terrain';
import { waterLevel } from '../../core/tide';
import { route, wallBetween } from './current';
import { inPool, livePool } from './pool';
import { SHELTERS, SURFACES, TIDE, WATER } from './harbour.config';

/** The sea's height after `played` seconds. */
export const levelAt = (played: number) => waterLevel(TIDE, played);

/** The water's height at (x, z): the sea's, except in the cannery, which has its own (pool.ts). */
export const waterAt = (x: number, z: number, played: number) => (inPool(x, z) ? livePool.p.level : levelAt(played));

/**
 * What the feet stand on at (x, z): the highest surface within a step of the feet, or, in the water, within reach of
 * hauling yourself out. In water too deep to stand, the feet float `WATER.float` under the surface.
 */
export function supportAt(x: number, z: number, feet: number, played: number): number {
  const water = waterAt(x, z, played);
  const reach = Math.max(feet + STEP.up, water + WATER.climb);
  const ground = groundAt(SURFACES, x, z, reach) ?? -Infinity;
  return Math.max(ground, water - WATER.float);
}

/** How deep the water is over the ground under (x, z), for feet at `feet`. 0 on dry ground. */
export function depthAt(x: number, z: number, feet: number, played: number): number {
  const water = waterAt(x, z, played);
  const ground = groundAt(SURFACES, x, z, Math.max(feet + STEP.up, water + WATER.climb));
  return ground === null ? Infinity : Math.max(0, water - ground);
}

export type Wet = 'dry' | 'wading' | 'deep';

export const wetness = (depth: number): Wet => (depth > WATER.deep ? 'deep' : depth > WATER.wade ? 'wading' : 'dry');

/** A share of normal speed, whether running is possible, and a share of a dodge's distance. */
export function paceIn(wet: Wet) {
  if (wet === 'deep') return { speed: WATER.deepPace, run: false, dodge: WATER.deepPace };
  if (wet === 'wading') return { speed: WATER.wadePace, run: false, dodge: 1 };
  return { speed: 1, run: true, dodge: 1 };
}

/** Whether a swimmer could stand at (x, z) out of their depth: what they could haul themselves onto is still deep. */
const deepAt = (p: { x: number; z: number }, played: number) => wetness(depthAt(p.x, p.z, -Infinity, played)) === 'deep';

/**
 * Where the current takes a swimmer: the nearest shelter by the way round the walls (the foot of a refuge ramp, a shore;
 * each is a way up out of the water), or the last place they stood, if that is not under water now and nearer.
 */
export function shelterFor(at: { x: number; z: number }, lastSafe: { x: number; z: number }, played: number) {
  const way = route(at);
  const safe = !deepAt(lastSafe, played) && !wallBetween(at, lastSafe) ? lastSafe : null;
  if (safe && (!way || Math.hypot(safe.x - at.x, safe.z - at.z) <= way.length)) return safe;
  if (way) return way.shelter;
  let best = SHELTERS[0];
  for (const s of SHELTERS) if (Math.hypot(s.x - at.x, s.z - at.z) < Math.hypot(best.x - at.x, best.z - at.z)) best = s;
  return best;
}

export { wallBetween };

/** The point to steer at on the way to `to`: `to` itself when nothing is in the way, else a point along the way round. */
export function aimFor(at: { x: number; z: number }, to: { x: number; z: number }) {
  return wallBetween(at, to) ? (route(at)?.aim ?? to) : to;
}

/**
 * Where the current carries a swimmer this step: toward shelter (steering at `aim`, which is the way round a wall when
 * there is one), never past it, and not at all within `WATER.slack`
 * of it, so the last metres up out of the water are the player's own.
 */
export function drift(at: { x: number; z: number }, safe: { x: number; z: number }, dt: number, aim: { x: number; z: number } = safe) {
  const d = Math.hypot(safe.x - at.x, safe.z - at.z);
  if (d <= WATER.slack) return { x: 0, z: 0 };
  const step = Math.min(d - WATER.slack, WATER.current * dt);
  const ax = aim.x - at.x;
  const az = aim.z - at.z;
  const a = Math.hypot(ax, az);
  return a < 1e-9 ? { x: 0, z: 0 } : { x: (ax / a) * step, z: (az / a) * step };
}
