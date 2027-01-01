/** The ten people's places, and the boat: its price, its rules, its way and its model. */
import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial } from 'three';
import { groundAt } from '../../src/core/terrain';
import { moveWithCollision } from '../../src/core/collision';
import { body } from '../../src/player/body';
import { PLAYER } from '../../src/player/player.config';
import { BOAT, COURSE, LANDING, MOORING } from '../../src/levels/level02/boat/boat.config';
import { boatNow, resetBoat, tickBoat } from '../../src/levels/level02/boat/live';
import { boards, liveBoat } from '../../src/levels/level02/boat/state';
import { aboard, DISTANCE, poseAt, runAt } from '../../src/levels/level02/boat/voyage';
import { PLACES, settleWaiting, waits, WAITING_COLLIDERS } from '../../src/levels/level02/choir/waiting';
import { groupAt, newStreet, quiet, stands, stepStreet, toFree } from '../../src/levels/level02/choir/street';
import { GROUPS, PEOPLE, SLOTS, STREET } from '../../src/levels/level02/choir/street.config';
import { BOUNDS, COLLIDERS, LEVEL, SURFACES, TIDE } from '../../src/levels/level02/harbour.config';
import { lifeboat } from '../../src/levels/level02/look/lifeboat';
import { available, newQuest, pointsOf, promptOf, useSpot, type Quest } from '../../src/levels/level02/quest/quest';
import { isSave } from '../../src/levels/level02/quest/save';
import { useQuest } from '../../src/levels/level02/quest/store';
import { BOAT_LINES, PROMPTS } from '../../src/levels/level02/quest/text';
import { harbourClock } from '../../src/levels/level02/store';

const freed = (n: number) => PEOPLE.slice(0, n).map((p) => p.id);
const quest = (n: number, more: Partial<Quest> = {}): Quest => ({ ...newQuest(), bottles: ['b1'], lantern: true, office: true, beacon: true, freed: freed(n), ...more });

describe('the ten people', () => {
  it('are ten, each with a name of their own, and no two dressed alike in one place', () => {
    expect(PEOPLE).toHaveLength(10);
    expect(new Set(PEOPLE.map((p) => p.id)).size).toBe(10);
    for (const g of GROUPS) {
      expect(g.people.length).toBeGreaterThanOrEqual(2);
      expect(g.people.length).toBeLessThanOrEqual(SLOTS.length);
      expect(new Set(g.people.map((p) => p.outfit)).size).toBe(g.people.length);
    }
  });
  it('walk on dry, level ground in every place, and no two places share any', () => {
    for (const { zone: z, stir } of GROUPS) {
      for (let x = z.x0; x <= z.x1; x += 0.5) for (let at = z.z0; at <= z.z1; at += 0.5) expect(groundAt(SURFACES, x, at, 3)).toBe(LEVEL.harbour);
      for (const o of GROUPS) if (o.stir !== stir) expect(stir.x1 <= o.stir.x0 || o.stir.x1 <= stir.x0 || stir.z1 <= o.stir.z0 || o.stir.z1 <= stir.z0).toBe(true);
    }
    GROUPS.forEach((g, i) => expect(groupAt(g.pin)).toBe(i));
  });
  it('are counted on the map until they are free', () => {
    expect(toFree([]).map((g) => g.count)).toEqual([3, 2, 2, 3]);
    expect(toFree(freed(4)).map((g) => g.count)).toEqual([0, 1, 2, 3]);
  });
  it('left behind, they sink back and come again', () => {
    const walls = { between: () => false, walk: (p: { x: number; z: number }, s: { x: number; z: number }) => ({ x: p.x + s.x, z: p.z + s.z }), ground: () => 1.2, pace: () => 1 };
    const s = { x: 0, z: 12, yaw: 0, y: 1.2, lantern: true, active: true, busy: false };
    let st = newStreet();
    const run = (seconds: number, at: typeof s) => { for (let t = 0; t < seconds; t += 1 / 60) st = stepStreet(st, at, 1 / 60, walls).street; };
    run(STREET.first + 1.6, s);
    expect(st.people.some(stands)).toBe(true);
    run(STREET.lost - 0.2, { ...s, x: -50 });
    expect(st.people.some(stands)).toBe(true);
    run(0.4 + STREET.rise, { ...s, x: -50 });
    expect(quiet(st)).toBe(true);
    run(STREET.first + 1.6, s);
    expect(st.people.some(stands)).toBe(true);
  });
});

describe('buying the boat', () => {
  it('seven of the ten are enough, six are not, and the points are spent', () => {
    expect(useSpot(quest(6), 'boat')).toMatchObject({ q: { boat: false }, notice: BOAT_LINES.short(600) });
    const { q, checkpoint } = useSpot(quest(7), 'boat');
    expect(q).toMatchObject({ boat: true, sailed: false });
    expect(checkpoint).toBe('C2');
    expect(pointsOf(q)).toBe(0);
    expect(pointsOf({ ...q, freed: freed(10) })).toBe(300);
  });
  it('without the paraffin it stays where it is, and says why', () => {
    const used = useSpot(quest(7, { boat: true }), 'boat');
    expect(used).toMatchObject({ q: { sailed: false }, notice: BOAT_LINES.fuel });
    expect(used.sails).toBeUndefined();
  });
  it('with the paraffin it sails, once', () => {
    const { q, sails } = useSpot(quest(7, { boat: true, paraffin: true }), 'boat');
    expect(sails).toBe(true);
    expect(available(q, 'boat', { drained: false })).toBe(false);
  });
  it('can still be bought with the paraffin in hand, and is saved where that is; too poor, he is sent to the causeway', () => {
    expect(useSpot(quest(8, { paraffin: true }), 'boat')).toMatchObject({ q: { boat: true }, checkpoint: 'C3' });
    expect(useSpot(quest(3, { paraffin: true }), 'boat').notice).toBe(BOAT_LINES.never(300));
  });
  it('is not for sale before the beacon is lit, and its prompt says what it does', () => {
    expect(available(quest(0, { beacon: false }), 'boat', { drained: false })).toBe(false);
    expect(promptOf(quest(7), 'boat')).toBe(PROMPTS.boat);
    expect(promptOf(quest(7, { boat: true }), 'boat')).toBe(PROMPTS.sail);
  });
  it('old saves are good, and one with a boat nobody paid for is not', () => {
    const save = (q: object) => ({ version: 1, deaths: 0, checkpoint: { id: 'C2', played: 0, health: 100, q, pool: { shut: false, level: -0.4, drain: 0 } } });
    const { boat: _b, sailed: _s, ...old } = quest(3);
    expect(isSave(save(old))).toBe(true);
    expect(isSave(save(quest(7, { boat: true })))).toBe(true);
    expect(isSave(save(quest(6, { boat: true })))).toBe(false);
    expect(isSave(save(quest(7, { sailed: true })))).toBe(false);
    expect(isSave(save({ ...quest(7), boat: 1 }))).toBe(false);
  });
});

describe('the crossing', () => {
  it('floats over deep water the whole way, even at low tide, clear of everything solid', () => {
    for (let run = 0; run <= DISTANCE; run += 0.5) {
      const p = poseAt(run);
      for (const z of [-BOAT.length / 2, -1.8, 0, 1.8, BOAT.length / 2])
        for (const x of Math.abs(z) > 2 ? [0] : [-BOAT.beam / 2, BOAT.beam / 2]) {
          const at = aboard(p, x, z);
          expect(TIDE.lowLevel - groundAt(SURFACES, at.x, at.z, 0.5)!, `${at.x},${at.z}`).toBeGreaterThan(1);
          const clear = moveWithCollision(at, { x: 0, z: 0 }, 0.05, COLLIDERS, BOUNDS);
          expect(Math.hypot(clear.x - at.x, clear.z - at.z), `${at.x},${at.z}`).toBeLessThan(0.01);
        }
    }
  });
  it('starts and stops gently, never goes back, and never turns sharply', () => {
    let [was, yaw] = [0, poseAt(0).yaw];
    expect(yaw).toBeCloseTo(0, 1);
    for (let t = 0; t <= BOAT.cross + 1e-9; t += 0.1) {
      const run = runAt(t);
      expect(run).toBeGreaterThanOrEqual(was);
      expect((run - was) / 0.1).toBeLessThan(7);
      const now = poseAt(run).yaw;
      expect(Math.abs(now - yaw) / 0.1).toBeLessThan(0.9);
      [was, yaw] = [run, now];
    }
    expect(runAt(0.1)).toBeLessThan(0.05);
    expect(runAt(BOAT.cross)).toBeCloseTo(DISTANCE, 5);
    expect(poseAt(DISTANCE).x).toBeCloseTo(COURSE.at(-1)!.x, 5);
    expect(poseAt(DISTANCE).z).toBeCloseTo(COURSE.at(-1)!.z, 5);
  });
  it('takes him from the quay to the jetty at low and at high tide, and sets him down on it, free to walk', () => {
    for (const played of [20, 180]) {
      harbourClock.played = played;
      Object.assign(body, { x: MOORING.x, z: MOORING.z + 0.6, ground: LEVEL.harbour, y: 0, yaw: 0.4 });
      useQuest.setState({ q: quest(7, { boat: true, paraffin: true, sailed: true }) });
      resetBoat();
      boards(body);
      let t = 0;
      let last = { x: body.x, z: body.z, ground: body.ground };
      while (tickBoat(1 / 60)) {
        t += 1 / 60;
        expect(Math.hypot(body.x - last.x, body.z - last.z, body.ground - last.ground)).toBeLessThan(0.15);
        last = { x: body.x, z: body.z, ground: body.ground };
        if (liveBoat.v?.phase === 'sail') {
          const eye = body.ground + PLAYER.eyeHeight - boatNow().y;
          expect(eye).toBeCloseTo(BOAT.seat.y, 5);
        }
        expect(t).toBeLessThan(40);
      }
      expect(t).toBeCloseTo(BOAT.board + BOAT.cross + BOAT.land, 0);
      expect(body.ground).toBeCloseTo(LEVEL.island, 1);
      expect(Math.hypot(body.x - LANDING.x, body.z - LANDING.z)).toBeLessThan(0.05);
      const clear = moveWithCollision(body, { x: 0, z: -1 }, PLAYER.radius, COLLIDERS, BOUNDS);
      expect(clear.z).toBeCloseTo(body.z - 1, 2);
    }
  });
});

it('the boat is a light model', () => {
  const material = new MeshStandardMaterial();
  const model = lifeboat(new Proxy({}, { get: () => material }) as never);
  expect(model.triangles).toBeLessThanOrEqual(2000);
  model.dispose();
});

describe('the freed, by the boat', () => {
  const ids = PEOPLE.map((p) => p.id);
  it('each of the ten has a place of their own on the quay, clear of walls, of each other, of the fight and of the way to the boat', () => {
    expect(Object.keys(PLACES).sort()).toEqual([...ids].sort());
    const quay = GROUPS.find((g) => g.id === 'quay')!.zone;
    for (const id of ids) {
      const p = PLACES[id];
      expect(groundAt(SURFACES, p.x, p.z, 3)).toBe(LEVEL.harbour);
      const clear = moveWithCollision(p, { x: 0, z: 0 }, STREET.radius, COLLIDERS, BOUNDS);
      expect(Math.hypot(clear.x - p.x, clear.z - p.z), id).toBeLessThan(0.01);
      for (const o of ids) if (o !== id) expect(Math.hypot(PLACES[o].x - p.x, PLACES[o].z - p.z), `${id} ${o}`).toBeGreaterThan(1);
      const gap = Math.max(quay.x0 - p.x, p.x - quay.x1, quay.z0 - p.z, p.z - quay.z1);
      expect(gap, id).toBeGreaterThanOrEqual(2 * STREET.radius - 1e-9);
      // Room to walk up to the rope.
      expect(Math.abs(p.x - MOORING.x) > 1.4 + PLAYER.radius + STREET.radius || p.z > -8).toBe(true);
    }
  });
  it('only the freed wait, solid, and only until the lighthouse burns', () => {
    const q = quest(3);
    settleWaiting(q);
    expect(WAITING_COLLIDERS.filter((c) => c.x < 1e3)).toHaveLength(3);
    expect(ids.filter((id) => waits(q, id))).toEqual(ids.slice(0, 3));
    settleWaiting({ ...q, lamp: true });
    expect(WAITING_COLLIDERS.filter((c) => c.x < 1e3)).toHaveLength(0);
  });
});
