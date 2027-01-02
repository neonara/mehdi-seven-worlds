/**
 * World 3 played from the courtyard to the fragment with no browser: a bot walks the real building with the player's own
 * speeds and collision, uses the real spots, and fights with the real pipe. It has no shortcuts: every flag comes from play.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useApp } from '../../src/core/appStore';
import { moveWithCollision, type Vec2 } from '../../src/core/collision';
import { yawTo } from '../../src/core/combat/bug';
import { input } from '../../src/core/input';
import { createNavigator } from '../../src/core/navigator';
import { completedWorlds, isUnlocked } from '../../src/core/worlds';
import { carryInto, recordCarry } from '../../src/core/campaign';
import { useArsenal } from '../../src/levels/level01/arsenal';
import { useLoadout } from '../../src/levels/level01/loadout';
import { useSwing } from '../../src/levels/level01/melee';
import { useScore } from '../../src/levels/level01/score';
import { useVitals } from '../../src/player/vitals';
import { body } from '../../src/player/body';
import { stepFight, watchSwing } from '../../src/levels/level03/fight';
import { hitMatron, live, noise, playerColliders, setTray, shutDoors, stepWard, wardEvents } from '../../src/levels/level03/live';
import { spotOf } from '../../src/levels/level03/quest/quest';
import { LINES } from '../../src/levels/level03/quest/text';
import { readSave, SAVE_KEY } from '../../src/levels/level03/quest/save';
import { resumeWard, startWard, useWard } from '../../src/levels/level03/store';
import { BOUNDS, LAMP, LAMPS, LESSON, MATRON, NOISE, ORDERLIES, WAYPOINTS } from '../../src/levels/level03/ward.config';

const DT = 1 / 60;
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
});
watchSwing();

const W = () => useWard.getState();
const health = () => useVitals.getState().v.health;
let god = false;
/** One frame, moving at `speed` toward `to`. */
function frame(to: Vec2 | null = null, speed = 0, crouch = false) {
  const d = to ? Math.hypot(to.x - body.x, to.z - body.z) : 0;
  const v = to && d > 0.01 ? { x: ((to.x - body.x) / d) * speed, z: ((to.z - body.z) / d) * speed } : { x: 0, z: 0 };
  Object.assign(body, { vx: v.x, vz: v.z, crouch: crouch ? 1 : 0, ...moveWithCollision(body, { x: v.x * DT, z: v.z * DT }, 0.35, playerColliders(), BOUNDS) });
  useVitals.getState().tick(DT, speed > 4.2);
  if (god) useVitals.getState().reset(100);
  stepWard(DT);
  stepFight(DT, 1.65, () => 0.5);
}
const wait = (s: number, crouch = true) => { for (let i = 0; i < s * 60; i++) frame(null, 0, crouch); };
function walk(to: Vec2, speed = 3.2, near = 0.3) {
  frame();
  const nav = createNavigator({ bounds: BOUNDS, radius: 0.36, waypoints: WAYPOINTS, colliders: playerColliders() });
  const path = nav.path(body, to);
  if (!path) throw new Error(`no way to ${JSON.stringify(to)}`);
  for (const p of path) for (let i = 0; i < 60 * 60 && Math.hypot(p.x - body.x, p.z - body.z) > (p === path.at(-1) ? near : 0.12); i++) frame(p, speed, speed < 2);
}
/** Walks to where a spot can be used, faces it and presses E, as the prompt allows. */
function use(id: string, speed?: number, press = true) {
  const s = spotOf(id);
  // Doors open on the frame after what opened them.
  frame();
  const nav = createNavigator({ bounds: BOUNDS, radius: 0.36, waypoints: WAYPOINTS, colliders: playerColliders() });
  for (const r of [0.9, 1.3, 1.7]) for (let i = 0; i < 8; i++) {
    const p = { x: s.x + r * Math.sin((i * Math.PI) / 4), z: s.z + r * Math.cos((i * Math.PI) / 4) };
    const at = moveWithCollision(p, { x: 0, z: 0 }, 0.36, playerColliders(), BOUNDS);
    if (Math.hypot(at.x - p.x, at.z - p.z) > 0.01 || !nav.path(body, p)) continue;
    walk(p, speed, 0.12);
    body.yaw = yawTo(body, s);
    frame();
    if (W().target !== id) continue;
    if (press) W().act();
    return;
  }
  throw new Error(`${id} was never offered (target ${W().target})`);
}
const read = (id: string, speed?: number) => { use(id, speed); expect(W().card).not.toBeNull(); W().dismiss(); frame(); };
const begin = () => { startWard(); useApp.getState().setPhase('playing'); W().dismiss(); };

/** Beats on whatever is at `at` with light blows until `done`. */
function beat(at: () => Vec2, done: () => boolean, seconds = 12) {
  for (let i = 0; i < seconds * 60 && !done(); i++) {
    const t = at();
    body.yaw = yawTo(body, t);
    if (i % 5 === 0) input.attack = 'light';
    frame(Math.hypot(t.x - body.x, t.z - body.z) > 1.3 ? t : null, 3.2);
  }
}
const toCharts = () => {
  walk({ x: 0, z: 25 }); read('register'); use('pipe'); use('keys');
  read('chart1'); read('chart2'); read('chart3');
};
const toBoss = () => {
  toCharts(); use('cabinet'); for (const d of '417') W().digit(d);
  use('generator'); read('room7'); walk({ x: 6, z: -22 });
};

beforeEach(() => { store.clear(); god = false; });

describe('World 3 from end to end', () => {
  it('is played through: every objective, three phases, the fragment, and only then World 4', () => {
    god = true;
    store.set('mehdi.worlds', '[1,2]');
    begin();
    expect(shutDoors()).toEqual(['ward', 'shutter', 'theatre', 'linen']);
    toCharts();
    expect(live.glimpsed).toBe(true);
    expect(live.matron?.boss).toBe(false);
    use('cabinet');
    for (const d of '741') W().digit(d);
    expect(W().q.fuse).toBe(false);
    use('cabinet');
    for (const d of '417') W().digit(d);
    expect(W().q.fuse).toBe(true);
    use('generator');
    expect(W().checkpoint?.id).toBe('C3');
    read('room7');
    walk({ x: 6, z: -22 });
    expect(W().q.scrub).toBe(true);
    expect(live.matron).toBeNull();
    walk({ x: 0, z: -29 });
    expect(live.fighting).toBe(true);
    expect(shutDoors()).toContain('theatre');
    expect(isUnlocked(4)).toBe(false);

    // Phases one and two: a tray falls under a lamp, he waits at the switch, and throws it when she is under it.
    let round = 0;
    while (live.matron!.phase < 3 && round < 14) {
      const lamp = LAMPS[round++ % 2];
      use(lamp.tray, 1.6);
      use(lamp.id, 1.6, false);
      for (let i = 0; i < 9 * 60 && live.matron!.state !== 'open'; i++) {
        const m = live.matron!;
        if (Math.hypot(m.x - lamp.x, m.z - lamp.z) < LAMP.radius - 0.4 && live.lamps[lamp.id].cool === 0) { body.yaw = yawTo(body, lamp.switch); frame(); if (W().target === lamp.id) W().act(); }
        frame(null, 0, true);
      }
      const { phase } = live.matron!;
      beat(() => live.matron!, () => live.matron!.phase !== phase || live.matron!.state !== 'open');
    }
    expect(live.matron!.phase).toBe(3);
    expect(live.orderlies.filter((o) => o.id.startsWith('o-boss'))).toHaveLength(2);
    // Phase three: stand with a wall behind, step aside as she commits.
    for (let i = 0; i < 180 * 60 && !W().q.boss; i++) {
      const m = live.matron!;
      if (m.state === 'open') beat(() => live.matron!, () => live.matron!.state !== 'open');
      else if (m.state === 'charge') frame({ x: body.x + Math.cos(m.yaw) * 2, z: body.z - Math.sin(m.yaw) * 2 }, 8.1);
      else frame({ x: 12.5, z: -40 }, 3.2);
    }
    expect(W().q.boss).toBe(true);
    frame();
    expect(shutDoors()).not.toContain('theatre');
    expect(completedWorlds()).toEqual([1, 2]);
    use('fragment');
    expect(W().card).toBe('ending');
    expect(completedWorlds()).toEqual([1, 2, 3]);
    expect(isUnlocked(4)).toBe(true);
    expect(carryInto(4)?.pipe).toBe(true);
    expect(store.has(SAVE_KEY)).toBe(false);
    W().dismiss();
    expect(useApp.getState().phase).toBe('complete');
    expect(useScore.getState().score.total).toBe(2800); // 3 items, 5 objectives, the Matron, the world
  }, 120_000);

  it('saves at each safe place, and gives back exactly what was there', () => {
    god = true;
    begin();
    toCharts();
    walk({ x: -14, z: 25 });
    const kept = W().q;
    const { total } = useScore.getState().score;
    expect(readSave()?.checkpoint).toMatchObject({ id: 'C2', q: kept });
    god = false;
    walk({ x: 0, z: 25 });
    useVitals.getState().reset(1);
    live.orderlies = live.orderlies.map((o) => ({ ...o, x: body.x, z: body.z + 1, yaw: 0, state: 'windup', t: 0 }));
    wait(1.5);
    expect(useApp.getState().phase).toBe('over');
    W().retry();
    expect(useApp.getState().phase).toBe('ready');
    expect([W().q, W().deaths, useScore.getState().score.total]).toEqual([kept, 1, total]);
    // As after closing the page.
    startWardless();
    expect(resumeWard()).toBe(true);
    expect([W().q, W().deaths]).toEqual([kept, 1]);
    expect(health()).toBeGreaterThanOrEqual(60);
  }, 60_000);

  it('puts the fight back to the start after dying in it, with the doors open again', () => {
    god = true;
    begin();
    toBoss();
    walk({ x: 0, z: -29 });
    live.matron = { ...live.matron!, phase: 2, health: 500 };
    god = false;
    useVitals.getState().reset(1);
    live.matron = { ...live.matron!, x: body.x, z: body.z - 1, yaw: Math.PI, state: 'windup', t: 0 };
    wait(1.5);
    expect(useApp.getState().phase).toBe('over');
    W().retry();
    useApp.getState().setPhase('playing');
    wait(0.2);
    expect(shutDoors()).not.toContain('theatre');
    expect(live.matron).toBeNull();
    walk({ x: 0, z: -29 });
    expect(live.matron).toMatchObject({ phase: 1, health: MATRON.health });
  }, 60_000);

  it('is reached on the pipe or the guns the last world handed on', () => {
    recordCarry(2, { pipe: true, handgun: { mag: 12, reserve: 6 }, rifle: null });
    begin();
    expect(W().q.pipe).toBe(true);
    expect(useArsenal.getState().a.handgun).toMatchObject({ owned: true, mag: 12, reserve: 6 });
    useLoadout.getState().choose(1);
    wait(1);
    input.pulled = true;
    frame();
    expect(useArsenal.getState().a.handgun.mag).toBe(11);
  });

  it('shows once, from a distance, what a lamp does to the Matron, as the power comes back', () => {
    const seen: string[] = [];
    const off = wardEvents.on((e) => seen.push(`${e.who}:${e.what}`));
    god = true;
    begin();
    toCharts();
    use('cabinet');
    for (const d of '417') W().digit(d);
    // The plant room's own is still on its round there.
    live.orderlies = live.orderlies.map((o) => (o.id === 'o-plant' ? { ...o, ...ORDERLIES.find((p) => p.id === 'o-plant')!.route[0], state: 'patrol' as const, sure: 0 } : { ...o, state: 'dead' as const }));
    use('generator');
    expect(live.orderlies.some((o) => o.id === 'o-north')).toBe(false);
    god = false;
    useVitals.getState().reset(100);
    seen.length = 0;
    for (let i = 0; i < 12 * 60 && live.matron!.state !== 'flinch'; i++) frame(null, 0, true);
    expect(live.matron).toMatchObject({ state: 'flinch', boss: false });
    expect(Math.hypot(live.matron!.x - LESSON.x, live.matron!.z - LESSON.z)).toBeLessThan(LAMP.radius);
    expect(Math.hypot(live.matron!.x - body.x, live.matron!.z - body.z)).toBeGreaterThan(4);
    expect(live.lamps[LESSON.id].burn).toBeGreaterThan(0);
    expect(seen.filter((x) => x === 'ward:lamp' || x === 'matron:flinch')).toEqual(['ward:lamp', 'matron:flinch']);
    // A blow is felt then, and takes nothing.
    const { health: her } = live.matron!;
    expect(hitMatron(30, false)).toBe(true);
    expect(live.matron).toMatchObject({ state: 'flinch', health: her });
    expect(health()).toBe(100);
    wait(LESSON.flinch - 0.2);
    expect(health()).toBe(100);
    // Only as she runs does the engine bring the others.
    wait(0.4);
    expect(live.orderlies.find((o) => o.id === 'o-north')?.state).toBe('investigate');
    god = true;
    wait(5);
    expect(['flee', 'listen', 'patrol']).toContain(live.matron!.state);
    expect(Math.hypot(live.matron!.x - body.x, live.matron!.z - body.z)).toBeGreaterThan(10);
    wait(20);
    expect(seen.filter((x) => x === 'matron:flinch')).toHaveLength(1);
    // Continued from the save the generator made, it is shown again: he is standing there again.
    W().retry();
    useApp.getState().setPhase('playing');
    wait(12);
    expect(seen.filter((x) => x === 'matron:flinch')).toHaveLength(2);
    off();
  }, 60_000);

  it('walks her past the dispensary once he has the fuse, out of his sight until the doorway', () => {
    begin();
    useWard.setState((w) => ({ q: { ...w.q, entered: true, register: true, keys: true, charts: ['chart1', 'chart2', 'chart3'] } }));
    Object.assign(body, { x: 11.9, z: 12, yaw: -Math.PI / 2, vx: 0, vz: 0 });
    wait(0.5);
    live.orderlies = live.orderlies.map((o) => ({ ...o, state: 'dead' as const }));
    live.matron = { ...live.matron!, x: -12, z: 9, state: 'patrol' };
    useWard.setState((w) => ({ q: { ...w.q, fuse: true } }));
    wait(1);
    expect(live.scares.pass).toBe(false);
    body.yaw = Math.PI / 2;
    frame(null, 0, true);
    expect(live.scares.pass).toBe(true);
    expect(live.scares.glow).toBeGreaterThan(4);
    expect(live.matron!.z).toBeGreaterThan(14);
    let crossed = false;
    for (let i = 0; i < 5 * 60; i++) { frame(null, 0, true); crossed ||= Math.abs(live.matron!.z - 12) < 0.1 && Math.abs(live.matron!.x) < 0.5; }
    expect(crossed).toBe(true);
    expect(live.matron!.z).toBeLessThan(10);
    expect(health()).toBe(100);
  });

  it('says whether there was a card to close, so that the same key is not also a jump', () => {
    begin();
    useWard.setState({ card: 'chart1' });
    expect(W().dismiss()).toBe(true);
    expect(W().card).toBeNull();
    expect(W().dismiss()).toBe(false);
  });

  const nearHer = () => {
    begin();
    useWard.setState((w) => ({ q: { ...w.q, entered: true, register: true, keys: true, charts: ['chart1', 'chart2', 'chart3'] } }));
    Object.assign(body, { x: 1.2, z: 2, yaw: Math.PI, vx: 0, vz: 0 });
    frame(null, 0, true);
    live.orderlies = live.orderlies.map((o) => ({ ...o, state: 'dead' as const }));
    live.matron = { ...live.matron!, x: 0, z: 9, state: 'listen', t: 0 };
    for (let i = 0; i < 20 * 60 && live.matron!.state !== 'lean'; i++) frame(null, 0, true);
    expect(live.matron!.state).toBe('lean');
    expect(Math.hypot(live.matron!.x - body.x, live.matron!.z - body.z)).toBeLessThan(1.8);
  };
  it('brings her to him once when he stands still, and she goes without touching him if he makes no sound', () => {
    nearHer();
    const states = new Set<string>();
    for (let i = 0; i < 9 * 60; i++) { frame(null, 0, true); states.add(live.matron!.state); }
    expect(health()).toBe(100);
    expect([...states].filter((x) => x === 'windup' || x === 'hunt')).toEqual([]);
    expect(Math.hypot(live.matron!.x - body.x, live.matron!.z - body.z)).toBeGreaterThan(4);
    live.matron = { ...live.matron!, x: 0, z: 9, state: 'listen', t: 0 };
    wait(3.4);
    expect(live.matron!.state).not.toBe('approach');
  });
  it('strikes if he makes a sound while she listens over him', () => {
    nearHer();
    noise({ x: body.x, z: body.z, loud: NOISE.walk });
    frame(null, 0, true);
    expect(live.matron!.state).toBe('windup');
    wait(1.5);
    expect(health()).toBe(100 - MATRON.damage);
  });

  it('puts her in the doorway of Room 7 behind him, and she leaves when she has been seen', () => {
    begin();
    useWard.setState((w) => ({ q: { ...w.q, entered: true, register: true, keys: true, charts: ['chart1', 'chart2', 'chart3'], fuse: true, power: true } }));
    Object.assign(body, { x: -8, z: -23.6, yaw: Math.PI / 2, vx: 0, vz: 0 });
    live.scares.pass = true;
    frame();
    live.orderlies = live.orderlies.map((o) => ({ ...o, state: 'dead' as const }));
    live.flicker = 0;
    W().act();
    expect(W().card).toBe('room7');
    frame();
    expect(live.matron!.state).not.toBe('stand');
    W().dismiss(); frame();
    expect(live.matron).toMatchObject({ state: 'stand', x: -1.5, z: -23 });
    // Nothing he does in there brings her in: this one is only to be seen.
    noise({ x: body.x, z: body.z, loud: NOISE.sprint });
    wait(2);
    expect(live.matron!.state).toBe('stand');
    body.yaw = -Math.PI / 2;
    frame(null, 0, true);
    expect(live.flicker).toBeGreaterThan(0.8);
    wait(7);
    expect(live.matron!.z).toBeGreaterThan(-19);
    expect(health()).toBe(100);
    body.yaw = Math.PI / 2;
    wait(1);
    expect(live.matron!.state).not.toBe('stand');
  });

  it('lets the five names save him once in a fight, in any phase, and only him who found them all', () => {
    const names = ['band-1', 'band-2', 'band-3', 'band-4', 'band-5'];
    const fight = (bands: string[], phase: 1 | 2 | 3) => {
      begin();
      useWard.setState((w) => ({ q: { ...w.q, entered: true, register: true, keys: true, charts: ['chart1', 'chart2', 'chart3'], fuse: true, power: true, room7: true, scrub: true, bands } }));
      Object.assign(body, { x: 0, z: -29, yaw: 0, vx: 0, vz: 0 });
      frame();
      expect(live.fighting).toBe(true);
      live.matron = { ...live.matron!, phase, health: 900 - (phase - 1) * 300 };
    };
    const deadly = () => {
      useVitals.getState().reset(1);
      live.matron = { ...live.matron!, x: body.x, z: body.z - 1, yaw: Math.PI, state: 'windup', t: 0, ring: null };
      wait(MATRON.windup + 0.2);
    };
    for (const phase of [1, 2, 3] as const) {
      fight(names, phase);
      expect(live.vigil.lit).toBe(true);
      deadly();
      expect(useApp.getState().phase).toBe('playing');
      expect(health()).toBe(45);
      expect(live.matron).toMatchObject({ state: 'open', phase });
      expect(live.vigil).toMatchObject({ lit: false });
      expect(live.vigil.flare).toBeGreaterThan(0);
      expect(W().notice).toBe(LINES.remembered);
      wait(3);
      deadly();
      expect(useApp.getState().phase).toBe('over');
      // Beaten, he goes in again with them burning.
      W().retry();
      expect(live.vigil.lit).toBe(W().q.bands.length === 5);
    }
    fight(names.slice(1), 1);
    expect(live.vigil.lit).toBe(false);
    deadly();
    expect(useApp.getState().phase).toBe('over');
    expect(W().notice).not.toBe(LINES.remembered);
    // Only in the theatre: a blow in the wards still kills.
    begin();
    useWard.setState((w) => ({ q: { ...w.q, bands: names } }));
    walk({ x: 0, z: 25 });
    useVitals.getState().reset(1);
    live.orderlies = live.orderlies.map((o) => ({ ...o, x: body.x, z: body.z + 1, yaw: 0, state: 'windup', t: 0 }));
    wait(1.5);
    expect(useApp.getState().phase).toBe('over');
  }, 60_000);

  it('shows how loud he is, and when somebody turns to it; a safe room and a tray show nothing', () => {
    begin();
    const loudest = (speed: number, crouch: boolean, seconds = 1.5) => {
      let most = 0;
      for (let i = 0; i < seconds * 60; i++) { frame({ x: body.x, z: body.z + (i % 60 < 30 ? -1 : 1) }, speed, crouch); most = Math.max(most, W().loud); }
      return most;
    };
    expect(loudest(0, false)).toBe(0);
    expect(loudest(1.6, true)).toBe(1);
    wait(1); expect(loudest(3.2, false)).toBe(2);
    wait(1); expect(loudest(5.5, false)).toBe(3);
    noise({ x: body.x, z: body.z, loud: NOISE.shot }); frame();
    expect(W().loud).toBe(4);
    wait(1); expect(W().loud).toBe(0);
    walk({ x: 0, z: 25 });
    // The day room's orderly, with its back to him.
    Object.assign(body, { x: 8, z: 24 });
    live.orderlies = [{ ...live.orderlies[0], x: 16, z: 24, yaw: -Math.PI / 2, state: 'patrol' }];
    wait(2);
    noise({ x: body.x, z: body.z, loud: NOISE.sprint }); frame();
    expect(W().overheard).toBe(true);
    walk({ x: -15, z: 25 });
    wait(2); expect(loudest(3.2, false)).toBe(0);
    setTray('tray-corridor'); wait(5);
    expect(W()).toMatchObject({ loud: 0, overheard: false });
  }, 60_000);

  it('says why a door will not open, once for each time he walks up to it', () => {
    const seen: string[] = [];
    const off = wardEvents.on((e) => e.who === 'ward' && seen.push(e.what));
    begin();
    walk({ x: 0, z: 18.8 });
    expect(W().notice).toBe(LINES.wardLocked);
    wait(2);
    expect(seen).toEqual(['locked']);
    walk({ x: 0, z: 25 }); walk({ x: 0, z: 18.8 });
    expect(seen).toEqual(['locked', 'locked']);
    use('keys');
    frame();
    expect(seen.slice(2)).toEqual(['key', 'opened']);
    off();
  });

  it('changes weapon when the swing ends if asked as it starts, however often the player clicks on', () => {
    begin();
    useArsenal.getState().collect('handgun');
    useWard.setState((w) => ({ q: { ...w.q, pipe: true } }));
    useLoadout.getState().reset();
    const swings = useSwing.getState().count;
    input.attack = 'light';
    frame();
    useLoadout.getState().choose(1);
    const kept = useVitals.getState().v.stamina;
    for (let i = 0; i < 90; i++) {
      input.attack = 'light';
      frame();
    }
    expect(useLoadout.getState().l).toEqual({ active: 1, to: null, left: 0, queued: null });
    expect(useSwing.getState().count).toBe(swings + 1);
    expect(useVitals.getState().v.stamina).toBeGreaterThanOrEqual(kept);
  });

  it('fells an orderly with the pipe, once, and it stays down after a save', () => {
    begin();
    god = true;
    use('pipe');
    walk({ x: 12, z: 24 });
    beat(() => live.orderlies[0], () => live.orderlies[0].state === 'dead', 40);
    expect(live.orderlies[0].state).toBe('dead');
    walk({ x: -14, z: 25 });
    expect(readSave()?.checkpoint.dead).toContain('o-day');
    resumeWard();
    useApp.getState().setPhase('playing');
    wait(1);
    expect(live.orderlies.some((o) => o.id === 'o-day')).toBe(false);
  }, 60_000);

  it('never writes World 1 or World 2 saves', () => {
    store.set('mehdi.level01', 'one');
    store.set('mehdi.level02', 'two');
    god = true;
    begin();
    toCharts();
    expect([store.get('mehdi.level01'), store.get('mehdi.level02')]).toEqual(['one', 'two']);
  }, 60_000);
});

function startWardless() {
  useWard.setState({ checkpoint: null, deaths: 0 });
}
