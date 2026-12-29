/** World 2's footsteps: which of the four approved floors is under Mehdi, and when a step sounds. */
import { describe, expect, it } from 'vitest';
import { floorAt, createHarbourSteps, heardMoves } from '../../src/levels/level02/audio/footsteps';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { HARBOUR_SOUNDS } from '../../src/levels/level02/audio/approved';
import { creakNear, createHurt, harbourLoops, pickedUp } from '../../src/levels/level02/audio/scene';
import { newQuest } from '../../src/levels/level02/quest/quest';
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
  it('the island, tower, refuges and quay are dry stone', () => {
    for (const [x, z] of [[10, -100], [TOWER.x, TOWER.z + 1.5], [3, -40], [20, -2]]) expect(here(x, z)).toBe('stone');
  });
  it('stone the tide comes over is wet: the causeway, the foot of its slipway and the cannery floor', () => {
    for (const [x, z] of [[-1, -45], [-1, -19], [-16, -8], [-16, -2]]) expect(here(x, z)).toBe('wet');
    expect(here(-1, -14.2)).toBe('stone');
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
  it('wades in shallow water, and is silent out of his depth', () => {
    expect(walk('wading')).toBeGreaterThanOrEqual(5);
    expect(walk('deep')).toBe(0);
  });
  it('is silent in the air', () => expect(walk('dry', false)).toBe(0));
  it('standing still is silent', () => {
    const steps = createHarbourSteps();
    for (let i = 0; i < 60; i++) expect(steps.update(0, 20, 1.2, 1 / 30, 'dry')).toBeNull();
  });
});

describe('what World 2 may play', () => {
  it('has its own list: turning the wind on here leaves World 1 as it was', () => {
    expect(HARBOUR_SOUNDS).toContain('amb.wind');
    for (const id of ['amb.wind', 'amb.creak', 'amb.drip', 'item.pickup', 'journal.open']) expect(APPROVED_SOUNDS.has(id)).toBe(false);
  });
  it('no music, heartbeat or enemy', () => expect(HARBOUR_SOUNDS.filter((id) => /music|heartbeat|watcher|bug/.test(id))).toEqual([]));
});

describe('the harbour round him', () => {
  const at = (x: number, z: number, y = 3, breath = 0) => harbourLoops({ x, z, y, time: 0, breath });
  it('the wind is dull and low under a roof', () => {
    expect(at(12, -4).wind.lowpass).toBeLessThan(at(0, 12).wind.lowpass!);
    expect(at(12, -4).wind.volume).toBeLessThan(at(0, 12).wind.volume!);
    expect(at(TOWER.x, TOWER.z + 1).wind.lowpass).toBe(600);
  });
  it('drips are heard in the cannery and at the foot of the lighthouse, not on the causeway', () => {
    const drips = (l: object) => Object.keys(l).filter((k) => k.startsWith('drip'));
    expect(drips(at(-16, -6))).toEqual(['drip-0', 'drip-1']);
    expect(drips(at(0, -94))).toEqual(['drip-2']);
    expect(drips(at(-1, -45))).toEqual([]);
  });
  it('timber creaks near the piers and the boathouse only', () => {
    expect(creakNear(6, -18)).toMatchObject({ x: 6 });
    expect(creakNear(0, -96)).toBeNull();
  });
  it('taking something is a pickup; opening a valve or using a bandage is not', () => {
    const q = newQuest();
    expect(pickedUp({ ...q, lantern: true }, q)).toBe(true);
    expect(pickedUp({ ...q, bottles: ['b1'] }, q)).toBe(true);
    expect(pickedUp({ ...q, shelves: ['k-chapel'] }, q)).toBe(true);
    expect(pickedUp({ ...q, valves: ['air'], beacon: true, healsUsed: 1 }, q)).toBe(false);
  });
  it('drowning cries at once, then every 2.5 s, never when healing or still', () => {
    const h = createHurt();
    expect(h.update(50, 0.1)).toBe(false);
    let cries = 0;
    for (let i = 1; i <= 49; i++) if (h.update(50 - i * 0.6, 0.1)) cries++;
    expect(cries).toBe(2);
    for (let i = 0; i < 50; i++) h.update(60, 0.1);
    expect(h.update(100, 0.1)).toBe(false);
  });
});

describe('heardMoves', () => {
  it('a landing is heard on dry ground only; clothing is heard anywhere', () => {
    expect(heardMoves(['jump', 'land', 'dodge'], 'dry')).toEqual(['jump', 'land', 'dodge']);
    expect(heardMoves(['jump', 'land', 'dodge'], 'wading')).toEqual(['jump', 'dodge']);
    expect(heardMoves(['land'], 'deep')).toEqual([]);
  });
});
