/**
 * What the tide does to someone standing in the harbour. Pure functions of position, feet height and seconds played:
 * no React or three, tested in Node. Numbers are in harbour.config.ts (TIDE, WATER).
 */
import { groundAt, STEP } from '../../core/terrain';
import { waterLevel } from '../../core/tide';
import { SHELTERS, SURFACES, TIDE, WATER } from './harbour.config';

/** The water's height after `played` seconds. */
export const levelAt = (played: number) => waterLevel(TIDE, played);

/**
 * What the feet stand on at (x, z): the highest surface within a step of the feet, or, in the water, within reach of
 * hauling yourself out. In water too deep to stand, the feet float `WATER.float` under the surface.
 */
export function supportAt(x: number, z: number, feet: number, played: number): number {
  const water = levelAt(played);
  const reach = Math.max(feet + STEP.up, water + WATER.climb);
  const ground = groundAt(SURFACES, x, z, reach) ?? -Infinity;
  return Math.max(ground, water - WATER.float);
}

/** How deep the water is over the ground under (x, z), for feet at `feet`. 0 on dry ground. */
export function depthAt(x: number, z: number, feet: number, played: number): number {
  const water = levelAt(played);
  const ground = groundAt(SURFACES, x, z, Math.max(feet + STEP.up, water + WATER.climb));
  return ground === null ? Infinity : Math.max(0, water - ground);
}

export type Wet = 'dry' | 'wading' | 'deep';

export const wetness = (depth: number): Wet => (depth > WATER.deep ? 'deep' : depth > WATER.wade ? 'wading' : 'dry');

/** A share of normal speed, and whether running is possible. */
export function paceIn(wet: Wet) {
  if (wet === 'deep') return { speed: WATER.deepPace, run: false };
  if (wet === 'wading') return { speed: WATER.wadePace, run: false };
  return { speed: 1, run: true };
}

/** Whether a swimmer could stand at (x, z) out of their depth: what they could haul themselves onto is still deep. */
const deepAt = (p: { x: number; z: number }, played: number) => wetness(depthAt(p.x, p.z, -Infinity, played)) === 'deep';

/**
 * Where the current takes a swimmer: the nearest of the shelters (the foot of a refuge ramp, a shore; each is a way up
 * out of the water) and the last place they stood, if that is not under water now.
 */
export function shelterFor(at: { x: number; z: number }, lastSafe: { x: number; z: number }, played: number) {
  const options = deepAt(lastSafe, played) ? SHELTERS : [lastSafe, ...SHELTERS];
  let best = options[0];
  for (const s of options) if (Math.hypot(s.x - at.x, s.z - at.z) < Math.hypot(best.x - at.x, best.z - at.z)) best = s;
  return best;
}

/**
 * Where the current carries a swimmer this step: toward shelter, never past it, and not at all within `WATER.slack`
 * of it, so the last metres up out of the water are the player's own.
 */
export function drift(at: { x: number; z: number }, safe: { x: number; z: number }, dt: number) {
  const dx = safe.x - at.x;
  const dz = safe.z - at.z;
  const d = Math.hypot(dx, dz);
  if (d <= WATER.slack) return { x: 0, z: 0 };
  const step = Math.min(d - WATER.slack, WATER.current * dt);
  return { x: (dx / d) * step, z: (dz / d) * step };
}
