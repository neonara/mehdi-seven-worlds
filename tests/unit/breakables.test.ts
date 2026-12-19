import { describe, expect, it } from 'vitest';
import { hurt, newBreakable } from '../../src/core/combat/breakable';
import { BREAKABLES as KINDS } from '../../src/core/combat/config';
import { BREAKABLE_MODELS, BREAKABLES, KEEP_CLEAR, PROTECTED } from '../../src/levels/level01/breakables';
import { FINDS, spotOf } from '../../src/levels/level01/finds';
import { SPOTS } from '../../src/levels/level01/interactables';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';
import { PROPS } from '../../src/levels/level01/props';
import { ALL as COVER } from '../../src/levels/level01/cover';
import { shoot } from '../../src/core/combat/hitscan';

describe('breaking', () => {
  it('takes the configured health, breaks once, and a broken thing takes nothing', () => {
    let b = newBreakable('crate');
    expect(b.health).toBe(KINDS.crate.health);
    const first = hurt(b, KINDS.crate.health - 1);
    expect(first.broke).toBe(false);
    b = first.breakable;
    const last = hurt(b, 5);
    expect(last.broke).toBe(true);
    expect(last.breakable.broken).toBe(true);
    const again = hurt(last.breakable, 100);
    expect(again.broke).toBe(false);
    expect(again.breakable).toBe(last.breakable);
  });

  it('glass breaks to anything', () => {
    expect(hurt(newBreakable('glass'), 1).broke).toBe(true);
  });
});

describe('what may break (the allow-list)', () => {
  it('has some of each kind that is placed, and only allow-listed models', () => {
    expect(BREAKABLES.length).toBeGreaterThan(8);
    for (const b of BREAKABLES) expect(BREAKABLE_MODELS[b.model]).toBe(b.kind);
    const kinds = new Set(BREAKABLES.map((b) => b.kind));
    expect(kinds.has('crate')).toBe(true);
    expect(kinds.has('barrel')).toBe(true);
  });

  it('never includes anything the story, the pipe or a find depends on, or stands near one', () => {
    const needs = [...SPOTS, PIPE_SPOT, ...FINDS.map(spotOf)];
    expect(PROTECTED.length).toBe(needs.length);
    for (const b of BREAKABLES) {
      for (const n of needs) expect(Math.hypot(n.x - b.x, n.z - b.z), `${b.key} near a story spot`).toBeGreaterThanOrEqual(KEEP_CLEAR);
    }
  });

  it('never includes a prop the director moves, or one stacked on another', () => {
    const tagged = new Set(PROPS.filter((p) => p.tag).map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`));
    for (const b of BREAKABLES) {
      expect(tagged.has(`${b.x.toFixed(2)},${b.z.toFixed(2)}`)).toBe(false);
      if (b.model !== 'PROP_Frame') expect(b.y).toBe(0);
    }
  });

  it('is not shielded from bullets by its own cover: a shot straight at any breakable reaches it', () => {
    const cover = new Set(COVER.map((c) => c.key));
    for (const b of BREAKABLES) expect(cover.has(b.key)).toBe(false);
    // Eye height, 1 m out along the box's own +z, aimed at its middle; no walls, only the cover that stands.
    for (const b of BREAKABLES.filter((q) => q.kind !== 'glass')) {
      const mid = (b.target.y0 + b.target.y1) / 2;
      const o = { x: b.target.x + Math.sin(b.target.rotation) * 1.0, y: 1.65, z: b.target.z + Math.cos(b.target.rotation) * 1.0 };
      // aim at the centre
      const dx = b.target.x - o.x, dy = mid - o.y, dz = b.target.z - o.z;
      const len = Math.hypot(dx, dy, dz);
      const hit = shoot(o, { x: dx / len, y: dy / len, z: dz / len }, 20, [...COVER, { ...b.target, id: b.key }], []);
      expect(hit.kind === "target" ? hit.id : hit.kind).toBe(b.key);
    }
  });
});
