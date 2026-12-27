/**
 * Walkable surfaces at different heights: flat floors, ramps and spiral stairs. Pure, no React or three.
 *
 * The player stands on the highest surface under them that is no higher than they can step up to. That one rule gives
 * stairs (each step is within reach), floors above floors (out of reach until the stairs bring you near) and falls
 * (nothing in reach under you but something far below). World 1 has no surfaces: its ground is y = 0 everywhere.
 */
import type { Collider } from './collision';

/**
 * A rotated rectangle whose top runs in a straight slope from `from` (at local -depth/2) to `to` (at +depth/2). Flat
 * when they are equal. `rotation` follows three.js rotation.y, as colliders do.
 */
export interface RampSurface {
  kind: 'ramp';
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  from: number;
  to: number;
}

export interface DiscSurface {
  kind: 'disc';
  x: number;
  z: number;
  radius: number;
  height: number;
  /** A wedge with no floor: from this angle (atan2(dx, dz), 0 = +Z) round to this width in radians. */
  open?: { from: number; width: number };
}

/**
 * A spiral stair around (x, z) between two radii. Angles are measured as atan2(dx, dz): 0 points to +Z. It starts at
 * `bottom` at angle `start`, climbs `rise` metres per turn as the angle grows, and stops after `turns` turns.
 */
export interface HelixSurface {
  kind: 'helix';
  x: number;
  z: number;
  inner: number;
  outer: number;
  start: number;
  bottom: number;
  rise: number;
  turns: number;
}

export type Surface = RampSurface | DiscSurface | HelixSurface;

/** How high a foot can step without jumping, and how far down it follows the ground instead of falling. */
export const STEP = { up: 0.4, down: 0.45 } as const;

const TAU = Math.PI * 2;

/** Every height this surface has at (x, z); empty where it does not reach. */
export function heightsAt(s: Surface, x: number, z: number): number[] {
  const dx = x - s.x;
  const dz = z - s.z;
  if (s.kind === 'disc') {
    if (Math.hypot(dx, dz) > s.radius) return [];
    if (s.open && ((((Math.atan2(dx, dz) - s.open.from) % TAU) + TAU) % TAU) < s.open.width) return [];
    return [s.height];
  }
  if (s.kind === 'ramp') {
    const cos = Math.cos(s.rotation);
    const sin = Math.sin(s.rotation);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) > s.width / 2 || Math.abs(lz) > s.depth / 2) return [];
    const t = s.depth > 0 ? lz / s.depth + 0.5 : 0;
    return [s.from + (s.to - s.from) * t];
  }
  const r = Math.hypot(dx, dz);
  if (r < s.inner || r > s.outer) return [];
  const frac = ((((Math.atan2(dx, dz) - s.start) % TAU) + TAU) % TAU) / TAU;
  const top = s.bottom + s.rise * s.turns;
  const out: number[] = [];
  for (let k = 0; k <= Math.ceil(s.turns); k++) {
    const h = s.bottom + s.rise * (k + frac);
    if (h <= top + 1e-9) out.push(h);
  }
  return out;
}

/** The highest surface height at (x, z) no higher than `reach`, or null when there is none. */
export function groundAt(surfaces: readonly Surface[], x: number, z: number, reach: number): number | null {
  let best: number | null = null;
  for (const s of surfaces) {
    for (const h of heightsAt(s, x, z)) if (h <= reach + 1e-9 && (best === null || h > best)) best = h;
  }
  return best;
}

/**
 * What a body standing on `ground`, `y` above it, ends up on once the ground under it is `support`. Rising ground lifts
 * it; ground a little lower is followed (down stairs); ground much lower, or any drop in mid-jump, becomes a fall.
 */
export function settle(ground: number, y: number, vy: number, support: number) {
  if (support >= ground) return { ground: support, y: Math.max(0, y - (support - ground)) };
  const drop = ground - support;
  if (y === 0 && vy <= 0 && drop <= STEP.down) return { ground: support, y: 0 };
  return { ground: support, y: y + drop };
}

/** A collider that blocks only feet within [min, max): a wall around an upper floor, a gap that is a door below. */
export type Banded = Collider & { band?: { min: number; max: number } };

export const blocksAt = (c: Banded, feet: number) => !c.band || (feet >= c.band.min && feet < c.band.max);

/**
 * A round wall as a ring of boxes, with gaps. `gaps` are centred on angles (atan2(dx, dz), 0 = +Z) and are `width`
 * radians wide; a gap with a `band` is a doorway below and solid wall within the band.
 */
export function ringWall(
  x: number,
  z: number,
  radius: number,
  thickness: number,
  segments: number,
  gaps: readonly { angle: number; width: number; band?: { min: number; max: number } }[] = [],
): Banded[] {
  const out: Banded[] = [];
  const mid = radius - thickness / 2;
  const chord = 2 * mid * Math.sin(Math.PI / segments) * 1.08;
  for (let i = 0; i < segments; i++) {
    const angle = (i + 0.5) * (TAU / segments);
    const gap = gaps.find((g) => Math.abs((((angle - g.angle + Math.PI) % TAU) + TAU) % TAU - Math.PI) < g.width / 2);
    if (gap && !gap.band) continue;
    out.push({
      kind: 'box',
      x: x + mid * Math.sin(angle),
      z: z + mid * Math.cos(angle),
      width: chord,
      depth: thickness,
      rotation: angle,
      ...(gap?.band && { band: gap.band }),
    });
  }
  return out;
}
