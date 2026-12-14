/**
 * The modular village kit, as data. Rendering (villageGeometry.ts) and collision
 * (level01.colliders.ts) are both derived from these lists. No three.js here.
 *
 * Coordinates are local to a structure; front is +Z. `y` of a box is its bottom.
 */
import { BOUNDS, BUILDINGS, CHURCH_TOWER, GATE, type Building } from './level01.config';

export type Surface =
  | 'Cobble'
  | 'StoneWall'
  | 'StoneBlock'
  | 'Plaster'
  | 'Slate'
  | 'Planks'
  | 'Mud'
  | 'Flagstone'
  | 'WindowLit'
  | 'WindowDark'
  | 'WindowChurch';

export type Point = [number, number, number];

export interface Box {
  surface: Surface;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** Blocks movement. Leave false for anything overhead or flush with a wall. */
  solid: boolean;
}

/** Flat convex polygon, counter-clockwise seen from the visible side. */
export interface Face {
  surface: Surface;
  points: Point[];
}

export interface Structure {
  id: string;
  x: number;
  z: number;
  rotation: number;
  boxes: Box[];
  faces: Face[];
}

export const DOOR_HEIGHT = 2.4;
export const HOUSE_DOOR_WIDTH = 1.6;
export const GARAGE_DOOR_WIDTH = 3.4;
export const CHURCH_DOOR = { x: 2, width: 2.2, height: 3.2 };

class Kit {
  readonly boxes: Box[] = [];
  readonly faces: Face[] = [];

  box(surface: Surface, x: number, y: number, z: number, w: number, h: number, d: number, solid = false) {
    this.boxes.push({ surface, x, y, z, w, h, d, solid });
  }

  face(surface: Surface, ...points: Point[]) {
    this.faces.push({ surface, points });
  }

  /** Horizontal polygon facing up. */
  floor(surface: Surface, x: number, z: number, w: number, d: number, y: number) {
    const [a, b] = [w / 2, d / 2];
    this.face(surface, [x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]);
  }

  /**
   * A wall along X (side 'front' | 'back') or along Z ('left' | 'right'), split
   * around an optional doorway. `at` is the wall's centre line on the other axis.
   */
  wall(
    surface: Surface,
    side: Side,
    at: number,
    from: number,
    to: number,
    y0: number,
    y1: number,
    thickness: number,
    opening?: { centre: number; width: number; height: number },
  ) {
    const alongX = side === 'front' || side === 'back';
    const solid = y0 < DOOR_HEIGHT;
    const run = (a: number, b: number, bottom: number, blocks: boolean) => {
      if (b - a <= 0 || y1 - bottom <= 0) return;
      const mid = (a + b) / 2;
      if (alongX) this.box(surface, mid, bottom, at, b - a, y1 - bottom, thickness, blocks);
      else this.box(surface, at, bottom, mid, thickness, y1 - bottom, b - a, blocks);
    };
    if (!opening) return run(from, to, y0, solid);
    const left = opening.centre - opening.width / 2;
    const right = opening.centre + opening.width / 2;
    run(from, left, y0, solid);
    run(right, to, y0, solid);
    run(left, right, Math.max(y0, opening.height), false); // lintel
  }
}

type Side = 'front' | 'back' | 'left' | 'right';

/**
 * Maps a 2D shape drawn on a wall (u to the viewer's right, y up) into local space.
 * `plane` is the z (front, back) or x (left, right) coordinate of the wall surface,
 * so it is negative for back and left exteriors. `lift` moves off it, towards the viewer.
 */
function onWall(side: Side, plane: number, lift: number) {
  return (u: number, y: number): Point => {
    switch (side) {
      case 'front':
        return [u, y, plane + lift];
      case 'back':
        return [-u, y, plane - lift];
      case 'right':
        return [plane + lift, y, -u];
      case 'left':
        return [plane - lift, y, u];
    }
  };
}

/** Pane plus timber surround, applied to a wall surface. */
function addWindow(k: Kit, side: Side, plane: number, u: number, y: number, pane: Surface) {
  const at = onWall(side, plane, 0.02);
  const [hw, hh] = [0.4, 0.55];
  k.face(pane, at(u - hw, y - hh), at(u + hw, y - hh), at(u + hw, y + hh), at(u - hw, y + hh));
  const frame = onWall(side, plane, 0.04);
  const bar = (du: number, dy: number, width: number, height: number) => {
    const [x, , z] = frame(u + du, 0);
    const alongX = side === 'front' || side === 'back';
    k.box('Planks', x, y + dy - height / 2, z, alongX ? width : 0.08, height, alongX ? 0.08 : width);
  };
  bar(0, hh + 0.05, hw * 2 + 0.2, 0.1);
  bar(0, -hh - 0.05, hw * 2 + 0.3, 0.1);
  bar(-hw - 0.05, 0, 0.1, hh * 2);
  bar(hw + 0.05, 0, 0.1, hh * 2);
  bar(0, 0, 0.05, hh * 2);
}

/** Gable roof with the ridge along Z, plus the triangular end walls. */
function addRoof(
  k: Kit,
  width: number,
  depth: number,
  eave: number,
  rise: number,
  gable: Surface,
  openInside: boolean,
) {
  const [ox, oz] = [0.45, 0.35];
  const x = width / 2 + ox;
  const z = depth / 2 + oz;
  const low = eave - (ox * rise) / (width / 2);
  const top = eave + rise;
  const slopes: Point[][] = [
    [[-x, low, z], [0, top, z], [0, top, -z], [-x, low, -z]],
    [[x, low, -z], [0, top, -z], [0, top, z], [x, low, z]],
  ];
  for (const points of slopes) {
    // Listed counter-clockwise from above; the reverse order makes the underside.
    k.face('Slate', ...points);
    k.face('Planks', ...[...points].reverse().map(([px, py, pz]): Point => [px, py - 0.08, pz]));
  }
  for (const sign of [1, -1]) {
    const gz = sign * (depth / 2);
    const outer: Point[] = [[-sign * (width / 2), eave, gz], [sign * (width / 2), eave, gz], [0, top, gz]];
    k.face(gable, ...outer);
    if (openInside) k.face(gable, outer[1], outer[0], outer[2]);
  }
}

function house(b: Building): Kit {
  const k = new Kit();
  const t = 0.35;
  const storey = Math.min(3, b.height * 0.56);
  const [w, d, h] = [b.width, b.depth, b.height];
  const jetty = 0.12; // upper floor oversails the stone base
  const front = d / 2;

  if (b.enterable) {
    const door = { centre: 0, width: HOUSE_DOOR_WIDTH, height: DOOR_HEIGHT };
    k.wall('StoneWall', 'front', d / 2 - t / 2, -w / 2, w / 2, 0, storey, t, door);
    k.wall('StoneWall', 'back', -d / 2 + t / 2, -w / 2, w / 2, 0, storey, t);
    k.wall('StoneWall', 'left', -w / 2 + t / 2, -d / 2 + t, d / 2 - t, 0, storey, t);
    k.wall('StoneWall', 'right', w / 2 - t / 2, -d / 2 + t, d / 2 - t, 0, storey, t);
    k.floor('Planks', 0, 0, w, d, 0.012);
    // Ceiling, facing down, and the joists under it.
    const [a, c] = [w / 2 - t, d / 2 - t];
    k.face('Planks', [-a, storey, -c], [a, storey, -c], [a, storey, c], [-a, storey, c]);
    for (let z = -c + 1; z < c; z += 1.6) k.box('Planks', 0, storey - 0.18, z, a * 2, 0.18, 0.16);
    // Inner faces of the windows, so rooms are not blank.
    addWindow(k, 'back', d / 2 - t, w / 4, 1.6, 'WindowDark');
    addWindow(k, 'left', w / 2 - t, 0, 1.6, 'WindowDark');
  } else {
    k.box('StoneWall', 0, 0, 0, w, storey, d, true);
    k.box('Planks', 0, 0, front + 0.04, 1.4, 2.3, 0.08);
  }

  const [uw, ud] = [w + jetty * 2, d + jetty * 2];
  k.wall('Plaster', 'front', ud / 2 - t / 2, -uw / 2, uw / 2, storey, h, t);
  k.wall('Plaster', 'back', -ud / 2 + t / 2, -uw / 2, uw / 2, storey, h, t);
  k.wall('Plaster', 'left', -uw / 2 + t / 2, -ud / 2 + t, ud / 2 - t, storey, h, t);
  k.wall('Plaster', 'right', uw / 2 - t / 2, -ud / 2 + t, ud / 2 - t, storey, h, t);

  // Timber framing: sill and eave beams all round, posts at the corners, studs front and back.
  for (const y of [storey - 0.1, h - 0.18]) {
    for (const s of [1, -1]) {
      k.box('Planks', 0, y, s * (ud / 2), uw + 0.16, 0.22, 0.14);
      k.box('Planks', s * (uw / 2), y, 0, 0.14, 0.22, ud - 0.14);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.box('Planks', sx * (uw / 2), storey, sz * (ud / 2), 0.2, h - storey, 0.2);
    for (const sz of [-1, 1]) k.box('Planks', sx * (w / 8), storey, sz * (ud / 2), 0.14, h - storey, 0.1);
    // Diagonal braces on the front.
    const at = onWall('front', ud / 2, 0.03);
    const [u0, u1] = [sx * (uw / 2 - 0.1), sx * (w / 8 + 0.1)];
    const brace: Point[] = [at(u0, storey), at(u0 - sx * 0.18, storey), at(u1, h - 0.1), at(u1 + sx * 0.18, h - 0.1)];
    k.face('Planks', ...(sx > 0 ? brace.reverse() : brace));
  }

  // Door surround, clear of the opening itself.
  const doorHalf = b.enterable ? HOUSE_DOOR_WIDTH / 2 : 0.7;
  for (const s of [-1, 1]) k.box('Planks', s * (doorHalf + 0.09), 0, front + 0.05, 0.18, DOOR_HEIGHT, 0.1);
  k.box('Planks', 0, DOOR_HEIGHT, front + 0.07, doorHalf * 2 + 0.5, 0.22, 0.14);

  const lit: Surface = b.enterable ? 'WindowLit' : 'WindowDark';
  addWindow(k, 'front', front, -w / 3.2, 1.6, lit);
  addWindow(k, 'front', front, w / 3.2, 1.6, lit);
  addWindow(k, 'front', ud / 2, 0, (storey + h) / 2, b.id === 'house-b' ? 'WindowDark' : 'WindowLit');
  addWindow(k, 'left', -uw / 2, 0, (storey + h) / 2, 'WindowDark');
  addWindow(k, 'right', uw / 2, 0, (storey + h) / 2, 'WindowLit');
  addWindow(k, 'back', -d / 2, -w / 4, 1.6, 'WindowDark');
  addWindow(k, 'left', -w / 2, 0, 1.6, 'WindowDark');

  const rise = Math.min(w, d) * 0.42;
  addRoof(k, uw, ud, h, rise, 'Plaster', false);
  k.box('StoneWall', w * 0.28, h, -d * 0.2, 0.8, rise + 0.6, 0.8);
  return k;
}

function garage(b: Building): Kit {
  const k = new Kit();
  const t = 0.4;
  const [w, d, h] = [b.width, b.depth, b.height];
  const sill = 2.8;
  const door = { centre: 0, width: GARAGE_DOOR_WIDTH, height: sill };

  k.wall('StoneWall', 'front', d / 2 - t / 2, -w / 2, w / 2, 0, sill, t, door);
  k.wall('StoneWall', 'back', -d / 2 + t / 2, -w / 2, w / 2, 0, sill, t);
  k.wall('StoneWall', 'left', -w / 2 + t / 2, -d / 2 + t, d / 2 - t, 0, sill, t);
  k.wall('StoneWall', 'right', w / 2 - t / 2, -d / 2 + t, d / 2 - t, 0, sill, t);
  k.wall('Planks', 'front', d / 2 - t / 2, -w / 2, w / 2, sill, h, t);
  k.wall('Planks', 'back', -d / 2 + t / 2, -w / 2, w / 2, sill, h, t);
  k.wall('Planks', 'left', -w / 2 + t / 2, -d / 2 + t, d / 2 - t, sill, h, t);
  k.wall('Planks', 'right', w / 2 - t / 2, -d / 2 + t, d / 2 - t, sill, h, t);
  k.floor('Flagstone', 0, 0, w, d, 0.012);

  // Both leaves stand open, folded back against the front wall.
  const leaf = GARAGE_DOOR_WIDTH / 2 - 0.05;
  for (const s of [-1, 1]) {
    k.box('Planks', s * (GARAGE_DOOR_WIDTH / 2 + leaf / 2 + 0.1), 0.02, d / 2 + 0.07, leaf, sill - 0.05, 0.1);
  }
  k.box('Planks', 0, sill, d / 2 + 0.06, GARAGE_DOOR_WIDTH + 0.5, 0.24, 0.14);

  // Workbench along the back wall.
  k.box('Planks', -2, 0.82, -d / 2 + t + 0.45, 3, 0.1, 0.8, true);
  for (const x of [-3.4, -0.6]) k.box('Planks', x, 0, -d / 2 + t + 0.45, 0.12, 0.82, 0.7);

  addWindow(k, 'left', -w / 2, 0, 1.6, 'WindowDark');
  addWindow(k, 'right', w / 2, 0, 1.6, 'WindowDark');
  for (let z = -d / 2 + 1.5; z < d / 2; z += 2) k.box('Planks', 0, h - 0.25, z, w - t * 2, 0.25, 0.2);
  addRoof(k, w, d, h, 2, 'Planks', true);
  return k;
}

/** Pointed window with a stone surround, drawn on a church wall. */
function addLancet(k: Kit, side: Side, plane: number, u: number, pane: Surface) {
  const at = onWall(side, plane, 0.02);
  k.face(pane, at(u - 0.55, 2.4), at(u + 0.55, 2.4), at(u + 0.55, 4.7), at(u, 5.7), at(u - 0.55, 4.7));
  const trim = onWall(side, plane, 0.03);
  const strip = (a: Point, b: Point, c: Point, e: Point) => k.face('StoneWall', a, b, c, e);
  strip(trim(u - 0.75, 2.2), trim(u + 0.75, 2.2), trim(u + 0.75, 2.4), trim(u - 0.75, 2.4));
  strip(trim(u - 0.75, 2.4), trim(u - 0.55, 2.4), trim(u - 0.55, 4.7), trim(u - 0.75, 4.75));
  strip(trim(u + 0.55, 2.4), trim(u + 0.75, 2.4), trim(u + 0.75, 4.75), trim(u + 0.55, 4.7));
  strip(trim(u - 0.75, 4.75), trim(u - 0.55, 4.7), trim(u, 5.7), trim(u, 6));
  strip(trim(u + 0.55, 4.7), trim(u + 0.75, 4.75), trim(u, 6), trim(u, 5.7));
}

function church(b: Building): Kit {
  const k = new Kit();
  const t = 0.6;
  const [w, d, h] = [b.width, b.depth, b.height];
  const { offsetX: tx, offsetZ: tz, size, height: th } = CHURCH_TOWER;
  const inset = 0.1; // walls sit just behind the tower faces
  const towerRight = tx + size / 2;
  const towerBack = tz - size / 2;

  k.wall('StoneBlock', 'front', d / 2 - t / 2 - inset, towerRight, w / 2, 0, h, t, {
    centre: CHURCH_DOOR.x,
    width: CHURCH_DOOR.width,
    height: CHURCH_DOOR.height,
  });
  k.wall('StoneBlock', 'back', -d / 2 + t / 2, -w / 2, w / 2, 0, h, t);
  k.wall('StoneBlock', 'left', -w / 2 + t / 2 + inset, -d / 2 + t, towerBack, 0, h, t);
  k.wall('StoneBlock', 'right', w / 2 - t / 2, -d / 2 + t, d / 2 - t - inset, 0, h, t);
  k.floor('Flagstone', 0, 0, w, d, 0.012);

  // Doorway surround.
  const front = d / 2 - inset;
  for (const s of [-1, 1]) {
    k.box('StoneWall', CHURCH_DOOR.x + s * (CHURCH_DOOR.width / 2 + 0.2), 0, front + 0.08, 0.4, CHURCH_DOOR.height, 0.16);
  }
  k.box('StoneWall', CHURCH_DOOR.x, CHURCH_DOOR.height, front + 0.1, CHURCH_DOOR.width + 0.9, 0.45, 0.2);

  // Round window over the door.
  const rose = onWall('front', front, 0.02);
  const ring = (r: number, i: number) => {
    const a = (i / 12) * Math.PI * 2;
    return rose(CHURCH_DOOR.x + Math.cos(a) * r, 5.7 + Math.sin(a) * r);
  };
  k.face('WindowChurch', ...Array.from({ length: 12 }, (_, i) => ring(0.95, i)));
  for (let i = 0; i < 12; i++) k.face('StoneWall', ring(0.95, i), ring(1.2, i), ring(1.2, i + 1), ring(0.95, i + 1));

  // Buttresses between the windows. None where the tower stands.
  for (const z of [-6, -2, 2]) {
    k.box('StoneBlock', -w / 2 - 0.15, 0, z, 0.5, h * 0.75, 0.9, true);
    k.box('StoneBlock', w / 2 + 0.25, 0, z, 0.5, h * 0.75, 0.9, true);
  }
  for (const z of [-4, 0]) {
    // Outer faces, then the matching panes inside. `u` is mirrored on left walls.
    addLancet(k, 'left', -(w / 2 - inset), z, 'WindowChurch');
    addLancet(k, 'right', w / 2, -z, 'WindowChurch');
    addLancet(k, 'right', -(w / 2 - t - inset), -z, 'WindowDark');
    addLancet(k, 'left', w / 2 - t, z, 'WindowDark');
  }

  // Nave columns and altar.
  for (const [x, z] of [[-2.6, -3.5], [-2.6, 0.5], [2.6, -3.5], [2.6, 0.5], [3.4, 4]] as const) {
    k.box('StoneBlock', x, 0, z, 0.5, h, 0.5, true);
    k.box('StoneWall', x, 0, z, 0.72, 0.3, 0.72);
    k.box('StoneWall', x, h - 0.5, z, 0.8, 0.3, 0.8);
  }
  k.box('StoneBlock', 0, 0, -6.2, 2.4, 0.95, 0.9, true);
  k.box('StoneWall', 0, 0.95, -6.2, 2.7, 0.14, 1.1);
  for (let z = -d / 2 + 2.5; z < towerBack; z += 3) k.box('Planks', 0, h - 0.2, z, w - t * 2, 0.3, 0.25);

  addRoof(k, w, d, h, 4.5, 'StoneBlock', true);

  // Tower: a solid shaft with string courses, parapet and spire.
  k.box('StoneBlock', tx, 0, tz, size, th, size, true);
  for (const y of [h, 13]) k.box('StoneWall', tx, y, tz, size + 0.3, 0.3, size + 0.3);
  k.box('StoneWall', tx, th, tz, size + 0.4, 0.4, size + 0.4);
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 0, 1]) {
      if (sx || sz) k.box('StoneBlock', tx + sx * 1.9, th + 0.4, tz + sz * 1.9, 0.6, 0.7, 0.6);
    }
  }
  const s = size / 2 - 0.2;
  const apex: Point = [tx, th + 6.5, tz];
  const base: Point[] = [[tx - s, th + 0.4, tz + s], [tx + s, th + 0.4, tz + s], [tx + s, th + 0.4, tz - s], [tx - s, th + 0.4, tz - s]];
  for (let i = 0; i < 4; i++) k.face('Slate', base[i], base[(i + 1) % 4], apex);
  for (const [side, plane, u] of [
    ['front', tz + size / 2, tx],
    ['back', tz - size / 2, -tx],
    ['left', tx - size / 2, tz],
    ['right', tx + size / 2, -tz],
  ] as const) {
    const at = onWall(side, plane, 0.03);
    k.face('WindowDark', at(u - 0.5, 14), at(u + 0.5, 14), at(u + 0.5, 15.6), at(u, 16.2), at(u - 0.5, 15.6));
  }
  addLancet(k, 'front', tz + size / 2, tx, 'WindowChurch');
  return k;
}

/** West gate: two pillars carrying an arch, with low walls running off each side. */
function westGate(): Kit {
  const k = new Kit();
  const t = GATE.thickness;
  for (const p of GATE.pillars) {
    k.box('StoneBlock', 0, 0, p.z, t, GATE.height, p.depth, true);
    k.box('StoneWall', 0, GATE.height, p.z, t + 0.35, 0.35, p.depth + 0.35);
  }
  const wallHeight = GATE.height * 0.55;
  for (const s of GATE.walls) {
    k.box('StoneWall', 0, 0, s.z, t, wallHeight, s.depth, true);
    k.box('StoneBlock', 0, wallHeight, s.z, t + 0.25, 0.18, s.depth);
    for (let z = s.z - s.depth / 2 + 0.8; z < s.z + s.depth / 2; z += 1.8) {
      k.box('StoneWall', 0, wallHeight + 0.18, z, t, 0.5, 0.8);
    }
  }

  const [a, b] = GATE.pillars;
  const centre = (a.z + b.z) / 2;
  const inner = (b.z - b.depth / 2 - (a.z + a.depth / 2)) / 2;
  const outer = inner + 0.6;
  const spring = 2.8;
  const x = t / 2 - 0.15;
  const segments = 14;
  const arc = (r: number, i: number, px: number): Point => {
    const angle = (i / segments) * Math.PI;
    return [px, spring + Math.sin(angle) * r, centre - Math.cos(angle) * r];
  };
  for (let i = 0; i < segments; i++) {
    const j = i + 1;
    k.face('StoneBlock', arc(inner, i, x), arc(outer, i, x), arc(outer, j, x), arc(inner, j, x));
    k.face('StoneBlock', arc(inner, j, -x), arc(outer, j, -x), arc(outer, i, -x), arc(inner, i, -x));
    k.face('StoneBlock', arc(inner, i, x), arc(inner, j, x), arc(inner, j, -x), arc(inner, i, -x));
    k.face('StoneBlock', arc(outer, i, -x), arc(outer, j, -x), arc(outer, j, x), arc(outer, i, x));
  }
  return k;
}

export const REAR_GATE = { x: 24, z: -30, width: 2.95 };

/** Walls that close off the forest path, so the rear gate is the only way through. */
function rearGate(): Kit {
  const k = new Kit();
  const half = REAR_GATE.width / 2;
  const pillar = 0.65;
  const height = 2.75;
  for (const s of [-1, 1]) k.box('StoneBlock', s * (half + pillar / 2), 0, 0, pillar, 3.3, pillar, true);
  for (const s of [-1, 1]) k.box('StoneWall', s * (half + pillar / 2), 3.3, 0, pillar + 0.25, 0.25, pillar + 0.25);

  // Wall runs in structure-local X, from beside each pillar to the west return and the east bound.
  const west = 17 - REAR_GATE.x;
  const east = BOUNDS.maxX + 0.6 - REAR_GATE.x;
  for (const [from, to] of [[west, -half - pillar], [half + pillar, east]]) {
    k.box('StoneWall', (from + to) / 2, 0, 0, to - from, height, 0.6, true);
    k.box('StoneBlock', (from + to) / 2, height, 0, to - from, 0.16, 0.8);
  }
  const north = BOUNDS.minZ - 0.6 - REAR_GATE.z;
  k.box('StoneWall', west, 0, north / 2, 0.6, height, -north, true);
  k.box('StoneBlock', west, height, north / 2, 0.8, 0.16, -north);
  return k;
}

/** Forest floor everywhere, cobbles inside the walls of the village. */
function ground(): Kit {
  const k = new Kit();
  k.floor('Mud', 0, 0, 140, 140, 0);
  const w = BOUNDS.maxX - BOUNDS.minX + 1;
  const d = BOUNDS.maxZ - BOUNDS.minZ + 1;
  k.floor('Cobble', (BOUNDS.minX + BOUNDS.maxX) / 2, (BOUNDS.minZ + BOUNDS.maxZ) / 2, w, d, 0.006);
  return k;
}

const place = (id: string, x: number, z: number, rotation: number, kit: Kit): Structure => ({
  id,
  x,
  z,
  rotation,
  boxes: kit.boxes,
  faces: kit.faces,
});

const BUILD = { house, garage, church };

export const STRUCTURES: Structure[] = [
  ...BUILDINGS.map((b) => place(b.id, b.x, b.z, b.rotation, BUILD[b.kind](b))),
  place('gate-west', GATE.x, 0, 0, westGate()),
  place('gate-rear', REAR_GATE.x, REAR_GATE.z, 0, rearGate()),
  place('ground', 0, 0, 0, ground()),
];

/** Local XZ to world XZ, matching three.js rotation.y. */
export function toWorld(s: { x: number; z: number; rotation: number }, x: number, z: number) {
  const cos = Math.cos(s.rotation);
  const sin = Math.sin(s.rotation);
  return { x: s.x + x * cos + z * sin, z: s.z - x * sin + z * cos };
}

/** Roof volumes, used to keep rain and mist out of buildings. */
export interface Roof {
  x: number;
  z: number;
  rotation: number;
  halfWidth: number;
  halfDepth: number;
  eave: number;
  rise: number;
}

export const ROOFS: Roof[] = BUILDINGS.map((b) => ({
  x: b.x,
  z: b.z,
  rotation: b.rotation,
  halfWidth: b.width / 2 + 0.25,
  halfDepth: b.depth / 2 + 0.25,
  eave: b.height,
  rise: b.kind === 'church' ? 4.5 : b.kind === 'garage' ? 2 : Math.min(b.width, b.depth) * 0.42,
}));

/** True below a gable roof. The rain shader repeats this test per drop. */
export function underRoof(x: number, y: number, z: number, roofs: readonly Roof[] = ROOFS) {
  return roofs.some((r) => {
    const cos = Math.cos(r.rotation);
    const sin = Math.sin(r.rotation);
    const lx = (x - r.x) * cos - (z - r.z) * sin;
    const lz = (x - r.x) * sin + (z - r.z) * cos;
    if (Math.abs(lx) > r.halfWidth || Math.abs(lz) > r.halfDepth) return false;
    return y < r.eave + r.rise * (1 - Math.abs(lx) / r.halfWidth);
  });
}
