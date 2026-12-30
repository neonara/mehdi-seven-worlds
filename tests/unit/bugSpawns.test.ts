import { describe, expect, it } from 'vitest';
import { BUG_CAPS, BUGS } from '../../src/core/combat/config';
import { moveWithCollision } from '../../src/core/collision';
import { BUG_SPAWNS } from '../../src/levels/level01/bugSpawns';
import { FINDS, spotOf } from '../../src/levels/level01/finds';
import { SPOTS } from '../../src/levels/level01/interactables';
import { collidersFor, wallsFor } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, SPAWN } from '../../src/levels/level01/level01.config';
import { award, newScore } from '../../src/core/combat/score';
import { hasPower } from '../../src/levels/level01/watcher/power';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';

describe('bug spawn points', () => {
  const colliders = collidersFor({ churchOpen: true });

  it('are unique, within the caps, and each bug has a score', () => {
    expect(new Set(BUG_SPAWNS.map((s) => s.id)).size).toBe(BUG_SPAWNS.length);
    for (const kind of ['crawler', 'shellback'] as const) {
      expect(BUG_SPAWNS.filter((s) => s.kind === kind).length).toBeLessThanOrEqual(BUG_CAPS[kind]);
      expect(BUGS[kind].points).toBeGreaterThan(0);
    }
  });

  it('number ten, every one of which can score, or the freeze power could never be earned', () => {
    expect(BUG_SPAWNS).toHaveLength(10);
    let score = newScore();
    for (const s of BUG_SPAWNS) score = award(score, s.kind, s.id).score;
    expect(hasPower(score.given)).toBe(true);
  });

  it('stand clear of every wall and prop, inside the village, with room to move', () => {
    for (const s of BUG_SPAWNS) {
      const r = BUGS[s.kind].radius;
      const out = moveWithCollision({ x: s.x, z: s.z }, { x: 0, z: 0 }, r, colliders, BOUNDS);
      expect(Math.hypot(out.x - s.x, out.z - s.z), `${s.id} is inside something`).toBeLessThan(0.01);
      expect(wallsFor({ churchOpen: true }).some((w) => Math.abs(w.x - s.x) < 0.1 && Math.abs(w.z - s.z) < 0.1)).toBe(false);
    }
  });

  it('keep away from where the player starts, and from the story, the pipe and the finds', () => {
    const keep = [...SPOTS, PIPE_SPOT, ...FINDS.map(spotOf)];
    for (const s of BUG_SPAWNS) {
      expect(Math.hypot(s.x - SPAWN.x, s.z - SPAWN.z), `${s.id} near the start`).toBeGreaterThan(20);
      for (const k of keep) expect(Math.hypot(s.x - k.x, s.z - k.z), `${s.id} near a story spot`).toBeGreaterThan(8);
    }
  });
});
