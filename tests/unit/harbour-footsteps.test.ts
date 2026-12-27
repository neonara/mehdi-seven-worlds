/** World 2's footsteps: which of the four approved floors is under Mehdi, and when a step sounds. */
import { describe, expect, it } from 'vitest';
import { floorAt, createHarbourSteps } from '../../src/levels/level02/audio/footsteps';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { LEVEL, SPAWN, SURFACES, TOWER } from '../../src/levels/level02/harbour.config';
import { groundAt } from '../../src/core/terrain';

const here = (x: number, z: number) => floorAt(x, z, groundAt(SURFACES, x, z, 99) ?? 0);

describe('floorAt', () => {
  it('the cliff road and the harbour street are cobbles', () => {
    expect(floorAt(SPAWN.x, SPAWN.z, SPAWN.ground)).toBe('cobble');
    expect(here(0, 30)).toBe('cobble');
    expect(here(-20, 12)).toBe('cobble');
  });
  it('the office, boathouse, cottage and piers are wood', () => {
    for (const [x, z] of [[12, -4], [31, -9], [16, -84], [6, -25], [-28, -20]]) expect(here(x, z)).toBe('wood');
  });
  it('the causeway, island, tower, cannery and quay are stone', () => {
    for (const [x, z] of [[-1, -45], [10, -100], [TOWER.x, TOWER.z + 1.5], [-16, -8], [-16, -2], [20, -2]]) expect(here(x, z)).toBe('stone');
  });
  it('the low flats are mud', () => {
    expect(here(-6, -40)).toBe('mud');
    expect(here(-30, -40)).toBe('mud');
    expect(LEVEL.mud).toBeLessThan(LEVEL.causeway);
  });
});

describe('createHarbourSteps', () => {
  const walk = (wet: 'dry' | 'wading' | 'deep', grounded = true) => {
    const steps = createHarbourSteps();
    let z = 20, heard = 0;
    for (let i = 0; i < 120; i++) {
      z -= 0.1; // 3 m/s at 30 fps
      if (steps.update(0, z, 1.2, 1 / 30, wet, grounded)) heard++;
    }
    return heard;
  };
  it('walking makes steps about a stride apart', () => expect(walk('dry')).toBeGreaterThanOrEqual(5));
  it('is silent in water, where no recording is approved', () => {
    expect(walk('wading')).toBe(0);
    expect(walk('deep')).toBe(0);
  });
  it('is silent in the air', () => expect(walk('dry', false)).toBe(0));
  it('standing still is silent', () => {
    const steps = createHarbourSteps();
    for (let i = 0; i < 60; i++) expect(steps.update(0, 20, 1.2, 1 / 30, 'dry')).toBeNull();
  });
});

describe('what World 2 may play', () => {
  it('the four step recordings are on already', () => {
    for (const id of ['step.cobble', 'step.stone', 'step.wood', 'step.mud']) expect(APPROVED_SOUNDS.has(id)).toBe(true);
  });
});
