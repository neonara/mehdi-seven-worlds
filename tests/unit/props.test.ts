import { describe, expect, it } from 'vitest';
import { moveWithCollision, type Vec2 } from '../../src/core/collision';
import { COLLIDERS } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, BUILDINGS, CAR, SPAWN } from '../../src/levels/level01/level01.config';
import { footprint, PROPS, type Placed } from '../../src/levels/level01/props';
import { REAR_GATE, STRUCTURES, toWorld } from '../../src/levels/level01/structures';
import { PLAYER } from '../../src/player/player.config';

type Obb = { x: number; z: number; width: number; depth: number; rotation: number };

function corners(b: Obb) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) =>
    toWorld(b, (sx * b.width) / 2, (sz * b.depth) / 2),
  );
}

/** Separating axis test, with a little slack so things may touch. */
function overlap(a: Obb, b: Obb, slack = 0.02) {
  const [ca, cb] = [corners(a), corners(b)];
  return [a.rotation, a.rotation + Math.PI / 2, b.rotation, b.rotation + Math.PI / 2].every((angle) => {
    const project = (ps: Vec2[]) => ps.map((p) => p.x * Math.cos(angle) - p.z * Math.sin(angle));
    const [pa, pb] = [project(ca), project(cb)];
    return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > slack;
  });
}

const walls: (Obb & { id: string })[] = STRUCTURES.flatMap((s) =>
  s.boxes
    .filter((b) => b.solid)
    .map((b) => ({ id: s.id, ...toWorld(s, b.x, b.z), width: b.w, depth: b.d, rotation: s.rotation })),
);
const label = (p: Placed) => `${p.model} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`;

const free = (p: Vec2) => {
  const q = moveWithCollision(p, { x: 0, z: 0 }, PLAYER.radius, COLLIDERS, BOUNDS);
  return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6;
};

/** Flood fill: everywhere the player can get to from the spawn. */
function reachable(cell = 0.2) {
  const key = (i: number, j: number) => `${i},${j}`;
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

const on = (id: string, x: number, z: number) => toWorld(BUILDINGS.find((b) => b.id === id)!, x, z);

describe('prop placement', () => {
  const solid = PROPS.filter((p) => p.solid && p.model !== 'PROP_GateRear');

  it('keeps solid props out of walls', () => {
    const clashes = solid.flatMap((p) =>
      walls.filter((w) => overlap(footprint(p), w)).map((w) => `${label(p)} in ${w.id}`),
    );
    expect(clashes).toEqual([]);
  });

  it('does not stack solid props inside one another', () => {
    const clashes = solid.flatMap((a, i) =>
      solid.slice(i + 1).filter((b) => overlap(footprint(a), footprint(b))).map((b) => `${label(a)} / ${label(b)}`),
    );
    expect(clashes).toEqual([]);
  });

  it('leaves every story location reachable', () => {
    const can = reachable();
    const places: Record<string, Vec2> = {
      'car (flashlight)': { x: CAR.x + 2.2, z: CAR.z - 1 },
      'radio table': on('house-a', -1.3, -1.2),
      'fuse cabinet': on('house-a', -0.4, -2.4),
      'switch wall': on('house-b', 3, 0),
      'garage bench': on('garage', -2, -2.6),
      'generator side': on('church', 7.1, 4),
      'altar': on('church', 0, -5),
      'note table': on('church', -2.6, -5.4),
      'rear gate': { x: REAR_GATE.x, z: REAR_GATE.z + 1 },
    };
    expect(Object.entries(places).filter(([, p]) => !can(p)).map(([name]) => name)).toEqual([]);
  });

  it('seals the forest path behind the closed rear gate', () => {
    const can = reachable();
    for (const x of [18, REAR_GATE.x, 35]) expect(can({ x, z: -34 }), `x ${x}`).toBe(false);
  });
});
