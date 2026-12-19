import { describe, expect, it } from 'vitest';
import type { Bounds, Collider, Vec2 } from '../../src/core/collision';
import { isClear } from '../../src/core/navgrid';
import { createNavigator } from '../../src/core/navigator';
import { collidersFor, wallsFor } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, BUILDINGS, SPAWN } from '../../src/levels/level01/level01.config';
import { toWorld } from '../../src/levels/level01/structures';
import {
  createWatcher,
  feelsBlow,
  updateWatcher,
  type HidingSpot,
  type Watcher,
  type WatcherEvent,
  type WatcherInput,
  type World,
} from '../../src/levels/level01/watcher/brain';
import { COVER, WAYPOINTS } from '../../src/levels/level01/watcher/posts';
import { canHear, footstepNoise, yawTowards, type Box, type PlayerSense } from '../../src/levels/level01/watcher/senses';
import { NOISE, WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const FIELD: Bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
const wall = (x: number, z: number, width: number, depth: number): Box => ({
  kind: 'box',
  x,
  z,
  width,
  depth,
  rotation: 0,
});

/** An open field with whatever a test puts in it. */
function field(walls: Box[] = [], cover: Box[] = [], hiding: HidingSpot[] = []): World {
  const colliders: Collider[] = [...walls, ...cover];
  return {
    navigator: createNavigator({ bounds: FIELD, radius: WATCHER.radius, waypoints: [], colliders }),
    colliders,
    bounds: FIELD,
    lines: { walls, cover },
    hiding,
  };
}

function village(churchOpen = true): World {
  const doors = { churchOpen };
  const colliders = collidersFor(doors);
  return {
    navigator: createNavigator({ bounds: BOUNDS, radius: WATCHER.radius, waypoints: WAYPOINTS, colliders }),
    colliders,
    bounds: BOUNDS,
    lines: { walls: wallsFor(doors), cover: COVER },
    hiding: [],
  };
}

const player = (over: Partial<PlayerSense> = {}): PlayerSense => ({
  x: 0,
  z: 0,
  yaw: 0,
  crouching: false,
  sprinting: false,
  flashlightOn: false,
  flare: false,
  hiddenIn: null,
  ...over,
});

/** A hunting Watcher standing at `at`, looking at `towards`. */
function hunter(at: Vec2, towards: Vec2, seed = 1): Watcher {
  const w = createWatcher(seed);
  Object.assign(w, { ...at, yaw: yawTowards(at, towards), present: true, stage: 'hunting', state: 'idle' });
  return w;
}

interface Run {
  events: WatcherEvent[];
  states: Set<string>;
}

function run(
  w: Watcher,
  world: World,
  seconds: number,
  input: (t: number) => Partial<WatcherInput> & { player: PlayerSense },
  fps = 60,
  until?: (w: Watcher, events: WatcherEvent[]) => boolean,
): Run {
  const out: Run = { events: [], states: new Set() };
  for (let i = 0; i < seconds * fps; i++) {
    out.events.push(...updateWatcher(w, { stage: 'hunting', ...input(i / fps) }, world, 1 / fps));
    out.states.add(w.state);
    if (until?.(w, out.events)) break;
  }
  return out;
}

const gap = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const has = (events: WatcherEvent[], e: WatcherEvent) => events.includes(e);

describe('sight', () => {
  it('notices, then chases, then strikes from arm’s length', () => {
    const p = player({ z: -8 });
    const w = hunter({ x: 0, z: 0 }, p);
    const out = run(w, field(), 10, () => ({ player: p }), 60, (_, e) => has(e, 'hit'));
    expect(out.events.filter((e) => e === 'noticed' || e === 'spotted' || e === 'windup')).toEqual([
      'noticed',
      'spotted',
      'windup',
    ]);
    expect(out.states).toContain('alert');
    expect(gap(w, p)).toBeLessThanOrEqual(WATCHER.attack.reach);
  });

  it('warns before it commits', () => {
    const p = player({ z: -10 });
    const w = hunter({ x: 0, z: 0 }, p);
    let alerted = 0;
    let chased = 0;
    for (let i = 0; i < 600 && !chased; i++) {
      const e = updateWatcher(w, { stage: 'hunting', player: p }, field(), 1 / 60);
      if (has(e, 'noticed')) alerted = i / 60;
      if (has(e, 'spotted')) chased = i / 60;
    }
    expect(chased - alerted).toBeGreaterThan(0.5);
  });

  it('does not see through a wall', () => {
    const p = player({ z: -8 });
    const w = hunter({ x: 0, z: 0 }, p);
    const out = run(w, field([wall(0, -4, 30, 0.4)]), 1.9, () => ({ player: p }));
    expect(out.events).toEqual([]);
    expect(w.lastKnown).toBeNull();
  });

  it('does not see behind itself, or beyond its range', () => {
    for (const p of [player({ z: 6 }), player({ z: -20 })]) {
      const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
      expect(run(w, field(), 1.9, () => ({ player: p })).events).toEqual([]);
    }
  });

  it('loses a crouched player behind cover', () => {
    const crate = [wall(0, -5, 1.5, 0.5)];
    const seen = (crouching: boolean) =>
      run(hunter({ x: 0, z: 0 }, { x: 0, z: -1 }), field([], crate), 1.9, () => ({
        player: player({ z: -7, crouching }),
      })).events.length > 0;
    expect(seen(false)).toBe(true);
    expect(seen(true)).toBe(false);
  });

  it('sees further when the flashlight is on', () => {
    const at = (flashlightOn: boolean) =>
      run(hunter({ x: 0, z: 0 }, { x: 0, z: -1 }), field(), 1.9, () => ({
        player: player({ z: -16, yaw: 0, flashlightOn }),
      })).events.length > 0;
    expect(at(false)).toBe(false);
    expect(at(true)).toBe(true);
  });
});

describe('hearing and light', () => {
  it('carries less far through a wall', () => {
    const noise = { x: 0, z: -5, radius: NOISE.step };
    expect(canHear({ x: 0, z: 0 }, noise, [])).toBe(true);
    expect(canHear({ x: 0, z: 0 }, noise, [wall(0, -2, 4, 0.4)])).toBe(false);
  });

  it('matches the sound to the way the player moves', () => {
    const radius = (over: Partial<PlayerSense>, speed: number) => footstepNoise(player(over), speed)?.radius ?? 0;
    expect(radius({ crouching: true }, 1.6)).toBe(NOISE.crouchStep);
    expect(radius({}, 3.2)).toBe(NOISE.step);
    expect(radius({ sprinting: true }, 5.4)).toBe(NOISE.sprintStep);
    expect(radius({}, 0)).toBe(0);
    expect(radius({ hiddenIn: 'wardrobe' }, 3)).toBe(0);
  });

  it('walks over to look at a noise behind it, then searches and goes back', () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    const p = player({ x: 30, z: 30 });
    const thrown = { x: 0, z: 10, radius: NOISE.thrown };
    const out = run(w, field(), 40, (t) => ({ player: p, noises: t === 0 ? [thrown] : [] }), 60, (w) => w.state === 'patrol');
    expect([...out.states]).toEqual(['investigate', 'search', 'return', 'patrol']);
    expect(out.events).toEqual(['noticed', 'lost']);
  });

  it('ignores a noise too far away', () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    const out = run(w, field(), 1, (t) => ({
      player: player({ x: 30, z: 30 }),
      noises: t === 0 ? [{ x: 0, z: 20, radius: NOISE.thrown }] : [],
    }));
    expect(out.events).toEqual([]);
  });

  it('reacts to being lit up from behind', () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    // The player stands behind it, facing -Z, straight at its back.
    const p = player({ z: 8, flashlightOn: true });
    const out = run(w, field(), 3, () => ({ player: p }), 60, (_, e) => has(e, 'noticed'));
    expect(out.events).toEqual(['noticed']);
  });
});

describe('defence', () => {
  /** Six metres in front of it, facing it, flare held. */
  const flaring = (over: Partial<PlayerSense> = {}) =>
    player({ z: -6, yaw: Math.PI, flashlightOn: true, flare: true, ...over });
  const near = () => ({ w: hunter({ x: 0, z: 0 }, { x: 0, z: -1 }), p: flaring() });

  it('is stunned by a held flare, once per cooldown', () => {
    const { w, p } = near();
    const out = run(w, field(), 2, () => ({ player: p }), 60, (_, e) => has(e, 'stunned'));
    expect(out.events).toContain('stunned');
    expect(w.time).toBe(0);
    const after = run(w, field(), 2.9, () => ({ player: player({ z: -6 }) }));
    expect([...after.states]).toEqual(['stunned']);
    expect(w.flareReady).toBeGreaterThan(20);
    expect(run(w, field(), 6, () => ({ player: p })).events).not.toContain('stunned');
  });

  it('needs the flare held, on target, in range and unobstructed', () => {
    // It faces away, so it does not close in before the charge is judged.
    const stunned = (p: PlayerSense, seconds = 2, world = field()) =>
      has(run(hunter({ x: 0, z: 0 }, { x: 0, z: 1 }), world, seconds, () => ({ player: p })).events, 'stunned');
    expect(stunned(flaring())).toBe(true);
    expect(stunned(flaring(), 0.75)).toBe(false);
    expect(stunned(flaring({ z: -12 }))).toBe(false);
    expect(stunned(flaring({ flashlightOn: false }))).toBe(false);
    expect(stunned(flaring({ yaw: 0 }))).toBe(false);
    expect(stunned(flaring(), 2, field([wall(0, -3, 10, 0.4)]))).toBe(false);
  });

  it('staggers from a push only at close range, and cannot be chained', () => {
    const push = (z: number) => {
      const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
      const out = run(w, field(), 0.1, (t) => ({ player: player({ z }), stimuli: t === 0 ? [{ kind: 'push' }] : [] }));
      return { w, stunned: has(out.events, 'stunned') };
    };
    expect(push(-3).stunned).toBe(false);
    const hit = push(-1.5);
    expect(hit.stunned).toBe(true);
    const again = run(hit.w, field(), 3, () => ({ player: player({ z: -1.5 }), stimuli: [{ kind: 'melee' }] }));
    expect(again.events.filter((e) => e === 'stunned')).toEqual([]);
  });

  it('staggers from a light blow, breaks across a segment line, and flinches from a thrown object', () => {
    // The heavy blow is the one that takes it across the 75 line.
    const cases = [
      [{ kind: 'melee' }, 100, ['blow', 'staggered']],
      [{ kind: 'melee', heavy: true }, 80, ['blow', 'stunned']],
      [{ kind: 'thrown', from: { x: 0, z: -8 } }, 100, ['stunned']],
    ] as const;
    for (const [stimulus, resolve, events] of cases) {
      const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
      w.resolve = resolve;
      const out = run(w, field(), 0.1, (t) => ({ player: player({ z: -1.5 }), stimuli: t === 0 ? [stimulus] : [] }));
      expect(out.events).toEqual(events);
    }
  });

  it('a bullet only shows: a flinch, with no Resolve lost, no stun, and no strike broken off', () => {
    // On its feet.
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    const before = { resolve: w.resolve, state: w.state };
    const out = run(w, field(), 0.1, (t) => ({ player: player({ z: -5 }), stimuli: t === 0 ? [{ kind: 'bullet' }] : [] }));
    expect(out.events).toEqual(['blow']);
    expect(w.blow).toMatchObject({ kind: 'flinch', damage: 0, bullet: true });
    expect(w.resolve).toBe(before.resolve);
    expect(w.state).not.toBe('stunned');
    // It carries on exactly as it would have without one.
    const play = (shoot: boolean) => {
      const x = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
      const out = run(x, field(), 1.5, (t) => ({ player: player({ z: -1.2 }), stimuli: shoot && t === 3 ? [{ kind: 'bullet' }] : [] }));
      return { state: x.state, resolve: x.resolve, struck: x.struck, events: out.events.filter((e) => e !== 'blow') };
    };
    expect(play(true)).toEqual(play(false));
  });

  it('feels the pipe whenever it is in the hunt and not pulling back', () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    expect([feelsBlow(w, false), feelsBlow(w, true)]).toEqual([true, true]);
    // Staggered, or even held by a break: the blow still counts, it only cannot take a segment.
    for (const state of ['stunned', 'attack', 'chase', 'idle'] as const) {
      w.state = state;
      expect(feelsBlow(w, false)).toBe(true);
    }
    w.state = 'withdraw';
    expect([feelsBlow(w, false), feelsBlow(w, true)]).toEqual([false, false]);
    w.state = 'chase';
    w.present = false;
    expect(feelsBlow(w, false)).toBe(false);
  });

  it('is reached by the pipe at its body, not only its centre', () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    // 2.4 m centre to centre: within the swing's 2 m of its 0.45 m body.
    const out = run(w, field(), 0.05, (t) => ({ player: player({ z: -2.4 }), stimuli: t === 0 ? [{ kind: 'melee' }] : [] }));
    expect(out.events).toEqual(['blow', 'staggered']);
    const far = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    const none = run(far, field(), 0.05, (t) => ({ player: player({ z: -2.6 }), stimuli: t === 0 ? [{ kind: 'melee' }] : [] }));
    expect(none.events).not.toContain('staggered');
    expect(none.events).not.toContain('blow');
  });
});

describe('withdrawing after a shove', () => {
  const stunnedWatcher = () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    run(w, field(), 0.1, (t) => ({ player: player({ z: -1.5 }), stimuli: t === 0 ? [{ kind: 'push' }] : [] }));
    expect(w.state).toBe('stunned');
    return w;
  };

  it('walks away to the edge farthest from the player once the stun ends, never at them', () => {
    const w = stunnedWatcher();
    const p = player({ z: -1.5 });
    const first = gap(w, p);
    const out = run(w, field(), 6, () => ({ player: p }), 60, (w) => w.state === 'withdraw' && w.route.length === 0);
    expect([...out.states]).toEqual(['stunned', 'withdraw']);
    expect(out.events).not.toContain('windup');
    expect(gap(w, p)).toBeGreaterThan(first + 5);
  });

  it('does not notice or attack while it holds, then goes back to its round', () => {
    const w = stunnedWatcher();
    // Right beside it, in its face, with the torch on.
    const p = player({ z: -1.5, flashlightOn: true });
    const out = run(w, field(), 40, () => ({ player: p }), 60, (w) => w.state === 'patrol');
    expect([...out.states]).toEqual(['stunned', 'withdraw', 'return', 'patrol']);
    expect(out.events).toEqual([]);
  });

  it('holds for the configured time, and no longer than it can walk', () => {
    const w = stunnedWatcher();
    const p = player({ x: 35, z: 35 });
    let walked = 0;
    let held = 0;
    for (let i = 0; i < 40 * 60 && w.state !== 'return'; i++) {
      updateWatcher(w, { stage: 'hunting', player: p }, field(), 1 / 60);
      if (w.state === 'withdraw') (w.route.length ? (walked += 1 / 60) : (held += 1 / 60));
    }
    expect(w.state).toBe('return');
    expect(held).toBeCloseTo(WATCHER.withdraw.hold, 1);
    expect(walked).toBeLessThanOrEqual(WATCHER.withdraw.walk + 0.1);
  });

  it('cannot be stunned again for points while it pulls back', () => {
    const w = stunnedWatcher();
    const out = run(w, field(), 5, () => ({ player: player({ z: -1.5 }), stimuli: [{ kind: 'melee' }, { kind: 'push' }] }));
    expect(out.events).not.toContain('stunned');
    expect(w.state).toBe('withdraw');
  });

  it('leaves for good when the bell drives it off, from any point of the withdrawal', () => {
    const w = stunnedWatcher();
    run(w, field(), 3, () => ({ player: player({ z: -1.5 }) }));
    expect(w.state).toBe('withdraw');
    const out = run(w, field(), 1, () => ({ stage: 'repelled', player: player({ z: -1.5 }) }));
    expect(out.events).toContain('retreating');
    expect(w.state).toBe('return');
  });
});

describe('escape and hiding', () => {
  /** Lets it spot the player at `z`, then returns. */
  function spotted(world: World, z = -8, seed = 1) {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 }, seed);
    run(w, world, 5, () => ({ player: player({ z }) }), 60, (w) => w.state === 'chase');
    expect(w.state).toBe('chase');
    return w;
  }

  it('gives up and returns to patrol once the player is gone', () => {
    const world = field();
    const w = spotted(world);
    const gone = player({ x: 35, z: 35 });
    const out = run(w, world, 60, () => ({ player: gone }), 60, (w) => w.state === 'patrol');
    expect([...out.states]).toEqual(['chase', 'search', 'return', 'patrol']);
    expect(out.events).not.toContain('hit');
  });

  it('pulls you out if it watched you get in', () => {
    const spot = { id: 'wardrobe', x: 0, z: -9 };
    const world = field([], [], [spot]);
    const w = spotted(world);
    const out = run(
      w,
      world,
      15,
      () => ({ player: player({ z: -9.6, hiddenIn: 'wardrobe' }) }),
      60,
      (_, e) => has(e, 'hit'),
    );
    expect(out.events).toEqual(['found-hiding', 'windup', 'hit']);
  });

  it('checks at most one hiding place a search, and only finds you in the one it checks', () => {
    const spots = [
      { id: 'a', x: 2, z: -12 },
      { id: 'b', x: -2, z: -12 },
    ];
    let checked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const world = field([], [], spots);
      const w = spotted(world, -8, seed);
      // Out of sight first, then into hiding where it could not watch.
      run(w, world, 1, () => ({ player: player({ z: 30 }) }));
      const out = run(w, world, 60, () => ({ player: player({ z: -20, hiddenIn: 'b' }) }), 60, (w) => w.state === 'patrol');
      const looks = out.events.filter((e) => e === 'check-hiding').length;
      expect(looks).toBeLessThanOrEqual(1);
      if (has(out.events, 'found-hiding')) expect(looks).toBe(1);
      checked += looks;
    }
    // Sometimes, not always.
    expect(checked).toBeGreaterThan(0);
    expect(checked).toBeLessThan(30);
  });
});

describe('never stands beside you for good', () => {
  it('presses in on a player it can see when its route finds nothing, and then attacks', () => {
    const base = field();
    // A navigator that finds no way at all: the old behaviour was to stand where it was for ever.
    const world: World = { ...base, navigator: { ...base.navigator, clear: () => false, path: () => null } };
    const who = player({ x: 0, z: -5, flashlightOn: true });
    const w = hunter({ x: 0, z: 0 }, who);
    Object.assign(w, { state: 'chase', awareness: 1, lastKnown: { x: who.x, z: who.z } });
    const out = run(w, world, 6, () => ({ player: who }), 60, (_, e) => has(e, 'windup'));
    expect(has(out.events, 'windup')).toBe(true);
    expect(gap(w, who)).toBeLessThanOrEqual(WATCHER.attack.range + 0.05);
  });

  it('goes back to its round when an alert has run out with nothing to go on', () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: 1 });
    Object.assign(w, { state: 'alert', awareness: 0.5, lastKnown: null, time: 0 });
    const who = player({ x: 0, z: -9 });
    const states = new Set<string>();
    run(w, field(), 20, () => ({ player: who }), 60, (x) => (states.add(x.state), false));
    expect(states).toContain('return');
    expect(w.state).not.toBe('alert');
  });
});

describe('story stages', () => {
  const p = () => player({ x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw });
  const step = (w: Watcher, world: World, stage: WatcherInput['stage'], who = p()) =>
    updateWatcher(w, { stage, player: who }, world, 1 / 60);

  it('is nowhere before the first component', () => {
    const w = createWatcher();
    const world = village();
    for (let i = 0; i < 600; i++) step(w, world, 'absent');
    expect(w.present).toBe(false);
  });

  it('shows itself once after the first component, harmlessly', () => {
    const w = createWatcher();
    const world = village();
    const who = player({ x: -8, z: 2, yaw: Math.PI / 2 });
    const events: WatcherEvent[] = [];
    let appeared = false;
    for (let i = 0; i < 60 * 90; i++) {
      events.push(...step(w, world, 'glimpse', who));
      appeared ||= w.present;
    }
    expect(appeared).toBe(true);
    expect(w.present).toBe(false);
    expect(w.glimpsed).toBe(true);
    expect(events).toEqual([]);
  });

  it('goes straight for you when the hunt is declared with you close, and back to its round when you are far', () => {
    const world = village();
    const near = player({ x: -8, z: 2, yaw: Math.PI / 2 });
    const w = hunter({ x: -3, z: 2 }, near);
    Object.assign(w, { stage: 'glimpse', state: 'patrol', pause: 20 });
    const events = step(w, world, 'hunting', near);
    expect(events).toContain('spotted');
    expect(w.state).toBe('chase');

    const far = hunter({ x: 20, z: 2 }, near);
    Object.assign(far, { stage: 'glimpse', state: 'patrol', pause: 20 });
    step(far, world, 'hunting', near);
    expect(far.state).toBe('return');
  });

  it('leaves by the nearest dark edge when a hunt it was dragged into is over', () => {
    const world = village();
    const who = player({ x: -8, z: 2, yaw: Math.PI / 2 });
    const w = hunter({ x: 4, z: 2 }, who);
    Object.assign(w, { stage: 'hunting', state: 'return' });
    step(w, world, 'glimpse', who);
    expect(w.stage).toBe('glimpse');
    expect(w.route.length).toBe(1);
    expect(w.pause).toBe(0);
  });

  it('enters the hunt far away and out of view', () => {
    const w = createWatcher();
    const world = village();
    const who = player({ x: -10, z: 0, yaw: 0 });
    step(w, world, 'hunting', who);
    expect(w.present).toBe(true);
    expect(gap(w, who)).toBeGreaterThanOrEqual(WATCHER.spawnDistance - 0.1);
  });

  it('retreats from the bell without attacking, and is gone', () => {
    const world = field();
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    const who = player({ z: -1.2 });
    const events: WatcherEvent[] = [];
    for (let i = 0; i < 60 * 60 && w.present; i++) events.push(...step(w, world, 'repelled', who));
    expect(events).toEqual(['retreating', 'gone']);
  });

  it('only watches at the farewell', () => {
    const world = village();
    const w = createWatcher();
    const who = p();
    for (let i = 0; i < 600; i++) expect(step(w, world, 'farewell', who)).toEqual([]);
    expect(w.present).toBe(true);
    expect(gap(w, who)).toBeGreaterThanOrEqual(WATCHER.spawnDistance);
    expect(w.state).toBe('idle');
  });
});

describe('fairness', () => {
  const church = BUILDINGS.find((b) => b.id === 'church')!;

  /** A player who wanders between buildings, so that it chases, loses and searches. */
  const wanderer = (t: number) => {
    const stops = [SPAWN, { x: -8, z: 2 }, { x: 10, z: 8 }, { x: 24, z: 6 }, { x: 4, z: -8 }, { x: -18, z: -3 }];
    const i = Math.floor(t / 12) % stops.length;
    const [a, b] = [stops[i], stops[(i + 1) % stops.length]];
    const k = (t % 12) / 12;
    const at = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    return player({ ...at, yaw: yawTowards(at, b), flashlightOn: Math.floor(t / 7) % 2 === 0 });
  };

  it('never teleports and never walks into anything', () => {
    const world = village();
    const w = createWatcher(3);
    let before: Vec2 | null = null;
    let longest = 0;
    let overlaps = 0;
    for (let i = 0; i < 60 * 240; i++) {
      const who = wanderer(i / 60);
      const noise = i % 30 === 0 ? [footstepNoise(who, 3)!] : [];
      updateWatcher(w, { stage: 'hunting', player: who, noises: noise }, world, 1 / 60);
      if (!w.present) continue;
      if (before) longest = Math.max(longest, gap(before, w));
      if (!isClear(w, w, WATCHER.radius - 0.01, world.colliders, world.bounds)) overlaps++;
      before = { x: w.x, z: w.z };
    }
    expect(longest).toBeLessThanOrEqual(WATCHER.speed.chase / 60 + 1e-6);
    expect(overlaps).toBe(0);
  });

  it('behaves the same wherever an unseen, silent player happens to be', () => {
    const trail = (who: PlayerSense) => {
      const world = village();
      const w = hunter({ x: -19, z: 2 }, { x: -8, z: 1 });
      const out: string[] = [];
      for (let i = 0; i < 60 * 20; i++) {
        updateWatcher(w, { stage: 'hunting', player: who }, world, 1 / 60);
        out.push(`${w.state} ${w.x.toFixed(4)} ${w.z.toFixed(4)}`);
      }
      return out;
    };
    const here = toWorld(church, 0, 4);
    const there = toWorld(BUILDINGS.find((b) => b.id === 'house-b')!, 0, 0);
    expect(trail(player(here))).toEqual(trail(player(there)));
  });

  it('follows the player into the church through its door, and only when it is open', () => {
    const who = player(toWorld(church, 0, 5.5));
    const chase = (open: boolean) => {
      const world = village(open);
      const start = toWorld(church, -6, church.depth / 2 + 5);
      const w = hunter(start, who);
      Object.assign(w, { state: 'chase', awareness: 1, lastKnown: { x: who.x, z: who.z } });
      const out = run(w, world, 8, () => ({ player: who }), 60, (_, e) => has(e, 'hit'));
      return has(out.events, 'hit');
    };
    expect(chase(true)).toBe(true);
    expect(chase(false)).toBe(false);
  });

  it('does the same at 30, 60 and 144 frames a second', () => {
    const at = (fps: number) => {
      const world = village();
      const w = hunter({ x: -19, z: 2 }, { x: -8, z: 1 }, 5);
      const out = run(w, world, 30, (t) => ({ player: wanderer(t) }), fps);
      return { x: w.x, z: w.z, state: w.state, events: out.events };
    };
    const base = at(60);
    expect(base.events.length).toBeGreaterThan(0);
    for (const fps of [30, 144]) {
      const other = at(fps);
      expect(other.events).toEqual(base.events);
      expect(other.state).toBe(base.state);
      expect(gap(other, base)).toBeLessThan(0.6);
    }
  });
});

describe('Resolve: the pipe against the Watcher', () => {
  const FACE = { x: 0, z: -1 };
  const close = player({ z: -1.5 });
  /** One frame with a blow in it. */
  const hit = (w: Watcher, heavy = false, who = close, world = field()) =>
    updateWatcher(w, { stage: 'hunting', player: who, stimuli: [{ kind: 'melee', heavy }] }, world, 1 / 60);
  const wait = (w: Watcher, seconds: number, who = close, world = field()) =>
    run(w, world, seconds, () => ({ player: who }), 60);
  /** A hunter whose strike is about to land or miss. */
  const striker = (resolve: number = WATCHER.resolve.max) => {
    const w = hunter({ x: 0, z: 0 }, FACE);
    w.resolve = resolve;
    return w;
  };
  const winding = (who = close, resolve: number = WATCHER.resolve.max) => {
    const w = striker(resolve);
    run(w, field(), 3, () => ({ player: who }), 60, (w) => w.state === 'attack');
    expect(w.state).toBe('attack');
    return w;
  };

  it('takes Resolve from every blow that reaches it, and records what the blow did', () => {
    const light = striker();
    hit(light);
    expect(light.resolve).toBe(WATCHER.resolve.max - WATCHER.blow.light);
    expect(light.blow).toMatchObject({ n: 1, kind: 'stagger', heavy: false, counter: false, damage: WATCHER.blow.light });
    const heavy = striker();
    hit(heavy, true);
    expect(heavy.resolve).toBe(WATCHER.resolve.max - WATCHER.blow.heavy);
    expect(heavy.blow).toMatchObject({ kind: 'stagger', heavy: true, damage: WATCHER.blow.heavy });
    // Across a segment line it breaks instead.
    const breaker = striker(WATCHER.resolve.segment * 3 + 5);
    hit(breaker, true);
    expect(breaker.blow.kind).toBe('break');
  });

  it('is knocked back away from you, and no further than the wall behind it', () => {
    const w = striker();
    hit(w);
    wait(w, 0.3);
    // It was shoved along +z, away from the player at -1.5.
    expect(w.z).toBeGreaterThan(WATCHER.melee.knock.light - 0.05);
    expect(w.z).toBeLessThan(WATCHER.melee.knock.light + 0.05);
    expect(Math.abs(w.x)).toBeLessThan(1e-6);

    const walled = striker();
    const world = field([wall(0, 0.9, 6, 0.4)]);
    hit(walled, true, close, world);
    wait(walled, 0.5, close, world);
    expect(walled.z).toBeLessThanOrEqual(0.9 - 0.2 - WATCHER.radius + 0.01);
  });

  it('staggers for a moment from a light blow and then carries on at you, not away', () => {
    const w = striker();
    hit(w);
    expect(w.state).toBe('stunned');
    expect(w.staggered).toBe(true);
    const out = wait(w, 1);
    expect([...out.states]).toEqual(['stunned', 'chase', 'attack']);
    expect(out.states).not.toContain('withdraw');
  });

  it('cannot be held in a stagger by light blows, but heavy ones always stagger', () => {
    const w = striker();
    hit(w);
    wait(w, WATCHER.melee.stagger + 0.05);
    expect(w.state).not.toBe('stunned');
    // Inside the lock a light blow costs Resolve and flinches it, nothing more.
    const before = w.resolve;
    const state = w.state;
    const events = hit(w);
    expect(events).toEqual(['blow']);
    expect(w.state).toBe(state);
    expect(w.blow.kind).toBe('flinch');
    // A blow it shrugs off only glances.
    expect(w.resolve).toBe(before - WATCHER.blow.light * WATCHER.blow.glancing);
    // Once the lock is over it staggers again.
    wait(w, WATCHER.melee.staggerLock + 0.1);
    w.resolve = WATCHER.resolve.max;
    expect(hit(w)).toContain('staggered');
    const lock = striker();
    hit(lock);
    expect(hit(lock, true)).toContain('blow');
    expect(lock.blow.heavy).toBe(true);
  });

  it('does not stop a strike for a light blow, and a heavy blow does', () => {
    const light = winding();
    const events: WatcherEvent[] = [];
    events.push(...hit(light));
    expect(light.state).toBe('attack');
    expect(light.blow.kind).toBe('flinch');
    events.push(...wait(light, 1).events);
    expect(events).toContain('hit');

    const heavy = winding();
    const out = [...hit(heavy, true), ...wait(heavy, 2).events];
    expect(heavy.blow.kind).toBe('stagger');
    expect(out).not.toContain('hit');
    expect(out).not.toContain('missed');
  });

  it('is open to a counter only after a strike that missed you', () => {
    // A strike on a player who is not in reach by the time it lands.
    const w = winding();
    expect(w.open).toBe(0);
    const out = run(w, field(), 1, () => ({ player: player({ z: -4 }) }), 60, (_, e) => has(e, 'missed'));
    expect(has(out.events, 'missed')).toBe(true);
    expect(w.open).toBeGreaterThan(WATCHER.counter.window - 0.05);
    // Landing in the opening: more Resolve.
    const before = w.resolve;
    hit(w, false, player({ z: -1.5 }));
    expect(w.blow.counter).toBe(true);
    expect(before - w.resolve).toBeCloseTo(WATCHER.blow.light * WATCHER.blow.counter, 5);
    // The opening closes, and does not exist after a strike that hit.
    const closed = striker();
    run(closed, field(), 3, () => ({ player: close }), 60, (_, e) => has(e, 'hit'));
    expect(closed.open).toBe(0);
    const late = winding();
    run(late, field(), 1, () => ({ player: player({ z: -4 }) }), 60, (_, e) => has(e, 'missed'));
    wait(late, WATCHER.counter.window + 0.1, player({ z: -4 }));
    expect(late.open).toBe(0);
  });

  it('gives no counter bonus while the next strike is being wound up', () => {
    const w = winding();
    w.open = 1;
    hit(w);
    expect(w.blow.counter).toBe(false);
    expect(w.blow.damage).toBe(WATCHER.blow.light * WATCHER.blow.glancing);
  });

  it('breaks at each segment, held for a while, then carries on at you', () => {
    const w = striker(WATCHER.resolve.segment * 3 + 5);
    const events = hit(w);
    // 80 -> 70: across the 75 line.
    expect(events).toEqual(['blow', 'stunned']);
    expect(w.blow.kind).toBe('break');
    expect(w.state).toBe('stunned');
    expect(w.stunFor).toBeCloseTo(WATCHER.melee.break, 1);
    const out = wait(w, WATCHER.melee.break + 0.2);
    expect(out.states).toContain('chase');
    expect(out.states).not.toContain('withdraw');
  });

  it('cannot be broken a second time inside a break, nor finished from the last segment, by a blow it was guarded against', () => {
    const w = striker(WATCHER.resolve.segment * 3 + 5);
    hit(w);
    expect(w.state).toBe('stunned');
    // Held by the break: many blows cost Resolve, but never past the segment line.
    for (let i = 0; i < 20; i++) hit(w, i % 2 === 0);
    expect(w.state).toBe('stunned');
    expect(w.resolve).toBeGreaterThanOrEqual(WATCHER.resolve.segment * 2 + 1);
    expect(w.resolve).toBeLessThanOrEqual(WATCHER.resolve.segment * 3);

    // A light blow on raised claws cannot take the last of a segment either.
    const last = winding(close, 3);
    hit(last);
    expect(last.resolve).toBe(1);
    expect(last.state).toBe('attack');
  });

  it('is driven off when its Resolve runs out, and then cannot be hit, however you chase it', () => {
    const w = striker(10);
    const events = hit(w);
    expect(events).toEqual(['blow', 'driven']);
    expect(w.resolve).toBe(0);
    expect(w.blow.kind).toBe('finish');
    const out = wait(w, WATCHER.melee.finish + 0.3);
    expect([...out.states]).toEqual(['stunned', 'withdraw']);
    for (let i = 0; i < 10; i++) expect(hit(w)).toEqual([]);
    expect(w.resolve).toBe(0);
  });

  it('comes back with half its Resolve, and says so until it notices you again', () => {
    const w = striker(10);
    hit(w);
    const far = player({ x: 35, z: 35 });
    run(w, field(), 40, () => ({ player: far }), 60, (w) => w.state === 'return' || w.state === 'patrol');
    expect(w.resolve).toBe(WATCHER.resolve.returnTo);
    expect(w.returning).toBe(true);
    // Back on you: it is no longer "coming back".
    Object.assign(w, { x: 0, z: 0, yaw: 0, path: [], route: [] });
    const near = player({ z: -1 });
    run(w, field(), 10, () => ({ player: near }), 60, (w) => w.state === 'chase' || w.state === 'attack');
    expect(['chase', 'attack']).toContain(w.state);
    expect(w.returning).toBe(false);
  });

  it('keeps its Resolve when it is only shoved off, and never loses more than it has', () => {
    const w = striker();
    updateWatcher(w, { stage: 'hunting', player: close, stimuli: [{ kind: 'push' }] }, field(), 1 / 60);
    expect(w.resolve).toBe(WATCHER.resolve.max);
    const low = striker(3);
    hit(low, true);
    expect(low.resolve).toBe(0);
  });

  it('is not driven off by light blows alone faster than it takes to land them', () => {
    // The best a light-only player can do: every swing lands in a stagger, once the lock lets it.
    const w = striker();
    let t = 0;
    let driven = false;
    while (!driven && t < 30) {
      const events = hit(w);
      driven = events.includes('driven');
      t += 0.567;
      if (!driven) wait(w, 0.567);
    }
    expect(driven).toBe(true);
    // Ten light blows is at least five seconds of swinging.
    expect(t).toBeGreaterThan(5);
  });
});

describe('braced against a second heavy blow', () => {
  const close = player({ z: -1.5 });
  const hit = (w: Watcher, heavy: boolean) =>
    updateWatcher(w, { stage: 'hunting', player: close, stimuli: [{ kind: 'melee', heavy }] }, field(), 1 / 60);
  const windingWatcher = () => {
    const w = hunter({ x: 0, z: 0 }, { x: 0, z: -1 });
    run(w, field(), 3, () => ({ player: close }), 60, (w) => w.state === 'attack');
    expect(w.state).toBe('attack');
    return w;
  };

  it('stops the first strike with a heavy blow, and the next ones cannot be stopped, only dodged', () => {
    const w = windingWatcher();
    hit(w, true);
    expect(w.state).toBe('stunned');
    expect(w.brace).toBe(WATCHER.melee.brace);
    // Every strike it makes now, a heavy blow only glances.
    for (let strikes = 0; strikes < WATCHER.melee.brace; strikes++) {
      run(w, field(), 6, () => ({ player: close }), 60, (w) => w.state === 'attack' && !w.struck);
      expect(w.state).toBe('attack');
      const before = w.resolve;
      const events = hit(w, true);
      expect(events).toEqual(['blow']);
      expect(w.state).toBe('attack');
      expect(w.blow.kind).toBe('flinch');
      expect(before - w.resolve).toBeLessThanOrEqual(WATCHER.blow.heavy * WATCHER.blow.glancing + 1e-9);
      const out = run(w, field(), 2, () => ({ player: close }), 60, (_, e) => has(e, 'hit') || has(e, 'missed'));
      expect(has(out.events, 'hit')).toBe(true);
    }
    // After that it can be stopped again.
    expect(w.brace).toBe(0);
    run(w, field(), 6, () => ({ player: close }), 60, (w) => w.state === 'attack' && !w.struck);
    hit(w, true);
    expect(w.state).toBe('stunned');
  });

  it('a light blow never stopped a strike, so it does not brace it', () => {
    const w = windingWatcher();
    hit(w, false);
    expect(w.brace).toBe(0);
    expect(w.state).toBe('attack');
  });
});
