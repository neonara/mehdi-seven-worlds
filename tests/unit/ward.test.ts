import { describe, expect, it } from 'vitest';
import { moveWithCollision, segmentHitsBox, type Collider, type Vec2 } from '../../src/core/collision';
import { newArsenal } from '../../src/core/combat/arsenal';
import { newScore } from '../../src/core/combat/score';
import { createNavigator, waypointPath } from '../../src/core/navigator';
import { isClear } from '../../src/core/navgrid';
import { carries, heard } from '../../src/levels/level03/noise';
import { hurtMatron, lightMatron, newMatron, stepMatron, type Matron, type MatronSenses } from '../../src/levels/level03/matron';
import { hurtOrderly, newOrderly, stepOrderly, type Eyes } from '../../src/levels/level03/orderly';
import { newSuture, stepSuture } from '../../src/levels/level03/suture';
import { available, bandages, CHECKPOINTS, CODE, isOpen, nearestSpot, newQuest, objectiveIndex, REACH, spotOf, SPOTS, tryCode, useSpot, type Quest } from '../../src/levels/level03/quest/quest';
import { isSave, type Save } from '../../src/levels/level03/quest/save';
import { OBJECTIVES } from '../../src/levels/level03/quest/text';
import * as W from '../../src/levels/level03/ward.config';
import type { Ground } from '../../src/levels/level03/walker';

const DT = 1 / 60;
const FREE: Ground = { move: (p, d) => ({ x: p.x + d.x, z: p.z + d.z }), path: (_, to) => [to] };
const solids = (...shut: W.DoorId[]): Collider[] => [...W.WALL_BOXES, ...W.FURNITURE_BOXES, ...shut.map(W.doorBox)];
const nav = (...shut: W.DoorId[]) => createNavigator({ bounds: W.BOUNDS, radius: 0.35, waypoints: W.WAYPOINTS, colliders: solids(...shut), now: () => 0 });
const real = (colliders: Collider[], radius = 0.35): Ground => {
  const n = createNavigator({ bounds: W.BOUNDS, radius, waypoints: W.WAYPOINTS, colliders, now: () => 0 });
  return { move: (p, d, r) => moveWithCollision(p, d, r, colliders, W.BOUNDS), path: (a, b) => n.path(a, b) };
};
const stands = (p: Vec2, r: number, c: Collider[]) => {
  const at = moveWithCollision(p, { x: 0, z: 0 }, r, c, W.BOUNDS);
  return Math.hypot(at.x - p.x, at.z - p.z) < 0.01;
};
const PLAY = (q: Quest, ...ids: string[]) => ids.reduce((s, id) => useSpot(s, id).q, q);
const charted = () => PLAY({ ...newQuest(), entered: true }, 'register', 'keys', 'chart1', 'chart2', 'chart3');

describe('the map', () => {
  it('lets the player reach every spot with the doors open, and use it from there', () => {
    const n = nav();
    for (const spot of SPOTS) {
      const from = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [1, 1.5].map((r) => ({ x: spot.x + r * Math.sin((i * Math.PI) / 4), z: spot.z + r * Math.cos((i * Math.PI) / 4) })));
      const good = from.filter((p) => stands(p, 0.35, solids()) && !W.WALL_BOXES.some((w) => segmentHitsBox(p, spot, w)) && n.path(W.SPAWN, p));
      expect(good.length, spot.id).toBeGreaterThan(0);
    }
  });
  it('keeps each stage shut until its door opens', () => {
    const to = (p: Vec2, ...shut: W.DoorId[]) => nav(...shut).path(W.SPAWN, p);
    expect(to({ x: 0, z: 10 }, 'ward')).toBeNull();
    expect(to({ x: -14, z: 25 }, 'ward')).not.toBeNull();
    expect(to(CHECKPOINTS.C4, 'shutter')).toBeNull();
    expect(to(CHECKPOINTS.C3, 'shutter', 'theatre', 'linen')).not.toBeNull();
    expect(to({ x: 0, z: -30 }, 'theatre')).toBeNull();
    expect(to({ x: -18, z: 0 }, 'linen')).toBeNull();
  });
  it('still gets the staff round when a slow phone falls back to the waypoints', () => {
    const c = [...solids(), ...W.SAFE_DOORS];
    const way = (a: Vec2, b: Vec2, r: number) => waypointPath(a, b, W.WAYPOINTS, (p, q) => isClear(p, q, r, c, W.BOUNDS));
    for (const o of W.ORDERLIES) expect(way(o.route[0], o.route[1], W.ORDERLY.radius), o.id).not.toBeNull();
    for (const route of [W.MATRON_ROUTE, W.THEATRE_ROUTE]) route.forEach((p, i) => expect(way(p, route[(i + 1) % route.length], W.MATRON.radius), JSON.stringify(p)).not.toBeNull());
    for (const l of W.LAMPS) for (const p of W.THEATRE_ROUTE) expect(way(p, l, W.MATRON.radius), l.id).not.toBeNull();
  });
  it('starts nobody inside anything', () => {
    const c = solids();
    for (const p of [W.SPAWN, ...Object.values(CHECKPOINTS)]) expect(stands(p, 0.35, c), JSON.stringify(p)).toBe(true);
    for (const o of W.ORDERLIES) for (const p of o.route) expect(stands(p, W.ORDERLY.radius, c), o.id).toBe(true);
    for (const p of [...Object.values(W.MATRON_START), ...W.MATRON_ROUTE, ...W.THEATRE_ROUTE]) expect(stands(p, W.MATRON.radius, c), JSON.stringify(p)).toBe(true);
    for (const id of ['C2', 'C5'] as const) expect(W.isSafe(CHECKPOINTS[id])).toBe(true);
  });
  it('puts each lamp switch outside its own light, and each tray inside it', () => {
    for (const l of W.LAMPS) {
      const tray = W.TRAYS.find((t) => t.id === l.tray)!;
      expect(Math.hypot(l.x - l.switch.x, l.z - l.switch.z)).toBeGreaterThan(W.LAMP.radius + W.MATRON.reach * 0.5);
      expect(Math.hypot(l.x - tray.x, l.z - tray.z)).toBeLessThan(W.LAMP.radius - 0.6);
    }
  });
});

describe('sound', () => {
  const wall: W.Box = { kind: 'box', x: 5, z: 0, width: 0.3, depth: 10, rotation: 0 };
  it('fades with distance and is muffled by a wall', () => {
    expect(carries({ x: 0, z: 0, loud: 10 }, { x: 9, z: 0 }, [])).toBe(true);
    expect(carries({ x: 0, z: 0, loud: 10 }, { x: 11, z: 0 }, [])).toBe(false);
    expect(carries({ x: 0, z: 0, loud: 10 }, { x: 9, z: 0 }, [wall])).toBe(false);
  });
  it('is heard by what is left of it, so a falling tray covers a footstep', () => {
    const tray = { x: 8, z: 0, loud: W.TRAY.loud };
    expect(heard([{ x: 1, z: 0, loud: W.NOISE.walk }, tray], { x: 0, z: 0 }, [])).toBe(tray);
  });
});

describe('objectives', () => {
  it('goes through all ten in order, none done for you', () => {
    let q = newQuest();
    const seen = [objectiveIndex(q)];
    const next = (n: Quest) => { q = n; seen.push(objectiveIndex(q)); };
    next({ ...q, entered: true });
    next(PLAY(q, 'register'));
    next(PLAY(q, 'keys'));
    next(PLAY(q, 'chart1', 'chart2', 'chart3'));
    next(tryCode(q, CODE).q);
    next(PLAY(q, 'generator'));
    next(PLAY(q, 'room7'));
    next({ ...q, scrub: true });
    next({ ...q, boss: true });
    next(PLAY(q, 'fragment'));
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, null]);
    expect(OBJECTIVES).toHaveLength(10);
  });
  it('refuses every shortcut', () => {
    expect(tryCode(newQuest(), CODE).ok).toBe(false);
    expect(tryCode(charted(), '147').ok).toBe(false);
    expect(useSpot(newQuest(), 'generator').q.power).toBe(false);
    expect(useSpot(newQuest(), 'fragment').q.ended).toBe(false);
    expect(available(newQuest(), spotOf('fragment'))).toBe(false);
    expect((['ward', 'shutter', 'theatre', 'linen'] as const).some((d) => isOpen(newQuest(), d))).toBe(false);
  });
  it('gives each collectible once', () => {
    const q = PLAY(newQuest(), 'band-1', 'band-1', 'heal-lodge', 'heal-lodge', 'chart1', 'chart1');
    expect([q.bands.length, bandages(q), q.charts.length]).toEqual([1, 1, 1]);
  });
  it('offers what is ahead and in reach, not what is behind or through a wall', () => {
    const p = { x: 0, z: 24.4 };
    expect(nearestSpot(newQuest(), p, 0, [], () => true)?.id).toBe('register');
    expect(nearestSpot(newQuest(), p, Math.PI, [], () => true)).toBeNull();
    expect(nearestSpot(newQuest(), p, 0, [], () => false)).toBeNull();
    expect(REACH).toBeLessThan(3);
  });
});

describe('saves', () => {
  const save = (q: Quest): Save => ({ version: 1, deaths: 1, checkpoint: { id: 'C2', health: 80, q, arsenal: newArsenal(), score: newScore(), dead: ['o-day'] } });
  it('survives a round trip', () => {
    const s = save(PLAY(charted(), 'band-2'));
    const back = JSON.parse(JSON.stringify(s));
    expect(isSave(back)).toBe(true);
    expect(back).toEqual(s);
  });
  it('rejects the damaged, the foreign and the impossible', () => {
    expect(isSave(null)).toBe(false);
    expect(isSave({ version: 1, deaths: 0 })).toBe(false);
    expect(isSave(save({ ...newQuest(), fragment: true }))).toBe(false);
    expect(isSave(save({ ...newQuest(), healsUsed: 2 }))).toBe(false);
    expect(isSave(save({ ...newQuest(), bands: ['band-1', 'band-1'] }))).toBe(false);
    expect(isSave({ ...save(newQuest()), checkpoint: { ...save(newQuest()).checkpoint, id: 'toString' } })).toBe(false);
  });
});

describe('an orderly', () => {
  const eyes = (e: Partial<Eyes> = {}): Eyes => ({ player: { x: 0, z: -40 }, clear: true, torch: false, crouched: false, noise: null, ...e });
  const go = (o: ReturnType<typeof newOrderly>, e: Eyes, seconds: number, g = FREE) => {
    const events: string[] = [];
    let blows = 0;
    for (let i = 0; i < seconds * 60; i++) {
      const s = stepOrderly(o, e, DT, g);
      o = s.orderly;
      events.push(...s.events);
      if (s.blow) blows++;
    }
    return { o, events, blows };
  };
  const at = () => newOrderly('o', [{ x: 0, z: 0 }, { x: 0, z: -5 }]);
  it('walks its round and turns back', () => {
    const out = go(at(), eyes({ clear: false }), 8);
    expect(out.o.leg).toBe(0);
    expect(out.o.state).toMatch(/patrol|search/);
  });
  it('needs a moment to notice, then chases, warns before it swings, and hits', () => {
    const e = eyes({ player: { x: 0, z: -4 } });
    expect(go(at(), e, 0.2).events).not.toContain('noticed');
    const out = go(at(), e, 5);
    expect(out.events.slice(0, 3)).toEqual(['noticed', 'windup', 'strike']);
    expect(out.blows).toBeGreaterThan(0);
  });
  it('sees less in the dark than with the torch on, and nothing behind it', () => {
    const p = { x: 0, z: -11.5 };
    const still = () => ({ ...at(), route: [{ x: 0, z: 0 }], leg: 0 });
    expect(go(still(), eyes({ player: p }), 0.8).events).not.toContain('noticed');
    expect(go(still(), eyes({ player: p, torch: true }), 0.8).events).toContain('noticed');
    expect(go(still(), eyes({ player: { x: 0, z: 4 } }), 0.6).events).not.toContain('noticed');
  });
  it('goes to a sound, looks round, then goes back to its round', () => {
    const o = go(at(), eyes({ clear: false, noise: { x: 6, z: 0, loud: 20 } }), 0.1).o;
    expect(o.state).toBe('investigate');
    const later = go(o, eyes({ clear: false }), 5);
    expect(Math.hypot(later.o.x - 6, later.o.z)).toBeLessThan(1.2);
    expect(go(later.o, eyes({ clear: false }), 6).o.state).toBe('patrol');
  });
  it('never hits through a wall', () => {
    const near = { ...at(), state: 'windup' as const };
    expect(go(near, eyes({ player: { x: 0, z: -1 }, clear: false }), 1).blows).toBe(0);
  });
  it('staggers when hurt and dies once', () => {
    const a = hurtOrderly(at(), 30, { x: 0, z: 1 });
    expect(a.orderly.state).toBe('stagger');
    const b = hurtOrderly(a.orderly, 500, { x: 0, z: 1 });
    expect(b.events).toContain('died');
    expect(hurtOrderly(b.orderly, 500, { x: 0, z: 1 }).events).toEqual([]);
  });
  it('gets round every one of its beats in the real building without sticking', () => {
    const g = real([...solids(), ...W.SAFE_DOORS]);
    for (const post of W.ORDERLIES) {
      let o = newOrderly(post.id, post.route);
      const reached = new Set<number>();
      for (let i = 0; i < 90 * 60; i++) {
        o = stepOrderly(o, eyes({ clear: false }), DT, g).orderly;
        post.route.forEach((p, n) => Math.hypot(o.x - p.x, o.z - p.z) < 0.7 && reached.add(n));
      }
      expect(reached.size, post.id).toBe(post.route.length);
    }
  });
});

describe('a suture', () => {
  it('waits, bites, and goes home', () => {
    let s = newSuture('s', { x: 0, z: 0 });
    for (let i = 0; i < 60; i++) s = stepSuture(s, { x: 0, z: -9 }, true, DT, FREE.move).suture;
    expect(s.bug.state).toBe('idle');
    let bites = 0;
    let home = false;
    for (let i = 0; i < 6 * 60; i++) {
      const out = stepSuture(s, { x: 0, z: -3 }, true, DT, FREE.move);
      if (out.blow) bites++;
      if (bites && !home) home = Math.hypot(out.suture.bug.x, out.suture.bug.z) < 0.3;
      s = out.suture;
    }
    expect(bites).toBeGreaterThan(0);
    expect(home).toBe(true);
  });
});

describe('the Matron', () => {
  const quiet: MatronSenses = { player: { x: 3, z: 0 }, clear: true, noise: null };
  const run = (m: Matron, s: MatronSenses, seconds: number, g = FREE) => {
    const events: string[] = [];
    const blows: number[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      const out = stepMatron(m, s, DT, g);
      m = out.matron;
      events.push(...out.events);
      if (out.blow) blows.push(out.blow.damage);
    }
    return { m, events, blows };
  };
  const boss = (patch: Partial<Matron> = {}) => ({ ...newMatron({ x: 0, z: 0 }, [{ x: 0, z: 0 }], true), ...patch });
  it('does not know a silent player is there, three metres away in plain view', () => {
    expect(run(boss(), quiet, 6).events).toEqual([]);
  });
  it('goes to the sound and not to the player', () => {
    const m = run(boss(), { ...quiet, player: { x: 0, z: 9 }, noise: { x: -8, z: 0, loud: 24 } }, 4).m;
    expect(m.x).toBeLessThan(-6);
  });
  it('strikes what touches her, after a warning', () => {
    const out = run(boss(), { ...quiet, player: { x: 0.8, z: 0 } }, 1.4);
    expect(out.events.slice(0, 2)).toEqual(['windup', 'strike']);
    expect(out.blows).toEqual([W.MATRON.damage]);
  });
  it('takes nothing unless she is open, and nothing at all in the wards', () => {
    expect(hurtMatron(boss(), 70, true, quiet.player).matron.health).toBe(W.MATRON.health);
    const ward = newMatron({ x: 0, z: 0 }, W.MATRON_ROUTE, false);
    expect(lightMatron(ward).events).toEqual([]);
    expect(hurtMatron(ward, 70, true, quiet.player).matron).toMatchObject({ health: W.MATRON.health, state: 'stagger' });
    const lit = lightMatron(boss()).matron;
    expect(hurtMatron(lit, 70, true, quiet.player).matron.health).toBe(W.MATRON.health - 70);
  });
  it('has three phases that no single blow can skip', () => {
    let m = lightMatron(boss()).matron;
    m = hurtMatron(m, 9999, true, quiet.player).matron;
    expect(m).toMatchObject({ phase: 2, health: 600, state: 'break' });
    expect(hurtMatron(m, 9999, true, quiet.player).events).toEqual([]);
    m = run(m, quiet, 3).m;
    m = hurtMatron(lightMatron(m).matron, 9999, true, quiet.player).matron;
    expect(m).toMatchObject({ phase: 3, health: 300 });
    expect(lightMatron({ ...m, state: 'listen' }).events).toEqual([]);
    const dead = hurtMatron({ ...m, state: 'open' }, 9999, true, quiet.player);
    expect(dead.events).toContain('died');
    expect(hurtMatron(dead.matron, 1, false, quiet.player).events).toEqual([]);
  });
  it('screams in phase two: the ring hits once in the open and not behind a pillar', () => {
    const m = boss({ phase: 2, health: 600, scream: 0.1 });
    const open = run(m, { ...quiet, player: { x: 6, z: 0 } }, 4);
    expect(open.events).toContain('scream');
    expect(open.blows).toEqual([W.MATRON.scream.damage]);
    expect(run(m, { ...quiet, player: { x: 6, z: 0 }, clear: false }, 4).blows).toEqual([]);
  });
  it('charges in phase three, and is open only when she meets a wall', () => {
    const g: Ground = { ...FREE, move: (p, d) => ({ x: Math.min(8, p.x + d.x), z: p.z + d.z }) };
    const m = boss({ phase: 3, health: 300, yaw: -Math.PI / 2 });
    let aimed = run(m, { ...quiet, player: { x: 7, z: 0 } }, 1);
    // Stepped aside after she has set her line.
    const out = run(aimed.m, { ...quiet, player: { x: 7, z: 4 } }, 1.2, g);
    expect(out.events).toEqual(['charge', 'crash', 'open']);
    expect(out.blows).toEqual([]);
    aimed = run(aimed.m, { ...quiet, player: { x: 7, z: 0 } }, 1.2, g);
    expect(aimed.blows).toEqual([W.MATRON.charge.damage]);
  });
  it('can be led under every lamp by its tray, in the real theatre', () => {
    const g = real([...solids(), ...W.SAFE_DOORS], W.MATRON.radius);
    for (const lamp of W.LAMPS) {
      const tray = W.TRAYS.find((t) => t.id === lamp.tray)!;
      let m = newMatron(W.MATRON_START.theatre, W.THEATRE_ROUTE, true);
      let caught = false;
      for (let i = 0; i < 9 * 60 && !caught; i++) {
        m = stepMatron(m, { player: lamp.switch, clear: true, noise: i === 0 ? { ...tray, loud: W.TRAY.loud } : null }, DT, g).matron;
        caught = Math.hypot(m.x - lamp.x, m.z - lamp.z) <= W.LAMP.radius;
      }
      expect(caught, lamp.id).toBe(true);
    }
  });
});
