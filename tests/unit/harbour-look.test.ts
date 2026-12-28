/** World 2's look: the cargo that was added is out of the way, and every drawn shape is sound. */
import { describe, expect, it } from 'vitest';
import { BUILDINGS, CARGO, LAMP_POSTS, LEVEL, SPAWN } from '../../src/levels/level02/harbour.config';
import { buildTown } from '../../src/levels/level02/look/town';
import { SPOTS } from '../../src/levels/level02/quest/quest';
import { supportAt } from '../../src/levels/level02/water';
import { PLAYER } from '../../src/player/player.config';

describe('cargo on the quay', () => {
  const room = PLAYER.radius * 2 + 0.4;
  it('leaves room round everything that can be used, every doorway, the lamps and the way in', () => {
    const doors = BUILDINGS.map(({ x0, x1, z0, z1, door }) =>
      door.side === 'n' || door.side === 's' ? { x: door.at, z: door.side === 'n' ? z0 : z1 } : { x: door.side === 'w' ? x0 : x1, z: door.at },
    );
    for (const c of CARGO) {
      const half = c.kind === 'crate' ? c.w * Math.SQRT1_2 : c.w / 2;
      for (const p of [...SPOTS, ...doors, ...LAMP_POSTS, SPAWN]) expect(Math.hypot(p.x - c.x, p.z - c.z), `${c.kind} at ${c.x}, ${c.z}`).toBeGreaterThan(half + room);
      for (const b of BUILDINGS) expect(c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1).toBe(false);
    }
  });
  it('stands on the quay, or on the crate below it', () => {
    for (const c of CARGO) {
      expect(supportAt(c.x, c.z, LEVEL.harbour + 0.1, 0)).toBeCloseTo(LEVEL.harbour);
      if (c.on) expect(CARGO.some((d) => !d.on && d.w === c.on && Math.hypot(d.x - c.x, d.z - c.z) < 0.3)).toBe(true);
    }
  });
});

it('the drawn harbour has no broken shapes', () => {
  const town = buildTown();
  expect(town.length).toBeGreaterThan(10);
  for (const [name, g] of town)
    for (const k of ['position', 'normal', 'uv', 'color']) {
      const a = g.getAttribute(k).array;
      let bad = 0;
      for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) bad++;
      expect(bad, `${name} ${k}`).toBe(0);
    }
});
