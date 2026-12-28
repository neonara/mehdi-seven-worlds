import { describe, expect, it } from 'vitest';
import { moveWithCollision } from '../../src/core/collision';
import { ANKLE, DENSITY, dressing, fromSightline, MUD, type Dressing } from '../../src/levels/level01/dressing';
import { SPOTS } from '../../src/levels/level01/interactables';
import { COLLIDERS } from '../../src/levels/level01/level01.colliders';
import { BOUNDS } from '../../src/levels/level01/level01.config';
import { PLAYER } from '../../src/player/player.config';

/** Lowest and highest point of a piece, whichever way it is turned. */
function heights(d: Dressing) {
  if (d.kind === 'grass') return [d.y, d.y + d.size[1]];
  const [sp, cp, sr, cr] = [Math.sin(d.pitch), Math.cos(d.pitch), Math.sin(d.roll), Math.cos(d.roll)];
  const reach = (Math.abs(cp * sr) * d.size[0] + Math.abs(cp * cr) * d.size[1] + Math.abs(sp) * d.size[2]) / 2;
  return [d.y - reach, d.y + reach];
}
/** Whether the player's middle can be at this spot. */
const walkable = (d: Dressing) => {
  if (d.x < BOUNDS.minX || d.x > BOUNDS.maxX || d.z < BOUNDS.minZ || d.z > BOUNDS.maxZ) return false;
  const q = moveWithCollision(d, { x: 0, z: 0 }, PLAYER.radius, COLLIDERS, BOUNDS);
  return Math.hypot(q.x - d.x, q.z - d.z) < 1e-6;
};
const name = (d: Dressing) => `${d.kind} at ${d.x.toFixed(1)},${d.y.toFixed(2)},${d.z.toFixed(1)}`;

const all = dressing('high');
/** Lying on the ground: not set into a wall, and not on top of the woodpile. */
const onGround = (d: Dressing) => d.y < 0.12 && d.kind !== 'shadow' && d.kind !== 'log';
const HARD = new Set(['stone', 'slate', 'plank', 'log', 'iron', 'wheel']);

describe('village dressing', () => {
  it('is the same every time', () => {
    expect(dressing('high')).toEqual(all);
    expect(all.length).toBeGreaterThan(2000);
  });

  it('thins the scatter on the lower tiers', () => {
    expect(DENSITY.high).toBe(1);
    expect(dressing('medium').length).toBeLessThan(all.length);
    expect(dressing('low').length).toBeLessThan(dressing('medium').length);
  });

  it('has no hard thing the player would walk through', () => {
    const bad = all.filter((d) => {
      if (!HARD.has(d.kind) || !walkable(d)) return false;
      const [low, high] = heights(d);
      return high > ANKLE && low < 2.1;
    });
    expect(bad.map(name)).toEqual([]);
  });

  it('leaves nothing on the ground hovering or buried', () => {
    const loose = all.filter((d) => HARD.has(d.kind) && onGround(d));
    expect(loose.length).toBeGreaterThan(200);
    expect(loose.filter((d) => heights(d)[0] > 0.03 || heights(d)[1] < 0.012).map(name)).toEqual([]);
  });

  it('keeps the photograph in view from where the player starts, and the story objects clear', () => {
    const tall = all.filter((d) => d.kind !== 'shadow' && d.y < 2 && heights(d)[1] > 0.02);
    expect(tall.filter((d) => fromSightline(d.x, d.z) < 0.7).map(name)).toEqual([]);
    const loose = tall.filter(onGround);
    expect(loose.filter((d) => SPOTS.some((s) => Math.hypot(s.x - d.x, s.z - d.z) < 1)).map(name)).toEqual([]);
  });

  it('keeps the mud out of buildings and off the photograph', () => {
    for (const m of MUD) {
      expect(walkable(m as unknown as Dressing)).toBe(true);
      expect(fromSightline(m.x, m.z)).toBeGreaterThan(m.radius);
    }
  });
});
