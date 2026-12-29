/** The harbour's sea, puzzle and light sounds: each when it happens, once, and none for what is only remembered. */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HARBOUR_SOUNDS } from '../../src/levels/level02/audio/approved';
import { createPlaceSound, PLACE_IDS, placeLoops, PLACE_SOUNDS, type PlaceNow } from '../../src/levels/level02/audio/place';
import { BEACON, DROWN, LEVEL } from '../../src/levels/level02/harbour.config';
import { newPool, turnSluice } from '../../src/levels/level02/pool';
import { newQuest, useSpot } from '../../src/levels/level02/quest/quest';

const now = (o: Partial<PlaceNow> = {}): PlaceNow => ({ q: newQuest(), target: null, hold: 0, sluiceShut: false, pool: newPool(-0.4), tide: 'low', wet: 'dry', ...o });
/** What each step from one state to the next asks for, `dt` seconds apart. */
function hear(states: PlaceNow[], dt = 0.1) {
  const sound = createPlaceSound();
  return states.map((s) => {
    const { play, stop } = sound.update(s, dt);
    return [...play.map((p) => p.id.slice(8)), ...stop.map((id) => `-${id.slice(8)}`)].join();
  });
}

it('all fifteen are approved, and their files are there', () => {
  expect(Object.keys(PLACE_SOUNDS).sort()).toEqual(PLACE_IDS.map((id) => `harbour.${id}`).sort());
  for (const [id, def] of Object.entries(PLACE_SOUNDS)) {
    expect(HARBOUR_SOUNDS).toContain(id);
    for (const file of def.files) expect(existsSync(`public${file.url}`)).toBe(true);
  }
});

describe('the sea', () => {
  it('the bell rings as the tide turns, not at slack water', () => {
    expect(hear((['low', 'rising', 'high', 'falling', 'low'] as const).map((tide) => now({ tide })))).toEqual(['', 'buoy', '', 'buoy', '']);
  });
  it('going under is heard for the last three seconds before it hurts, and stops when he stands', () => {
    const [dry, deep] = [now({ wet: 'wading' }), now({ wet: 'deep' })];
    expect(DROWN.after).toBe(6);
    expect(hear([dry, deep, deep, deep, deep, dry], 1)).toEqual(['', '', '', 'sink', '', '-sink']);
    // A moment out of the water does not put it off by much.
    expect(hear([dry, deep, deep, dry, deep, deep, deep], 1).indexOf('sink')).toBe(6);
  });
  it('the current is heard only out of his depth; the surf always, duller indoors', () => {
    const loops = (wet: PlaceNow['wet'], x = 0, z = -45) => placeLoops(now({ wet }), x, z);
    expect(loops('dry').current).toBeUndefined();
    expect(loops('deep').current).toBeDefined();
    expect(loops('dry', 12, -4).surf.lowpass).toBeLessThan(loops('dry').surf.lowpass!);
    expect(loops('dry', 12, -4).surf.volume).toBeLessThan(loops('dry').surf.volume!);
    expect(loops('dry', 0, 40).surf.volume).toBeLessThan(loops('dry').surf.volume!);
  });
});

describe('the puzzles', () => {
  const pool = newPool(-0.4);
  const shut = (phase: 'low' | 'high') => turnSluice(pool, true, phase, -0.4);
  const held = now({ target: 'wheel', hold: 0.5 });
  it('the wheel is heard while it is held, and cut short when it is let go', () => {
    expect(hear([now({ target: 'wheel' }), held, held, now({ target: 'wheel' })])).toEqual(['', 'wheel', '', '-wheel']);
    expect(hear([now({ target: 'take' }), now({ target: 'take', hold: 0.5 })])).toEqual(['', '']);
  });
  it('locked, it ends by itself; at the wrong time the sea rushes in, at low tide the pool drains', () => {
    const after = (phase: 'low' | 'high') => now({ target: 'wheel', sluiceShut: true, pool: shut(phase) });
    expect(hear([held, after('high')])).toEqual(['', 'flood']);
    expect(hear([held, after('low')])).toEqual(['', '']);
    expect(placeLoops(after('low'), -25, -12).drain).toBeDefined();
    expect(placeLoops(after('high'), -25, -12).drain).toBeUndefined();
    expect(placeLoops({ ...after('low'), pool: { ...shut('low'), level: LEVEL.pool } }, -25, -12).drain).toBeUndefined();
  });
  it('each valve turns, right or wrong, and paraffin runs only from the feed in its turn', () => {
    const q0 = { ...newQuest(), paraffin: true };
    const turn = (q: typeof q0, id: 'air' | 'feed' | 'vaporiser') => hear([now({ q, target: id }), now({ q: useSpot(q, id).q, target: id })])[1];
    const q1 = useSpot(q0, 'air').q;
    const q2 = useSpot(q1, 'feed').q;
    expect([turn(q0, 'air'), turn(q1, 'feed'), turn(q2, 'vaporiser'), turn(q0, 'feed')]).toEqual(['valve', 'valve,pour', 'valve', 'valve']);
    // A match struck too early puts the valves back, but no hand is on one.
    expect(hear([now({ q: q1, target: 'match' }), now({ q: useSpot(q1, 'match').q, target: 'match' })])[1]).toBe('');
  });
});

describe('the lights', () => {
  const q = newQuest();
  it('each is heard once as it lights, and never again on a retry or a continued run', () => {
    const all = { ...q, lantern: true, beacon: true, lamp: true };
    expect(hear([now(), now({ q: { ...q, lantern: true } }), now({ q: { ...q, lantern: true, beacon: true } }), now({ q: all }), now({ q: all })])).toEqual(['', 'lantern', 'beacon', 'lamp', '']);
    expect(hear([now({ q: all }), now({ q: all })])).toEqual(['', '']);
  });
  it('the fire burns only once lit, and only near it', () => {
    const lit = now({ q: { ...q, beacon: true } });
    expect(placeLoops(now(), BEACON.x, BEACON.z).burn).toBeUndefined();
    expect(placeLoops(lit, BEACON.x, BEACON.z).burn).toBeDefined();
    expect(placeLoops(lit, 0, -96).burn).toBeUndefined();
  });
});
