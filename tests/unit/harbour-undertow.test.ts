/** The Undertow's rules (undertow/brain.ts), its place in the quest and the save, and its model. Fought here on the real yard. */
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { moveWithCollision } from '../../src/core/collision';
import { blocksAt, type Banded } from '../../src/core/terrain';
import { BOUNDS, COLLIDERS, LEVEL, PYLONS, TOWER } from '../../src/levels/level02/harbour.config';
import { available, CHECKPOINTS, faced, newQuest, objectiveIndex, objectiveLine, objectiveStates, spotOf, type Quest } from '../../src/levels/level02/quest/quest';
import { isSave } from '../../src/levels/level02/quest/save';
import { canTake, hintFor, inYard, isOn, lampSet, lampTaken, lightOn, marks, newFight, partOf, postFor, stepFight, type Fight, type Sense } from '../../src/levels/level02/undertow/brain';
import { yardWalk } from '../../src/levels/level02/undertow/live';
import { beamAt, drawnUnder, figureAt, lastGone, planClosing, WATCHERS } from '../../src/levels/level02/undertow/closing';
import { BEAM, CLOSING as C, inBeam, UNDERTOW as U, YARD } from '../../src/levels/level02/undertow/undertow.config';
import { PLAYER } from '../../src/player/player.config';
import { COMBAT } from '../../src/core/combat/config';

const sense = (o: Partial<Sense> = {}): Sense => ({ x: 0, z: -88, air: 0, lamp: true, roof: false, busy: false, ...o });
const seeded = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const up = (o: Partial<Fight> = {}): Fight => ({ ...newFight(), state: 'up', next: 99, x: 0, z: -80, ...o });
function play(f: Fight, s: (t: number) => Sense, seconds: number, rnd = seeded(1)) {
  const blows: number[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const r = stepFight(f, s(t), 1 / 60, yardWalk, rnd);
    f = r.f;
    if (r.hurt) blows.push(r.hurt);
  }
  return { f, blows };
}

describe('when it comes', () => {
  it('waits for the lamp, and for the player to step out into the yard', () => {
    expect(play(newFight(), () => sense({ lamp: false }), 5).f.state).toBe('waiting');
    expect(play(newFight(), () => sense({ roof: true }), 5).f.state).toBe('waiting');
    expect(play(newFight(), () => sense({ z: -60 }), 5).f.state).toBe('waiting');
    const { f } = play(newFight(), () => sense(), 0.5);
    expect(f.state).toBe('rising');
    expect(isOn(f)).toBe(true);
    expect(inBeam(U.from.x, U.from.z, U.radius)).toBe(false);
  });
  it('waits while the map is open, and leaves whoever leaves the yard alone', () => {
    const f = up({ attack: { kind: 'sweep', left: 0.2, x: 0, z: -80 } });
    expect(play(f, () => sense({ z: -81.5, busy: true }), 5)).toEqual({ f, blows: [] });
    const gone = play(f, () => sense({ z: -70 }), 20);
    expect(gone.f.state).toBe('below');
    expect(gone.blows).toEqual([]);
    // Back in the yard, it is back.
    expect(play(gone.f, () => sense(), 3.5).f.state).toBe('up');
  });
  it('is over for good once it has no lamps left', () => {
    expect(newFight(U.lamps - 1).state).toBe('waiting');
    expect(newFight(U.lamps).state).toBe('over');
    expect(play(newFight(U.lamps), () => sense(), 5).f.state).toBe('over');
  });
});

describe('light holds it', () => {
  const mid = { x: TOWER.x + Math.cos(BEAM.angle) * 14, z: TOWER.z + Math.sin(BEAM.angle) * 14 };
  it('the strip lies in the yard, clear of the door and of where it first comes up', () => {
    for (const side of [-1, 0, 1]) for (const r of [6, 14, 22]) {
      const a = BEAM.angle + side * BEAM.half * 0.95;
      const p = { x: TOWER.x + Math.cos(a) * r, z: TOWER.z + Math.sin(a) * r };
      expect(inYard(p)).toBe(true);
      expect(inBeam(p.x, p.z)).toBe(true);
    }
    expect(inBeam(TOWER.x, TOWER.z + TOWER.radius + 1)).toBe(false);
  });
  it('is held for as long as it should be, harmless, and then goes under and comes up in the dark', () => {
    let f = up({ ...mid, next: 0 });
    let held = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      const r = stepFight(f, sense({ x: mid.x + 1.5, z: mid.z }), 1 / 60, yardWalk, seeded(3));
      if (r.f.state === 'held') {
        held += 1 / 60;
        expect(r.hurt).toBe(0);
        expect([r.f.x, r.f.z]).toEqual([mid.x, mid.z]);
      }
      if (r.f.state === 'rising') break;
      f = r.f;
    }
    expect(held).toBeCloseTo(U.held[0], 1);
    for (let i = 0; i < 60; i++) {
      const rnd = seeded(i);
      const s = sense({ x: YARD.x0 + 2 + rnd() * 46, z: YARD.z0 + 2 + rnd() * 30 });
      const { f: b } = play({ ...f, state: 'below', left: 0 }, () => s, 0.02, rnd);
      expect(b.state).toBe('rising');
      expect(inBeam(b.x, b.z, 0.5)).toBe(false);
      expect(inYard(b)).toBe(true);
      expect(yardWalk(b, { x: 0, z: 0 }).x).toBeCloseTo(b.x, 2);
    }
  });
  it('a lamp is taken from close by, facing it, and only while it is held', () => {
    const f = up({ ...mid, state: 'held', left: 3 });
    const at = (d: number, yaw: number) => ({ x: mid.x, z: mid.z + d, yaw });
    expect(canTake(f, at(1.6, 0))).toBe(true);
    expect(canTake(f, at(1.6, Math.PI))).toBe(false);
    expect(canTake(f, at(U.reach + 0.1, 0))).toBe(false);
    expect(canTake({ ...f, state: 'up' }, at(1.6, 0))).toBe(false);
    // Its body does not keep the player out of reach.
    expect(U.radius + PLAYER.radius).toBeLessThan(U.reach - 0.3);
    const once = lampTaken(f);
    expect(once).toMatchObject({ taken: 1, state: 'sinking' });
    expect(lampTaken(once)).toBe(once);
    // It rests longer between two parts, and after the last lamp it does not come back.
    expect(play(once, () => sense(), U.sink + U.below + 0.1).f.state).toBe('rising');
    expect(play(lampTaken({ ...f, taken: 1 }), () => sense(), U.sink + U.below + 0.1).f.state).toBe('below');
    const last = lampTaken({ ...f, taken: 5 });
    expect(last).toMatchObject({ state: 'drawn', left: C.total, taken: 6, wave: null });
    expect(postFor(last, { x: PYLONS[0].x + 1.2, z: PYLONS[0].z, yaw: Math.PI / 2 })).toBeNull();
    const end = play(last, () => sense(), C.total + 0.1);
    expect([end.f.state, end.blows]).toEqual(['over', []]);
    // The map stops the scene, as it does the fight.
    expect(play(last, () => sense({ busy: true }), 5).f.left).toBe(C.total);
  });
});

describe('part two: the beam turns', () => {
  it('goes round once in twelve seconds, the same whatever the player does, and holds it for less', () => {
    const { f } = play(newFight(2), () => sense({ roof: true }), BEAM.turn);
    expect(Math.sin(f.beam - BEAM.angle)).toBeCloseTo(0, 1);
    expect(play(newFight(2), () => sense({ roof: true }), BEAM.turn / 2).f.beam).not.toBeCloseTo(f.beam, 0);
    expect(play(newFight(0), () => sense({ roof: true }), 3).f.beam).toBe(BEAM.angle);
    // It stands ahead of the beam, is caught as that comes by, and is let go.
    const at = { x: TOWER.x + 12, z: TOWER.z };
    let g = up({ ...at, taken: 2, beam: -0.6 });
    let held = 0;
    for (let t = 0; t < 6; t += 1 / 60) {
      g = stepFight(g, sense({ x: at.x + 1.5, z: at.z }), 1 / 60, yardWalk, seeded(2)).f;
      if (g.state === 'held') held += 1 / 60;
    }
    expect(held).toBeCloseTo(U.held[1], 1);
  });
});

describe('part three: the dark, and the posts', () => {
  const [post] = PYLONS;
  const by = { x: post.x + 1.2, z: post.z, yaw: Math.PI / 2 };
  const f = up({ taken: 4, x: post.x - 2, z: post.z - 9 });
  it('the great lamp holds nothing now; a lamp is set on a dark post, facing it, in this part only', () => {
    expect(lightOn(f, { x: TOWER.x + Math.cos(f.beam) * 10, z: TOWER.z + Math.sin(f.beam) * 10 })).toBeNull();
    expect(postFor(f, by)).toBe(0);
    expect(postFor(f, { ...by, yaw: -Math.PI / 2 })).toBeNull();
    expect(postFor(f, { ...by, x: post.x + 2 })).toBeNull();
    expect(postFor({ ...f, taken: 3 }, by)).toBeNull();
    const lit = lampSet(f, 0);
    expect(lit.posts).toEqual([true, false, false]);
    expect(postFor(lit, by)).toBeNull();
    expect(lightOn(lit, { x: post.x, z: post.z + U.post.light - 0.1 })).toBe(0);
    // The posts can be reached: none is walled in.
    expect(PLAYER.radius + 0.45).toBeLessThan(U.post.reach - 0.3);
  });
  it('a post holds it once, for three seconds, and goes out, whether a lamp is taken or not', () => {
    let g: Fight = { ...lampSet(lampSet(f, 0), 2), x: post.x, z: post.z - 2 };
    g = stepFight(g, sense(), 1 / 60, yardWalk).f;
    expect(g).toMatchObject({ state: 'held', by: 0, left: U.held[2] });
    expect(lampTaken(g)).toMatchObject({ taken: 5, by: null, posts: [false, false, true] });
    const { f: gone } = play(g, () => sense(), U.held[2] + 0.1);
    expect(gone).toMatchObject({ state: 'sinking', by: null, posts: [false, false, true] });
    expect(postFor(gone, by)).toBe(0);
  });
});

describe('its attacks', () => {
  const sweep = up({ attack: { kind: 'sweep', left: U.sweep.tell, x: 0, z: 0 } });
  const near = { z: -80 - 2.5 };
  it('each warns for at least 0.6 s, and hurts someone who does nothing', () => {
    expect(Math.min(U.sweep.tell, U.grasp.tell)).toBeGreaterThanOrEqual(0.6);
    expect(U.wave.tell).toBeGreaterThanOrEqual(0.6);
    expect(play({ ...sweep, yaw: Math.PI }, () => sense(near), 1.2).blows).toEqual([15]);
    const grasp = up({ attack: { kind: 'grasp', left: U.grasp.tell, x: 0, z: -88 } });
    expect(play(grasp, () => sense(), 1).blows).toEqual([20]);
  });
  it('the sweep is jumped, stepped back from, or is behind it', () => {
    const f = { ...sweep, yaw: Math.PI };
    expect(play(f, () => sense({ ...near, air: 0.5 }), 1.2).blows).toEqual([]);
    expect(play(f, () => sense({ z: -80 - U.sweep.reach - 0.1 }), 1.2).blows).toEqual([]);
    expect(play({ ...sweep, yaw: 0 }, () => sense(near), 1.2).blows).toEqual([]);
  });
  it('walking on is enough to be out of the hands', () => {
    const f = up({ attack: { kind: 'grasp', left: U.grasp.tell, x: 0, z: -88 } });
    expect(play(f, (t) => sense({ x: PLAYER.walkSpeed * t }), 1).blows).toEqual([]);
  });
  it('the wave runs out over the yard once, and is jumped as it arrives, outrun or sat out behind the tower', () => {
    const f = up({ taken: 2, beam: 0, z: -82, attack: { kind: 'wave', left: U.wave.tell, x: 0, z: -88 } });
    const arrives = U.wave.tell + (6 - 0.5) / U.wave.speed;
    expect(play(f, () => sense(), 4).blows).toEqual([25]);
    expect(play(f, () => sense(), arrives - 0.1).blows).toEqual([]);
    expect(play(f, (t) => sense({ air: Math.abs(t - arrives) < 0.2 ? 0.5 : 0 }), 4).blows).toEqual([]);
    expect(play(f, () => sense({ x: 20 }), 4).blows).toEqual([]);
    expect(play({ ...f, z: -90 }, () => sense({ z: -101 }), 4).blows).toEqual([]);
    // Never in the first part.
    let g = up({ next: 0 });
    for (let i = 0; i < 3000; i++) {
      g = stepFight(g, sense({ x: 0, z: -84 }), 1 / 60, yardWalk, () => 0).f;
      expect(g.attack?.kind).not.toBe('wave');
      if (!g.attack) g = up({ next: 0 });
    }
  });
  it('one that comes from out of sight is marked, one in view is not', () => {
    const f = up({ attack: { kind: 'grasp', left: 0.5, x: 0, z: -88 } });
    // It is to the south; yaw 0 looks north.
    expect(marks(f, { x: 0, z: -88, yaw: 0 })).toEqual({ left: false, right: false, behind: true });
    expect(marks(f, { x: 0, z: -88, yaw: Math.PI })).toEqual({ left: false, right: false, behind: false });
    expect(marks(f, { x: 0, z: -88, yaw: Math.PI / 2 }).left).toBe(true);
    expect(marks(f, { x: 0, z: -88, yaw: -Math.PI / 2 }).right).toBe(true);
    expect(marks(up(), { x: 0, z: -88, yaw: 0 }).behind).toBe(false);
  });
});

describe('the fight, on the real yard', () => {
  const walls = COLLIDERS.filter((c) => blocksAt(c as Banded, LEVEL.island));
  type How = 'light' | 'stands' | 'wanders';
  const past = (from: { x: number; z: number }, over: { x: number; z: number }, by: number) => {
    const a = Math.atan2(over.z - from.z, over.x - from.x);
    return { x: Math.min(23, Math.max(-23, over.x + Math.cos(a) * by)), z: Math.min(-79, Math.max(-109, over.z + Math.sin(a) * by)) };
  };
  /** One part from its checkpoint, or all of them. `care`: the share of attacks it answers. */
  function fight(how: How, care: number, seed: number, { from = 0, to: until = from + U.perPart, limit = 120 }: { from?: number; to?: number; limit?: number } = {}) {
    const rnd = seeded(seed);
    let f = newFight(from);
    let p = { x: 0, z: -91.5 };
    let health: number = COMBAT.maxHealth;
    let hold = 0;
    let seen: Fight['attack'] = null;
    let answers = false;
    let goal = { x: 0, z: -85 };
    let t = 0;
    for (; t < limit && health > 0 && f.taken < until; t += 1 / 60) {
      const beam = { x: TOWER.x + Math.cos(BEAM.angle) * 12, z: TOWER.z + Math.sin(BEAM.angle) * 12 };
      const far = Math.hypot(f.x - p.x, f.z - p.z);
      let to: { x: number; z: number } | null = null;
      if (how === 'light') {
        const post = PYLONS[f.posts.indexOf(true)];
        if (f.state === 'held') to = far > 1.5 ? f : null;
        else if (partOf(f.taken) === 0) to = f.state === 'up' ? past(f, beam, 6) : beam;
        // Near it, but not under its hands, until the beam comes round.
        else if (partOf(f.taken) === 1) to = f.state !== 'up' ? { x: 0, z: -84 } : far > 4.2 ? f : far < 3 ? past(f, p, 3) : null;
        else if (post) to = past(f.state === 'up' ? f : { x: post.x * 2, z: post.z }, post, 3);
        else {
          const near = PYLONS.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
          to = Math.hypot(near.x - p.x, near.z - p.z) > 1.3 ? near : null;
        }
        if (f.attack?.kind === 'grasp' && answers) to = past(f.attack, p, 3);
      } else if (how === 'wanders') {
        if (Math.hypot(goal.x - p.x, goal.z - p.z) < 1) goal = { x: YARD.x0 + 2 + rnd() * 46, z: YARD.z0 + 2 + rnd() * 30 };
        to = goal;
      }
      if (f.attack && !seen) answers = rnd() < care;
      seen = f.attack;
      const rings = f.wave ? Math.hypot(f.wave.x - p.x, f.wave.z - p.z) - f.wave.r : 99;
      const air = answers && ((f.attack?.kind === 'sweep' && f.attack.left < 0.15) || Math.abs(rings) < 1) ? 0.6 : 0;
      const was = p;
      if (to) {
        const [dx, dz] = [to.x - p.x, to.z - p.z];
        const d = Math.hypot(dx, dz);
        if (d > 0.3) p = moveWithCollision(p, { x: (dx / d) * (5 / 60), z: (dz / d) * (5 / 60) }, PLAYER.radius, walls, BOUNDS);
      }
      const r = stepFight(f, sense({ ...p, air }), 1 / 60, yardWalk, rnd);
      f = r.f;
      health -= r.hurt;
      if (r.hurt) hold = 0;
      if (how !== 'light') continue;
      const facing = (o: { x: number; z: number }) => ({ ...p, yaw: Math.atan2(p.x - o.x, p.z - o.z) });
      const post = PYLONS.map((o) => postFor(f, facing(o))).find((i) => i !== null);
      if (canTake(f, facing(f))) {
        hold += 1 / 60;
        if (hold >= U.take) [f, hold] = [lampTaken(f), 0];
        if (hold === 0 && f.taken % U.perPart === 0) health = Math.max(health, U.mercy);
      } else if (post !== undefined && !f.posts.some(Boolean) && Math.hypot(p.x - was.x, p.z - was.z) < 0.005) {
        hold += 1 / 60;
        if (hold >= U.post.set) [f, hold] = [lampSet(f, post), 0];
      } else hold = 0;
    }
    return { won: f.taken >= until, health, t };
  }
  const many = (how: How, care: number, runs = 40, o = {}) => Array.from({ length: runs }, (_, i) => fight(how, care, i + 1, o));
  const share = (r: { won: boolean }[]) => r.filter((x) => x.won).length / r.length;
  for (const part of [0, 1, 2]) {
    it(`part ${part + 1} is won with light by most who have understood it, without a bandage, and is no walkover`, () => {
      const careful = many('light', 0.8, 40, { from: part * 2 });
      const careless = many('light', 0.3, 40, { from: part * 2 });
      if (process.env.SHOW) console.log(part + 1, share(careful), share(careless), Math.round(careful.reduce((n, r) => n + r.t, 0) / 40), Math.round(careful.reduce((n, r) => n + r.health, 0) / 40));
      expect(share(careful)).toBeGreaterThan(0.75);
      expect(careful.filter((x) => x.health < COMBAT.maxHealth).length).toBeGreaterThan(5);
      expect(share(careless)).toBeGreaterThan(0.25);
    });
    it(`part ${part + 1} is not won by standing still or by running about, and standing still is not safe`, () => {
      const o = { from: part * 2, limit: 100 };
      const stood = many('stands', 0, 8, o);
      expect(share(stood)).toBe(0);
      expect(stood.every((x) => x.health <= 0)).toBe(true);
      expect(share(many('wanders', 0.5, 8, o))).toBe(0);
    });
  }
  it('all three parts can be won in one go', () => {
    const all = many('light', 0.95, 20, { to: U.lamps, limit: 300 });
    if (process.env.SHOW) console.log('all', share(all), Math.round(all.reduce((n, r) => n + r.t, 0) / 20));
    expect(share(all)).toBeGreaterThan(0.3);
  });
  it('never leaves the yard or stands in a wall', () => {
    const rnd = seeded(9);
    let f = newFight();
    let s = sense();
    for (let i = 0; i < 60 * 90; i++) {
      if (i % 200 === 0) s = sense({ x: YARD.x0 + 1 + rnd() * 48, z: YARD.z0 + 1 + rnd() * 32 });
      f = stepFight(f, s, 1 / 60, yardWalk, rnd).f;
      expect(inYard(f)).toBe(true);
      expect(Math.hypot(f.x - TOWER.x, f.z - TOWER.z)).toBeGreaterThan(TOWER.radius);
      for (const o of PYLONS) expect(Math.hypot(f.x - o.x, f.z - o.z)).toBeGreaterThan(0.45);
    }
  });
});

describe('the closing scene', () => {
  const solid = COLLIDERS.filter((c) => blocksAt(c as Banded, LEVEL.island));
  const walk = (from: { x: number; z: number }, step: { x: number; z: number }) => moveWithCollision(from, step, PLAYER.radius, solid, BOUNDS);
  // Wherever a post can hold it, with the player at any side of it.
  const cases = PYLONS.flatMap((p) => [0, 1, 2, 3, 4, 5].flatMap((i) => [1.4, 2.8].flatMap((r) => [0, 1.6, 3.2, 4.8].map((b) => {
    const at = walk({ x: p.x + r * Math.cos(i * 1.05), z: p.z + r * Math.sin(i * 1.05) }, { x: 0, z: 0 });
    return { at, me: walk({ x: at.x + 1.6 * Math.cos(b), z: at.z + 1.6 * Math.sin(b) }, { x: 0, z: 0 }) };
  }))));
  it('the player is moved only where they could walk, and nobody stands on them or in a wall', () => {
    let back = 0;
    for (const { at, me } of cases) {
      const p = planClosing(at, me, walk, false);
      expect(inYard(p.spot)).toBe(true);
      const free = walk(p.spot, { x: 0, z: 0 });
      expect(Math.hypot(free.x - p.spot.x, free.z - p.spot.z)).toBeLessThan(0.05);
      if (p.spot !== me) back++;
      for (const q of [...p.far, ...p.ring, ...p.goal]) {
        expect(inYard(q)).toBe(true);
        expect(Math.hypot(q.x - TOWER.x, q.z - TOWER.z)).toBeGreaterThan(TOWER.radius + 0.3);
        for (const o of PYLONS) expect(Math.hypot(q.x - o.x, q.z - o.z)).toBeGreaterThan(0.7);
      }
      for (const q of p.ring) expect(Math.hypot(q.x - p.spot.x, q.z - p.spot.z)).toBeGreaterThan(0.7);
    }
    expect(back / cases.length).toBeGreaterThan(0.95);
  });
  it('they stand round it while it is drawn under, then go into the light one by one, all before it ends', () => {
    expect(C.total).toBeGreaterThanOrEqual(19);
    expect(C.total).toBeLessThanOrEqual(21);
    expect(lastGone).toBeLessThan(C.total);
    const p = planClosing(cases[5].at, cases[5].me, walk, false);
    expect([drawnUnder(C.round), drawnUnder(C.lamp)]).toEqual([0, 1]);
    expect(figureAt(p, 0, 0)).toBeNull();
    const gone = WATCHERS.map((_, i) => {
      const round = figureAt(p, i, C.round + 0.1)!;
      expect(round).toMatchObject({ shown: 1, walking: false });
      expect(Math.hypot(round.x - p.ring[i].x, round.z - p.ring[i].z)).toBeLessThan(1e-6);
      expect(inBeam(p.ring[i].x, p.ring[i].z, 0, p.beam)).toBe(false);
      expect(inBeam(p.goal[i].x, p.goal[i].z, 0, p.beam)).toBe(true);
      let t = C.leave;
      while (figureAt(p, i, t)!.shown > 0) t += 0.05;
      return t;
    });
    expect([...gone].sort((a, b) => a - b)).toEqual(gone);
    for (let i = 1; i < gone.length; i++) expect(gone[i] - gone[i - 1]).toBeGreaterThan(0.4);
    // The beam rests on them all that time, and its turn never jumps.
    expect(beamAt(p, C.leave)).toBeCloseTo(p.beam);
    expect(beamAt(p, lastGone)).toBeCloseTo(p.beam);
    for (let t = 0; t < C.total; t += 1 / 60) expect(Math.abs(beamAt(p, t + 1 / 60) - beamAt(p, t))).toBeLessThan(0.03);
  });
  it('with reduced motion nothing walks, swings or moves the player: they only fade', () => {
    const p = planClosing(cases[5].at, cases[5].me, walk, true);
    expect(p.spot).toBe(cases[5].me);
    for (let t = 0; t < C.total; t += 0.25) {
      expect(beamAt(p, t)).toBe(p.beam);
      const f = figureAt(p, 2, t);
      if (!f) continue;
      expect(f.walking).toBe(false);
      expect(Math.hypot(f.x - p.ring[2].x, f.z - p.ring[2].z)).toBeLessThan(1e-6);
    }
    expect(inBeam(p.ring[2].x, p.ring[2].z, 0, p.beam)).toBe(true);
  });
  it('those who watch stand on the low wall all round the yard', () => {
    for (const w of WATCHERS) expect([w.x === -26, w.x === 26, w.z === -112, w.z === -76].filter(Boolean)).toHaveLength(1);
    // None across the causeway's gate, or the jetty's.
    for (const w of WATCHERS.filter((w) => w.z === -76)) expect(w.x < -23 || (w.x > -17 && w.x < -4) || w.x > 2).toBe(true);
  });
});

describe('the help lines', () => {
  it('one fits each moment of the fight, and none is shown outside it', () => {
    expect(hintFor(newFight())).toBeNull();
    expect(hintFor(up())).toBe('strip');
    expect(hintFor(up({ taken: 2 }))).toBe('beam');
    expect(hintFor(up({ taken: 4 }))).toBe('set');
    expect(hintFor(lampSet(up({ taken: 4 }), 1))).toBe('post');
    for (const taken of [0, 2, 4]) expect(hintFor(up({ taken, state: 'held' }))).toBe('held');
    expect(hintFor(up({ taken: 6, state: 'sinking' }))).toBeNull();
    expect(hintFor(newFight(6))).toBeNull();
  });
});

describe('in the story', () => {
  const at = (q: Partial<Quest>): Quest => ({ ...newQuest(), bottles: ['b1'], lantern: true, office: true, beacon: true, paraffin: true, cottage: true, lamp: true, ...q });
  it('stands between the lamp and the fragment until its last lamp is taken', () => {
    expect(objectiveIndex(at({}))).toBe(7);
    expect(objectiveLine(at({}))).toBe('Face the Undertow and protect the light.');
    expect(objectiveStates(at({}))[7]).toBe('now');
    expect(available(at({ taken: 5 }), 'fragment', { drained: true })).toBe(false);
    const after = at({ taken: U.lamps });
    expect(faced(after)).toBe(true);
    expect(available(after, 'fragment', { drained: true })).toBe(true);
    expect(objectiveIndex(after)).toBe(8);
    expect(objectiveStates(after)[7]).toBe('done');
    expect(spotOf('set')).toMatchObject({ hold: U.post.set, reach: 0, prompt: 'Set the lamp' });
    expect(spotOf('take')).toMatchObject({ hold: U.take, reach: 0, prompt: 'Take the lamp' });
  });
  it('its checkpoint is inside the tower door, clear of every wall, facing out', () => {
    const c = CHECKPOINTS.C5;
    const p = moveWithCollision(c, { x: 0, z: 0 }, PLAYER.radius, COLLIDERS.filter((w) => blocksAt(w as Banded, c.ground)), BOUNDS);
    expect(p.x).toBeCloseTo(c.x, 3);
    expect(p.z).toBeCloseTo(c.z, 3);
    expect(-Math.cos(c.yaw)).toBeCloseTo(1);
  });
  it('older saves still load, and a save with impossible lamps does not', () => {
    const save = (q: object) => ({ version: 1, deaths: 0, checkpoint: { id: 'C5', played: 0, health: 80, q: { ...newQuest(), ...q }, pool: { shut: false, level: 0, drain: 0 } } });
    expect(isSave(save({ taken: 0 }))).toBe(true);
    expect(isSave(save({ taken: undefined }))).toBe(true);
    for (const taken of [-1, 7, 1.5, 'two', null]) expect(isSave(save({ taken })), String(taken)).toBe(taken === null);
  });
});

describe('the model', () => {
  it('has three poses and the arm, within the approved 9,000 triangles with all that hangs on it', async () => {
    const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync('public/assets/characters/undertow.glb')));
    const size = Object.fromEntries(doc.getRoot().listMeshes().map((m) => [m.getName(), m.listPrimitives()[0].getIndices()!.getCount() / 3]));
    expect(Object.keys(size).sort()).toEqual(['arm-stand', 'body-grasp', 'body-stand', 'body-sweep']);
    const { undertowBody } = await import('../../src/levels/level02/undertow/body');
    const { BufferAttribute, BufferGeometry, Group, Mesh, Vector3 } = await import('three');
    const scene = new Group();
    for (const [name, n] of Object.entries(size)) {
      const g = new BufferGeometry();
      for (const [k, c] of [['position', 3], ['uv', 2]] as const) g.setAttribute(k, new BufferAttribute(new Float32Array(n * 3 * c), c));
      scene.add(Object.assign(new Mesh(g), { name }));
    }
    const body = undertowBody(scene, null, { on: { value: 0 }, from: new Vector3() });
    expect(body.triangles + size['arm-stand'] * 2, `${body.triangles}`).toBeLessThanOrEqual(9000);
    expect(body.triangles).toBeGreaterThan(5600);
  });
});
