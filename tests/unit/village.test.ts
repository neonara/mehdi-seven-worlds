import { describe, expect, it } from 'vitest';
import { moveWithCollision, type Vec2 } from '../../src/core/collision';
import { COLLIDERS } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, BUILDINGS, SPAWN } from '../../src/levels/level01/level01.config';
import { CHURCH_DOOR, STRUCTURES, toWorld, type Point } from '../../src/levels/level01/structures';
import { boxFaces, buildVillageGeometry } from '../../src/levels/level01/villageGeometry';
import { PLAYER } from '../../src/player/player.config';

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function normalOf([a, b, c]: Point[]) {
  const u = b.map((v, k) => v - a[k]);
  const v = c.map((w, k) => w - a[k]);
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}
const building = (id: string) => BUILDINGS.find((b) => b.id === id)!;
const walk = (from: Vec2, to: Vec2) =>
  moveWithCollision(from, { x: to.x - from.x, z: to.z - from.z }, PLAYER.radius, COLLIDERS, BOUNDS);
const near = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Flood fill over a fine grid: everywhere the player can get to from the spawn. */
function reachable(cell = 0.2) {
  const key = (i: number, j: number) => `${i},${j}`;
  const free = (p: Vec2) => near(walk(p, p), p) < 1e-6;
  const start = [Math.round(SPAWN.x / cell), Math.round(SPAWN.z / cell)] as const;
  const seen = new Set([key(...start)]);
  const queue: (readonly [number, number])[] = [start];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      if (seen.has(key(a, b)) || !free({ x: a * cell, z: b * cell })) continue;
      seen.add(key(a, b));
      queue.push([a, b]);
    }
  }
  return (p: Vec2) => seen.has(key(Math.round(p.x / cell), Math.round(p.z / cell)));
}

describe('doorways', () => {
  const doors = [
    { id: 'house-a', x: 0 },
    { id: 'house-b', x: 0 },
    { id: 'garage', x: 0 },
    { id: 'church', x: CHURCH_DOOR.x },
  ];

  it.each(doors)('lets the player walk into $id', ({ id, x }) => {
    const b = building(id);
    const inside = toWorld(b, x, b.depth / 2 - 1.8);
    expect(near(walk(toWorld(b, x, b.depth / 2 + 2), inside), inside)).toBeLessThan(0.05);
  });

  it.each(doors)('keeps the player out of $id beside the door', ({ id, x }) => {
    const b = building(id);
    const beside = x + 2.2;
    const stopped = walk(toWorld(b, beside, b.depth / 2 + 2), toWorld(b, beside, b.depth / 2 - 1.8));
    expect(near(stopped, toWorld(b, beside, b.depth / 2 + 2))).toBeLessThan(2);
  });

  it('every interior is reachable from the spawn, solid houses are not', () => {
    const can = reachable();
    for (const { id } of doors) {
      expect(can(toWorld(building(id), 0, -1)), id).toBe(true);
    }
    for (const id of ['house-c', 'house-south']) expect(can(toWorld(building(id), 0, 0)), id).toBe(false);
  });
});

describe('village geometry', () => {
  const geometry = buildVillageGeometry(STRUCTURES);

  it('has finite positions and unit normals on every surface', () => {
    for (const [surface, g] of geometry) {
      expect([...g.getAttribute('position').array].every(Number.isFinite), surface).toBe(true);
      const n = g.getAttribute('normal');
      for (let i = 0; i < n.count; i++) {
        expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)), `${surface} ${i}`).toBeCloseTo(1, 4);
      }
    }
  });

  it('faces floors and roof slates upwards', () => {
    for (const s of STRUCTURES) {
      for (const f of s.faces.filter((f) => ['Slate', 'Cobble', 'Mud', 'Flagstone'].includes(f.surface))) {
        const [a, b, c] = f.points;
        const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        expect(up, `${s.id} ${f.surface}`).toBeGreaterThan(0);
      }
    }
  });

  it('faces every box side away from the box', () => {
    for (const s of STRUCTURES) {
      for (const box of s.boxes) {
        for (const face of boxFaces(box)) {
          const centre = [box.x, box.y + box.h / 2, box.z];
          const out = face[0].map((_, k) => face.reduce((sum, p) => sum + p[k], 0) / 4 - centre[k]);
          expect(dot(normalOf(face), out), s.id).toBeGreaterThan(0);
        }
      }
    }
  });

  it('winds the gate arch outwards', () => {
    const gate = STRUCTURES.find((s) => s.id === 'gate-west')!;
    const [a, b] = [Math.min, Math.max].map((f) => f(...gate.faces.flatMap((q) => q.points.map((p) => p[2]))));
    const centre = [0, 2.8, (a + b) / 2];
    const radius = (p: Point) => Math.hypot(p[1] - centre[1], p[2] - centre[2]);
    const inner = Math.min(...gate.faces.flatMap((q) => q.points.map(radius)));
    for (const f of gate.faces) {
      const middle = f.points[0].map((_, k) => f.points.reduce((sum, p) => sum + p[k], 0) / f.points.length);
      const xs = new Set(f.points.map((p) => p[0]));
      // End faces look along ±X; the soffit looks at the arch centre, the top away from it.
      const soffit = f.points.every((p) => radius(p) < inner + 1e-6);
      const want = xs.size === 1 ? [middle[0], 0, 0] : [0, middle[1] - centre[1], middle[2] - centre[2]];
      expect(dot(normalOf(f.points), want) * (soffit ? -1 : 1)).toBeGreaterThan(0);
    }
  });

  it('puts every window on a wall, facing out of it', () => {
    const walls = ['StoneWall', 'StoneBlock', 'Plaster'];
    const misplaced: string[] = [];
    for (const s of STRUCTURES) {
      const inWall = ([x, y, z]: number[]) =>
        s.boxes.some(
          (b) =>
            walls.includes(b.surface) &&
            Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2 && y >= b.y && y <= b.y + b.h,
        );
      for (const f of s.faces.filter((f) => f.surface.startsWith('Window'))) {
        const middle = [0, 1, 2].map((k) => f.points.reduce((sum, p) => sum + p[k], 0) / f.points.length);
        const n = normalOf(f.points);
        const step = (d: number) => middle.map((v, k) => v + (n[k] / Math.hypot(...n)) * d);
        if (!inWall(step(-0.08)) || inWall(step(0.08))) misplaced.push(`${s.id} ${middle.map((v) => v.toFixed(2))}`);
      }
    }
    expect(misplaced).toEqual([]);
  });
});

