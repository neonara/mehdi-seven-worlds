import { describe, expect, it } from 'vitest';
import { moveWithCollision, type Collider } from '../../src/core/collision';
import { COLLIDERS } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, BUILDINGS, SPAWN } from '../../src/levels/level01/level01.config';

const open = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
const wall: Collider = { kind: 'box', x: 0, z: 0, width: 4, depth: 1, rotation: 0 };

describe('moveWithCollision', () => {
  it('stops at a wall', () => {
    const p = moveWithCollision({ x: 0, z: 3 }, { x: 0, z: -2.5 }, 0.35, [wall], open);
    expect(p.z).toBeCloseTo(0.85);
  });

  it('does not tunnel through a thin wall on a huge step', () => {
    const p = moveWithCollision({ x: 0, z: 3 }, { x: 0, z: -20 }, 0.35, [wall], open);
    expect(p.z).toBeGreaterThan(0.8);
  });

  it('slides along a wall when pushing diagonally', () => {
    const p = moveWithCollision({ x: -1, z: 0.85 }, { x: 1, z: -1 }, 0.35, [wall], open);
    expect(p.x).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(0.85);
  });

  it('honours rotation: a quarter turn swaps width and depth', () => {
    const turned: Collider = { ...wall, rotation: Math.PI / 2 };
    const p = moveWithCollision({ x: 3, z: 0 }, { x: -2.5, z: 0 }, 0.35, [turned], open);
    expect(p.x).toBeCloseTo(0.85);
  });

  it('keeps the player outside circles', () => {
    const post: Collider = { kind: 'circle', x: 0, z: 0, radius: 1 };
    const p = moveWithCollision({ x: 3, z: 0 }, { x: -3, z: 0 }, 0.35, [post], open);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35);
  });

  it('clamps to the world bounds', () => {
    const p = moveWithCollision({ x: 0, z: 0 }, { x: 500, z: 0 }, 0.35, [], BOUNDS);
    expect(p.x).toBe(BOUNDS.maxX);
  });
});

describe('level 1 layout', () => {
  const stays = (p: { x: number; z: number }) => {
    const q = moveWithCollision(p, { x: 0, z: 0 }, 0.35, COLLIDERS, BOUNDS);
    expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.001);
  };

  it('spawns the player in open space', () => stays(SPAWN));

  it('has room to walk 1 m in front of every door', () => {
    for (const b of BUILDINGS) {
      const out = b.depth / 2 + 1;
      stays({ x: b.x + Math.sin(b.rotation) * out, z: b.z + Math.cos(b.rotation) * out });
    }
  });
});
