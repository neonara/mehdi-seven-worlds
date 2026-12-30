/** The Drowned Choir's rules: light holds them, the dark lets them come, and nothing they do is unfair. */
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { moveWithCollision } from '../../src/core/collision';
import { embraced, heading, isLit, isSeen, marks, newChoir, oneAbove, onStair, slipped, stepChoir, wayBack, type Choir, type Sense, type Walls } from '../../src/levels/level02/choir/brain';
import { BEACH, BEACH_KEEPS, BEACH_ZONE, CHOIR, DRIVEN, GROUND, POSTS, STAIR } from '../../src/levels/level02/choir/choir.config';
import { HUM, humLoops, HUMS } from '../../src/levels/level02/choir/hum';
import { harbourWalls } from '../../src/levels/level02/choir/live';
import { BEACON, BOUNDS, COLLIDERS, HELIX, REFUGES, TOWER } from '../../src/levels/level02/harbour.config';
import { SPOTS } from '../../src/levels/level02/quest/quest';
import { PLAYER } from '../../src/player/player.config';

const NORTH = 0;
const SOUTH = Math.PI;
const open: Walls = { between: () => false, walk: (p, s) => ({ x: p.x + s.x, z: p.z + s.z }), ground: () => 0, pace: () => 1 };
const harbour = harbourWalls;
const QUAY = POSTS.filter((p) => p.group === 'quay');
const only = (...on: string[]) => Object.fromEntries(['beach', 'quay', 'cannery', 'causeway', 'stair'].map((g) => [g, on.includes(g)])) as Sense['active'];
const sense = (patch: Partial<Sense> = {}): Sense => ({ x: 6, z: -20, y: 0, turn: null, yaw: NORTH, lantern: true, beacon: null, active: only('beach', 'quay'), busy: false, roof: false, escape: null, ...patch });
const get = (c: Choir, id: string) => c.members.find((m) => m.id === id)!;
const put = (id: string, x: number, z: number): Choir => ({ ...newChoir(), members: newChoir().members.map((m) => (m.id === id ? { ...m, x, z, awake: true } : { ...m, state: 'gone', left: 999 })) });
/** Runs for `seconds`; the player may move. Stops when one reaches the player. */
function play(c: Choir, s: (t: number) => Sense, seconds: number, walls = open) {
  let reached: string | null = null;
  let t = 0;
  for (; t < seconds && !reached; t += 1 / 60) ({ choir: c, reached } = stepChoir(c, s(t), 1 / 60, walls));
  return { c, reached, t };
}

describe('the lantern', () => {
  it('lights ahead and leaves the back dark', () => {
    const s = sense();
    expect(isLit({ x: 6, z: -25 }, s, open)).toBe(true);
    expect(isLit({ x: 6, z: -15 }, s, open)).toBe(false);
    expect(isLit({ x: 6, z: -28 }, s, open)).toBe(false);
    expect(isLit({ x: 6, z: -25 }, sense({ lantern: false }), open)).toBe(false);
    expect(isLit({ x: 6, z: -25 }, s, { between: () => true })).toBe(false);
  });
  it('reaches every part of the screen, so none is dark in plain view within its reach', () => {
    // 70 degrees upright at 21:9 is the widest view the game is likely to be given.
    const half = Math.atan(Math.tan((70 / 2) * (Math.PI / 180)) * (16 / 9)) * (180 / Math.PI);
    expect(CHOIR.lantern.half).toBeGreaterThan(half);
  });
});

describe('light holds them', () => {
  it('one in the light does not move at all, however long', () => {
    const c = put('pier', 6, -26);
    expect(get(play(c, () => sense(), 20).c, 'pier')).toMatchObject({ x: 6, z: -26, walking: false, lit: true });
  });
  it('close by, the lantern drives one under after a moment, and not before', () => {
    const c = put('pier', 6, -24);
    expect(get(play(c, () => sense(), DRIVEN.after - 0.1).c, 'pier')).toMatchObject({ state: 'here', x: 6, z: -24 });
    expect(get(play(c, () => sense(), DRIVEN.after + 0.1).c, 'pier').state).toBe('gone');
    // Not while something is being read, and not by the beacon's light alone.
    expect(get(play(c, () => sense({ busy: true }), 5).c, 'pier').state).toBe('here');
    expect(get(play(c, () => sense({ lantern: false, beacon: { x: 6, z: -23 } }), 5).c, 'pier').state).toBe('here');
  });
  it('one behind comes at 3.8 m/s and reaches a player who stands still', () => {
    const { reached, t } = play(put('pier', 6, -14.5), () => sense(), 5);
    expect(reached).toBe('pier');
    expect(t).toBeCloseTo((5.5 - CHOIR.embrace.contact) / CHOIR.speed, 1);
  });
  it('catches someone who walks away, never someone who runs', () => {
    const away = (speed: number) => play(put('wall', 6, -12.5), (t) => sense({ z: -15 - speed * t }), 2.2).reached;
    expect(away(PLAYER.walkSpeed)).toBeNull();
    expect(play(put('wall', 6, -13.9), (t) => sense({ z: -15 - PLAYER.walkSpeed * t }), 4).reached).toBe('wall');
    expect(away(PLAYER.sprintSpeed)).toBeNull();
  });
  it('never comes into the light of the beacon', () => {
    const c: Choir = { ...put('pier', 6, -20) };
    const after = play(c, () => sense({ x: BEACON.x, z: BEACON.z + 1.2, yaw: NORTH, beacon: BEACON, active: only('beach') }), 10);
    expect(after.reached).toBeNull();
    expect(get(after.c, 'pier').state).toBe('gone');
  });
});

describe('fairness', () => {
  it.each([['reading, the map, deep water', { busy: true }], ['under a roof', { roof: true }], ['before the lantern and the office', { active: only('beach') }], ['still in the street', { x: 6, z: 5 }]])('nothing comes while %s', (_, patch) => {
    const s = sense({ yaw: NORTH, ...(patch as Partial<Sense>) });
    const after = play(newChoir(), () => s, 10);
    expect(after.reached).toBeNull();
    for (const q of QUAY) expect(get(after.c, q.id)).toMatchObject({ x: q.x, z: q.z });
  });
  it('an embrace takes that one away for 45 s and calms the other for 8', () => {
    let c = embraced(put('pier', 6, -19), 'pier');
    expect(c.calm).toBe(CHOIR.every);
    c = { ...c, members: c.members.map((m) => (m.id === 'wall' ? { ...m, x: 6, z: -16, state: 'here', left: 0 } : m)) };
    const during = play(c, () => sense(), 7.8);
    expect(during.reached).toBeNull();
    expect(Math.hypot(get(during.c, 'wall').x - 6, get(during.c, 'wall').z + 20)).toBeCloseTo(CHOIR.wait, 1);
    expect(play(during.c, () => sense(), 1).reached).toBe('wall');
    // Gone for its time, and then only where it is not seen and not near.
    const far = sense({ x: 6, z: -12.2, yaw: SOUTH });
    expect(get(play(embraced(put('pier', 6, -19), 'pier'), () => far, 44).c, 'pier').state).toBe('gone');
    expect(get(play(embraced(put('pier', 6, -19), 'pier'), () => far, 46).c, 'pier').state).toBe('here');
    expect(get(play(embraced(put('pier', 6, -19), 'pier'), () => sense({ x: 6, z: -12.2 }), 46).c, 'pier').state).toBe('gone');
    expect(get(play(embraced(put('pier', 6, -19), 'pier'), () => sense({ x: 6, z: -20, yaw: SOUTH }), 46).c, 'pier').state).toBe('gone');
  });
  it('a dodge buys a moment', () => {
    const c = slipped(put('pier', 6, -19.3));
    expect(play(c, () => sense(), CHOIR.slipped - 0.1).reached).toBeNull();
  });
  it('the way back leads off the pier, then along the quay', () => {
    expect(wayBack({ x: 6, z: -25 }).z).toBeGreaterThan(0.99);
    expect(wayBack({ x: 4, z: -12 }).x).toBeGreaterThan(0.9);
  });
  it('warns on the side it is on, and not about one that is held', () => {
    expect(marks(put('pier', 6, -16), sense())).toEqual({ left: false, right: false, behind: true });
    expect(marks(put('pier', 7.4, -19.9), sense())).toMatchObject({ right: true, left: false });
    expect(marks(put('pier', 4.6, -19.9), sense())).toMatchObject({ right: false, left: true });
    const held = play(put('pier', 6, -24), () => sense(), 0.1).c;
    expect(marks(held, sense())).toEqual({ left: false, right: false, behind: false });
  });
});

describe('the one on the beach', () => {
  it('comes nearer only when nobody looks, and never near', () => {
    const watching = sense({ x: -1, z: -10, yaw: 0.2, active: only('beach'), lantern: false });
    expect(isSeen(BEACH, watching, open)).toBe(true);
    expect(get(play(newChoir(), () => watching, 10).c, 'beach')).toMatchObject({ x: BEACH.x, z: BEACH.z });
    const away = play(newChoir(), () => ({ ...watching, yaw: SOUTH }), 10);
    expect(get(away.c, 'beach').z).toBeGreaterThan(BEACH.z + 5);
    expect(away.reached).toBeNull();
  });
  it('keeps its distance and stays on the flats wherever the player goes', () => {
    for (const [x, z] of [[-1, -30], [-9, -30], [-12, -45], [6, -30], [-1, -60], [0, 40]]) {
      const { c, reached } = play(newChoir(), () => sense({ x, z, yaw: SOUTH, active: only('beach') }), 15);
      const m = get(c, 'beach');
      expect(reached).toBeNull();
      expect(m.x).toBeGreaterThanOrEqual(BEACH_ZONE.x0);
      expect(m.x).toBeLessThanOrEqual(BEACH_ZONE.x1);
      expect(m.z).toBeGreaterThanOrEqual(BEACH_ZONE.z0);
      expect(m.z).toBeLessThanOrEqual(BEACH_ZONE.z1);
      const before = Math.hypot(BEACH.x - x, BEACH.z - z);
      expect(Math.hypot(m.x - x, m.z - z)).toBeGreaterThanOrEqual(Math.min(before, BEACH_KEEPS) - 0.01);
    }
  });
});

describe('the quay as it is built', () => {
  it('they stand on open ground, clear of everything that is used', () => {
    for (const q of POSTS.filter((p) => p.turn === undefined)) {
      const free = moveWithCollision(q, { x: 0, z: 0 }, CHOIR.radius, COLLIDERS, BOUNDS);
      expect(Math.hypot(free.x - q.x, free.z - q.z), q.id).toBeLessThan(0.001);
      for (const s of SPOTS) if (Math.abs(s.level - 1.2) < 1) expect(Math.hypot(s.x - q.x, s.z - q.z), `${q.id} ${s.id}`).toBeGreaterThan(2.5);
    }
  });
  it('the pier is always wide enough to pass one', () => {
    // Between the parapets' inner faces, on the wider side of a body anywhere across it.
    expect((8 - 4 - 0.3 - CHOIR.radius * 2) / 2).toBeGreaterThan(PLAYER.radius * 2);
  });
  it('one by the wall finds its way round onto the pier, inside its bounds', () => {
    const { c, reached } = play({ ...newChoir(), members: newChoir().members.map((m) => (m.id === 'pier' ? { ...m, state: 'gone', left: 999 } : m)) }, () => sense({ y: 1.2, z: -28 }), 12, harbour);
    expect(reached).toBe('wall');
    const m = get(c, 'wall');
    expect(m.z).toBeGreaterThan(GROUND.quay.zone.z0);
    expect(heading({ x: 2.4, z: -12.6 }, { x: 6, z: -28 })).toEqual({ x: 6, z: -12.6 });
  });
  it('facing them and walking backwards brings a player to the beacon untouched', () => {
    // Past the one on the pier at arm's length with eyes on it, then backwards with both in the light.
    let c = newChoir(harbour.ground);
    let p = { x: 7.3, z: -20 };
    let hit: string | null = null;
    for (let i = 0; i < 60 * 12 && !hit; i++) {
      p = moveWithCollision(p, { x: 0, z: -PLAYER.walkSpeed / 60 }, PLAYER.radius, COLLIDERS, BOUNDS);
      const m = get(c, 'pier');
      const yaw = p.z > m.z - 0.6 ? Math.atan2(-(m.x - p.x), -(m.z - p.z)) : SOUTH;
      ({ choir: c, reached: hit } = stepChoir(c, sense({ ...p, y: 1.2, yaw }), 1 / 60, harbour));
      if (p.z < BEACON.z + 1.5) break;
    }
    expect(hit).toBeNull();
    expect(p.z).toBeLessThan(BEACON.z + 1.6);
  });
});

describe('the causeway', () => {
  const active = only('causeway', 'stair');
  /** Crosses from the harbour to the island; the way is chosen by `how`. Counts the embraces, as the game deals them. */
  function cross(speed: number, look: (t: number) => number, lane: (z: number) => number = () => -1) {
    let c = newChoir(harbour.ground);
    let p = { x: lane(-21), z: -21 };
    let hits = 0;
    let under = 0;
    let t = 0;
    for (; t < 60 && p.z > -70; t += 1 / 60) {
      under = Math.max(0, under - 1 / 60);
      if (under === 0) p = moveWithCollision(p, { x: (lane(p.z) - p.x) * 0.05, z: -speed / 60 }, PLAYER.radius, COLLIDERS, BOUNDS);
      const { choir, reached } = stepChoir(c, sense({ ...p, y: -0.1, yaw: look(t), active, busy: under > 0 }), 1 / 60, harbour);
      c = choir;
      if (reached) {
        c = embraced(c, reached);
        hits++;
        under = CHOIR.embrace.under;
        p = { x: p.x, z: p.z + CHOIR.embrace.back };
      }
    }
    return { hits, t };
  }
  it('is dangerous to walk blindly, and never deadly from full health', () => {
    const { hits, t } = cross(PLAYER.walkSpeed, () => NORTH);
    expect(hits).toBeGreaterThanOrEqual(1);
    expect(hits * CHOIR.embrace.damage).toBeLessThan(100);
    // Well inside the hundred seconds of low water.
    expect(t).toBeLessThan(45);
  });
  it('running straight on costs one at most, and running round them nothing', () => {
    expect(cross(PLAYER.sprintSpeed, () => NORTH).hits).toBeLessThanOrEqual(1);
    expect(cross(PLAYER.sprintSpeed, () => NORTH, (z) => (z > -38 ? -0.5 : -2.4)).hits).toBe(0);
  });
  it('looking round as you go costs less than never looking', () => {
    const round = (t: number) => (t % 2.2 < 1.1 ? NORTH : SOUTH);
    expect(cross(PLAYER.walkSpeed, round).hits).toBeLessThanOrEqual(cross(PLAYER.walkSpeed, () => NORTH).hits);
  });
  it('nobody is taken from a refuge post', () => {
    for (const z of REFUGES) {
      const { c, reached } = play(newChoir(harbour.ground), () => sense({ x: 2.3, z, y: 2, yaw: NORTH, active }), 30, harbour);
      expect(reached).toBeNull();
      for (const m of c.members.filter((m) => m.group === 'causeway')) expect(m.x).toBeLessThanOrEqual(GROUND.causeway.zone.x1);
    }
  });
  it('water slows them, and they are quiet until the paraffin is found', () => {
    const slow: Walls = { ...open, pace: () => 0.6 };
    const from = put('near', -1, -36);
    const time = (w: Walls) => play(from, () => sense({ x: -1, z: -42, active }), 9, w).t;
    expect(time(slow)).toBeGreaterThan(time(open) * 1.5);
    expect(play(newChoir(), () => sense({ x: -1, z: -40 }), 5).c.members.filter((m) => m.group === 'causeway' && m.state === 'here')).toEqual([]);
  });
});

describe('the lighthouse stair', () => {
  const TURN = Math.PI * 2;
  const active = only('causeway', 'stair');
  const at = (turn: number, r = 1.3, up = true): Partial<Sense> => {
    const p = onStair(turn, r);
    // Facing along the steps: upward is the way the angle grows.
    const a = HELIX.start + turn;
    const [x, z] = up ? [Math.cos(a), -Math.sin(a)] : [-Math.cos(a), Math.sin(a)];
    return { ...p, turn, yaw: Math.atan2(-x, -z), roof: true, active };
  };
  it('there is room to pass one that stands against the wall', () => {
    expect(TOWER.radius - TOWER.wall - 0.05 - TOWER.column).toBeGreaterThan(CHOIR.radius * 2 + PLAYER.radius * 2);
    expect(STAIR.wall - CHOIR.radius - TOWER.column).toBeGreaterThan(PLAYER.radius * 2);
  });
  it('the lantern holds the one above from below, and the column and the turns between hide it', () => {
    const above = onStair(2.3 * TURN, STAIR.wall);
    const body = (turn: number) => ({ ...above, turn });
    expect(isLit(body(2.3 * TURN), sense(at(2.1 * TURN)), open)).toBe(true);
    expect(isLit(body(2.3 * TURN), sense(at(2.1 * TURN, 1.3, false)), open)).toBe(false);
    expect(isLit(body(2.3 * TURN), sense(at(1.8 * TURN)), open)).toBe(false);
    // Straight overhead is not in sight.
    expect(isSeen(body(2.3 * TURN), sense(at(1.3 * TURN)), open)).toBe(false);
    expect(isSeen(body(2.3 * TURN), sense({ x: 0, z: -90 }), open)).toBe(false);
  });
  /** Turned toward the one above while it is near: past it, that is walking backward up the steps. */
  const light = (c: Choir, turn: number): Partial<Sense> => {
    const m = get(c, 'above');
    const p = onStair(turn, 1.3);
    return m.state === 'here' && Math.abs(m.turn! - turn) < 2.2 ? { yaw: Math.atan2(p.x - m.x, p.z - m.z) } : {};
  };
  function climbUp(speed: number, hold = false) {
    let c = newChoir(harbour.ground);
    let turn = 0;
    let hits = 0;
    let under = 0;
    const by: string[] = [];
    let below = false;
    let t = 0;
    for (; t < 90 && turn < 3.45 * TURN; t += 1 / 60) {
      under = Math.max(0, under - 1 / 60);
      if (under === 0) turn += speed / 60 / Math.hypot(1.3, HELIX.rise / TURN);
      const { choir, reached } = stepChoir(c, sense({ ...at(turn), ...(hold && light(c, turn)), busy: under > 0 }), 1 / 60, harbour);
      c = choir;
      const b = get(c, 'below');
      if (b.state === 'here') below = true;
      if (turn < STAIR.passed - 0.01 && t > 0.1 && !below) expect(b.state).toBe('gone');
      for (const m of c.members.filter((m) => m.group === 'stair' && m.state === 'here')) {
        expect(m.turn!).toBeGreaterThanOrEqual(STAIR.from - 1e-6);
        expect(m.turn!).toBeLessThanOrEqual(STAIR.to + 1e-6);
      }
      if (reached) {
        by.push(reached);
        c = embraced(c, reached);
        hits++;
        under = CHOIR.embrace.under;
        turn = Math.max(0.05, turn - CHOIR.embrace.back / 1.3);
      }
    }
    return { hits, by, below, t, turn };
  }
  it('one is met above, one rises below, and the climb can always be finished', () => {
    const blind = climbUp(PLAYER.walkSpeed);
    expect(blind.turn).toBeGreaterThan(3.4 * TURN);
    expect(blind.below).toBe(true);
    // A retry starts with at least half health: two embraces still leave some.
    expect(blind.hits).toBeGreaterThanOrEqual(1);
    expect(blind.hits).toBeLessThanOrEqual(2);
  });
  it('keeping the light on the one above gets anyone past it unharmed, at any pace', () => {
    for (const v of [PLAYER.crouchSpeed, PLAYER.walkSpeed, PLAYER.sprintSpeed]) expect(climbUp(v, true).hits).toBe(0);
  });
  it('someone who dawdles is caught from below', () => expect(climbUp(PLAYER.crouchSpeed).by).toContain('below'));
  it('the help line shows once the climb has begun, until the one above is passed or gone', () => {
    const on = (turn: number | null) => sense({ active, turn });
    const c = newChoir();
    const above = get(c, 'above').turn!;
    expect(oneAbove(c, on(null))).toBe(false);
    expect(oneAbove(c, on(0))).toBe(false);
    // Well before it can stir, so there is time to read it.
    expect(oneAbove(c, on(STAIR.told + 0.01))).toBe(true);
    expect((above - STAIR.told) * STAIR.middle).toBeGreaterThan(STAIR.near + 3.2 * 3);
    expect(oneAbove(c, on(above - 0.1))).toBe(true);
    expect(oneAbove(c, on(above + 0.1))).toBe(false);
    get(c, 'above').state = 'gone';
    expect(oneAbove(c, on(above - 0.1))).toBe(false);
  });

  it('nothing comes into the lamp room, or to someone at the foot of the stair', () => {
    const { c, reached } = play(newChoir(harbour.ground), () => sense({ x: 1.5, z: -95, y: 12, roof: true, active }), 20, harbour);
    expect(reached).toBeNull();
    expect(get(c, 'above').turn).toBeCloseTo(2.3 * TURN);
    expect(play(newChoir(harbour.ground), () => sense(at(0.02)), 20, harbour).reached).toBeNull();
  });
});

describe('the hum', () => {
  const hear = (id: string, x: number, z: number, ear = {}) => humLoops(put(id, x, z).members, { x: 6, z: -20, yaw: NORTH, roof: false, ...ear });
  it('each hums its own note from where it stands, and one that is gone is silent', () => {
    const all = humLoops(newChoir().members, { x: 6, z: -20, yaw: NORTH, roof: false });
    expect(new Set(Object.values(all).map((l) => l.id)).size).toBe(3);
    // No two are the very same voice.
    expect(new Set(Object.values(all).map((l) => `${l.id} ${l.rate}`)).size).toBe(POSTS.length);
    const one = hear('pier', 6, -24);
    expect(Object.keys(one)).toEqual(['hum-pier']);
    expect(one['hum-pier'].position).toMatchObject({ x: 6, z: -24 });
  });
  it('is clear ahead, muffled behind, and dull indoors', () => {
    const tone = (z: number, ear = {}) => hear('pier', 6, z, ear)['hum-pier'].lowpass!;
    expect(tone(-24)).toBe(HUM.front);
    expect(tone(-16)).toBe(HUM.behind);
    expect(tone(-16, { yaw: SOUTH })).toBe(HUM.front);
    expect(hear('pier', 6, -24, { roof: true })['hum-pier'].volume).toBeLessThan(0.5);
  });
  it('the notes are on disk', () => {
    for (const h of Object.values(HUMS)) expect(readFileSync(`public/${h.files[0].url.replace(/^\//, '')}`).length).toBeGreaterThan(50_000);
  });
});

it('the models are there, whole, and within the approved size', async () => {
  const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync('public/assets/characters/choir.glb')));
  const meshes = doc.getRoot().listMeshes();
  expect(meshes.map((m) => m.getName()).sort()).toEqual(['cap', 'coat', 'dress'].flatMap((o) => ['left', 'right', 'stand'].map((s) => `${o}-${s}`)));
  for (const m of meshes) {
    const [p] = m.listPrimitives();
    expect(p.getIndices()!.getCount() / 3, m.getName()).toBeLessThanOrEqual(5000);
    const pos = p.getAttribute('POSITION')!;
    const lo = pos.getMin([]);
    const hi = pos.getMax([]);
    expect(hi[1] - lo[1]).toBeGreaterThan(1.5);
    expect(hi[1] - lo[1]).toBeLessThan(1.85);
    expect(Math.abs(lo[1])).toBeLessThan(0.05);
  }
});
