/** Flat-world collision on the XZ plane. No three.js or React: unit tested in Node. */

export interface Vec2 {
  x: number;
  z: number;
}

export type Collider =
  | { kind: 'box'; x: number; z: number; width: number; depth: number; rotation: number }
  | { kind: 'circle'; x: number; z: number; radius: number };

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Pushes a circle out of one collider. `rotation` follows three.js rotation.y. */
function pushOut(p: Vec2, radius: number, c: Collider): Vec2 {
  if (c.kind === 'circle') {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const min = radius + c.radius;
    const dist = Math.hypot(dx, dz);
    if (dist >= min) return p;
    if (dist === 0) return { x: c.x + min, z: c.z };
    return { x: c.x + (dx / dist) * min, z: c.z + (dz / dist) * min };
  }

  const cos = Math.cos(c.rotation);
  const sin = Math.sin(c.rotation);
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  let lx = dx * cos - dz * sin;
  let lz = dx * sin + dz * cos;
  const hw = c.width / 2;
  const hd = c.depth / 2;
  const nx = clamp(lx, -hw, hw);
  const nz = clamp(lz, -hd, hd);
  const dist = Math.hypot(lx - nx, lz - nz);

  if (dist >= radius) return p;
  if (dist > 0) {
    lx = nx + ((lx - nx) / dist) * radius;
    lz = nz + ((lz - nz) / dist) * radius;
  } else if (hw - Math.abs(lx) < hd - Math.abs(lz)) {
    // Centre is inside the box: leave through the nearest face.
    lx = (lx < 0 ? -1 : 1) * (hw + radius);
  } else {
    lz = (lz < 0 ? -1 : 1) * (hd + radius);
  }

  return { x: c.x + lx * cos + lz * sin, z: c.z - lx * sin + lz * cos };
}

/** Moves in sub-steps so fast movement cannot tunnel, sliding along whatever it touches. */
export function moveWithCollision(
  from: Vec2,
  delta: Vec2,
  radius: number,
  colliders: readonly Collider[],
  bounds: Bounds,
): Vec2 {
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.z) / (radius * 0.5)));
  let p = from;
  for (let i = 0; i < steps; i++) {
    p = { x: p.x + delta.x / steps, z: p.z + delta.z / steps };
    // Two passes settle corners where two colliders meet.
    for (let pass = 0; pass < 2; pass++) {
      for (const c of colliders) p = pushOut(p, radius, c);
    }
    p = {
      x: clamp(p.x, bounds.minX, bounds.maxX),
      z: clamp(p.z, bounds.minZ, bounds.maxZ),
    };
  }
  return p;
}

type Box = Extract<Collider, { kind: 'box' }>;

const toBox = (p: Vec2, c: Box): Vec2 => {
  const cos = Math.cos(c.rotation);
  const sin = Math.sin(c.rotation);
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
};

export function inBox(p: Vec2, c: Box) {
  const l = toBox(p, c);
  return Math.abs(l.x) <= c.width / 2 && Math.abs(l.z) <= c.depth / 2;
}

/** Whether the straight line from `a` to `b` crosses the box: walls block reach and sight. */
export function segmentHitsBox(a: Vec2, b: Vec2, c: Box) {
  const from = toBox(a, c);
  const to = toBox(b, c);
  let enter = 0;
  let exit = 1;
  for (const [start, end, half] of [[from.x, to.x, c.width / 2], [from.z, to.z, c.depth / 2]]) {
    const delta = end - start;
    if (delta === 0) {
      if (Math.abs(start) > half) return false;
      continue;
    }
    const near = (-half - start) / delta;
    const far = (half - start) / delta;
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
  }
  return enter <= exit;
}
