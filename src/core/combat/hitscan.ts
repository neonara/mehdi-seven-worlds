/**
 * Where a shot goes. A straight line from the eye: it stops at the first thing that is solid to it. Pure.
 * Walls stop bullets (they have no height here), and so does the ground. Targets have a height range.
 */
import type { Collider } from '../collision';

type Box = Extract<Collider, { kind: 'box' }>;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Something a bullet can hit: an upright cylinder or an upright box, between heights `y0` and `y1`. */
export type Target = { id: string; y0: number; y1: number } & (
  | { shape: 'cylinder'; x: number; z: number; radius: number }
  | { shape: 'box'; x: number; z: number; width: number; depth: number; rotation: number }
);

/** A target without its name. */
export type Shape = Target extends infer T ? (T extends unknown ? Omit<T, 'id'> : never) : never;

export type Shot =
  | { kind: 'target'; id: string; distance: number; point: Vec3 }
  | { kind: 'wall'; distance: number; point: Vec3 }
  | { kind: 'ground'; distance: number; point: Vec3 }
  | { kind: 'none'; distance: number; point: Vec3 };

const at = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });

/** Distance along the ray at which it enters a cylinder, or null. */
function intoCylinder(o: Vec3, d: Vec3, c: { x: number; z: number; radius: number; y0: number; y1: number }, max: number) {
  const fx = o.x - c.x;
  const fz = o.z - c.z;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-12) return null;
  const b = 2 * (fx * d.x + fz * d.z);
  const k = fx * fx + fz * fz - c.radius * c.radius;
  const disc = b * b - 4 * a * k;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  let t = (-b - root) / (2 * a);
  // Starting inside it (a bug at the muzzle): the shot is at once on it.
  if (t < 0) {
    if ((-b + root) / (2 * a) < 0) return null;
    t = 0;
  }
  if (t > max) return null;
  const y = o.y + d.y * t;
  // Passing over or under it.
  if (y < c.y0 || y > c.y1) return null;
  return t;
}

/** Distance along the ray (a unit direction) at which it enters a sphere, or null. */
export function intoSphere(o: Vec3, d: Vec3, c: Vec3 & { radius: number }, max: number) {
  if (c.radius <= 0) return null;
  const f = { x: o.x - c.x, y: o.y - c.y, z: o.z - c.z };
  const b = f.x * d.x + f.y * d.y + f.z * d.z;
  const k = f.x * f.x + f.y * f.y + f.z * f.z - c.radius * c.radius;
  if (k <= 0) return 0;
  const disc = b * b - k;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t < 0 || t > max ? null : t;
}

/** Into a box's own frame, the way `core/collision` does (rotation follows three.js rotation.y). */
const rotate = (x: number, z: number, rotation: number) => {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return { x: x * cos - z * sin, z: x * sin + z * cos };
};

/** Distance along the ray at which it enters a box (slabs, in the box's own frame), or null. */
function intoBox(o: Vec3, d: Vec3, c: { x: number; z: number; width: number; depth: number; rotation: number; y0: number; y1: number }, max: number) {
  const lo = rotate(o.x - c.x, o.z - c.z, c.rotation);
  const ld = rotate(d.x, d.z, c.rotation);
  let enter = 0;
  let exit = max;
  const slabs: [number, number, number][] = [
    [lo.x, ld.x, c.width / 2],
    [lo.z, ld.z, c.depth / 2],
  ];
  for (const [start, dir, half] of slabs) {
    if (Math.abs(dir) < 1e-12) {
      if (Math.abs(start) > half) return null;
      continue;
    }
    const near = (-half - start) / dir;
    const far = (half - start) / dir;
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
  }
  if (enter > exit) return null;
  // The height range as a third slab.
  if (Math.abs(d.y) < 1e-12) {
    if (o.y < c.y0 || o.y > c.y1) return null;
  } else {
    const near = (c.y0 - o.y) / d.y;
    const far = (c.y1 - o.y) / d.y;
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
    if (enter > exit) return null;
  }
  return enter;
}

/**
 * Fires. `direction` must be a unit vector. Returns the first thing met within `range`.
 * `walls` stop the bullet whatever the height.
 */
export function shoot(origin: Vec3, direction: Vec3, range: number, targets: readonly Target[], walls: readonly Box[]): Shot {
  let best: Shot = { kind: 'none', distance: range, point: at(origin, direction, range) };
  const consider = (kind: 'target' | 'wall' | 'ground', t: number | null, id?: string) => {
    if (t === null || t < 0 || t >= best.distance) return;
    const point = at(origin, direction, t);
    best = kind === 'target' ? { kind, id: id!, distance: t, point } : { kind, distance: t, point };
  };
  if (direction.y < 0 && origin.y > 0) consider('ground', -origin.y / direction.y);
  for (const wall of walls) consider('wall', intoBox(origin, direction, { ...wall, y0: -Infinity, y1: Infinity }, range));
  for (const t of targets) {
    consider('target', t.shape === 'cylinder' ? intoCylinder(origin, direction, t, range) : intoBox(origin, direction, t, range), t.id);
  }
  return best;
}

/** A unit direction from a yaw and pitch (three.js: yaw 0 looks down -Z; positive pitch looks up), strayed by `spread`. */
export function aim(yaw: number, pitch: number, strayYaw = 0, strayPitch = 0): Vec3 {
  const y = yaw + strayYaw;
  const p = pitch + strayPitch;
  return { x: -Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) };
}
