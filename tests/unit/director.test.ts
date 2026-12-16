import { describe, expect, it } from 'vitest';
import { candidates, DIRECTOR, newDirector, phaseOf, quietOver, start, step, takeSteps, weight } from '../../src/levels/level01/director/director';
import { curve, doorShudder, effectsAt, lampGain, mistScale, torchGain, windowGlow, KNOCKS } from '../../src/levels/level01/director/effects';
import { EVENTS, eventById, HOUSE_C_FRONT, lampToStutter, roomToChange, trailBack } from '../../src/levels/level01/director/events';
import { angleOff, canSpawnAt, FAIR, fitsBudget, hostileAllowed, mayStartAnything } from '../../src/levels/level01/director/fairness';
import { between, draw, newSeed, pick } from '../../src/levels/level01/director/rng';
import { fromSave, toSave, validDirector } from '../../src/levels/level01/director/save';
import { afterEvent, stepTension, TENSION, tensionRate } from '../../src/levels/level01/director/tension';
import type { DirectorState, EventId, Snapshot } from '../../src/levels/level01/director/types';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { behindOf, MIX, SOUNDS } from '../../src/levels/level01/audio/sounds';
import { changedProp, CHANGE, radioTurn } from '../../src/levels/level01/director/changes';
import { PROPS } from '../../src/levels/level01/props';
import { CHURCH_DOOR_OUTSIDE, inDarkLane, interiorAt, zoneOf } from '../../src/levels/level01/director/zones';
import { LAMPS } from '../../src/levels/level01/level01.config';
import { parseSave } from '../../src/levels/level01/story/save';
import { newStory } from '../../src/levels/level01/story/story';

const lookAt = (x: number, z: number, tx: number, tz: number) => Math.atan2(-(tx - x), -(tz - z));

type Over = Omit<Partial<Snapshot>, 'story'> & { story?: Partial<Snapshot['story']> };

function snap(over: Over = {}): Snapshot {
  const { story, ...rest } = over;
  const x = rest.x ?? -20;
  const z = rest.z ?? 5;
  const zone = rest.zone ?? zoneOf(x, z);
  return {
    played: 100,
    left: 500,
    x,
    z,
    yaw: 0,
    speed: 0,
    zone,
    indoors: ['house-a', 'house-b', 'garage', 'church'].includes(zone),
    lampDistance: 20,
    blocked: false,
    hostileDistance: Infinity,
    ...rest,
    story: {
      hasFlashlight: true,
      flashlightOn: false,
      components: 0,
      generatorOn: false,
      churchOpen: false,
      hasKey: false,
      bellRung: false,
      complete: false,
      ...story,
    },
  };
}

interface Logged {
  id: EventId;
  at: number;
  end?: number;
}

/** Plays a scripted walk through the director and records what it did. */
function run(s: DirectorState, seconds: number, at: (t: number) => Over, dt = 0.1, from = 0) {
  const log: Logged[] = [];
  for (let t = from; t < from + seconds; t += dt) {
    const out = step(s, snap({ played: t, left: 600 - t, ...at(t) }), dt);
    for (const id of out.started) log.push({ id, at: t });
    for (const id of out.ended) log.find((l) => l.id === id && l.end === undefined)!.end = t;
  }
  return log;
}

/** A slow circuit of the streets in the open, torch off. */
const wander = (t: number): Over => {
  const a = t / 14;
  return { x: -10 + Math.cos(a) * 16, z: 4 + Math.sin(a) * 9, yaw: -a, speed: 3, lampDistance: 14 };
};

describe('seeded random', () => {
  it('gives the same numbers for the same seed, and different ones for another', () => {
    const a = { rng: 7 };
    const b = { rng: 7 };
    const c = { rng: 8 };
    const first = Array.from({ length: 6 }, () => draw(a));
    expect(Array.from({ length: 6 }, () => draw(b))).toEqual(first);
    expect(Array.from({ length: 6 }, () => draw(c))).not.toEqual(first);
  });
  it('stays in range and can be resumed from its state', () => {
    const r = { rng: 123 };
    for (let i = 0; i < 2000; i++) {
      const v = draw(r);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    const resumed = { rng: r.rng };
    expect(draw(resumed)).toBe(draw(r));
  });
  it('picks and ranges', () => {
    const r = { rng: 5 };
    expect(pick(r, [])).toBeUndefined();
    expect(['a', 'b']).toContain(pick(r, ['a', 'b']));
    const v = between(r, 3, 4);
    expect(v).toBeGreaterThanOrEqual(3);
    expect(v).toBeLessThan(4);
    expect(newSeed()).toBeGreaterThan(0);
  });
});

describe('zones', () => {
  it('names the places the director cares about', () => {
    expect(zoneOf(-6.8, -9.5)).toBe('dark-lane');
    expect(zoneOf(CHURCH_DOOR_OUTSIDE.x, CHURCH_DOOR_OUTSIDE.z)).toBe('church-front');
    expect(zoneOf(0, 0)).toBe('fountain');
    expect(zoneOf(-29.5, 4)).toBe('gate');
    expect(zoneOf(-15, 5)).toBe('house-c-front');
    expect(zoneOf(-10, -14)).toBe('house-a');
    expect(zoneOf(-4, -28)).toBe('house-b');
    expect(zoneOf(27, 6)).toBe('garage');
    expect(zoneOf(14, -16)).toBe('church');
    expect(zoneOf(1, 25)).toBe('south');
  });
  it('knows inside from outside', () => {
    expect(interiorAt(-10, -14)).toBe('house-a');
    expect(interiorAt(-15, 11)).toBeNull(); // House C is a shell
    expect(inDarkLane(0, -9)).toBe(true);
    expect(inDarkLane(0, 4)).toBe(false);
  });
});

describe('tension', () => {
  it('rises outdoors, faster in the dark, and falls in a lit room', () => {
    const lit = tensionRate({ indoors: false, moving: true, lampDistance: 3 });
    const dark = tensionRate({ indoors: false, moving: true, lampDistance: 30 });
    expect(lit).toBeGreaterThan(0);
    expect(dark).toBeGreaterThan(lit);
    expect(tensionRate({ indoors: false, moving: false, lampDistance: 3 })).toBeLessThan(lit);
    expect(tensionRate({ indoors: true, moving: false, lampDistance: 3 })).toBeLessThan(0);
  });
  it('stays between nothing and the most', () => {
    expect(stepTension(99.9, { indoors: false, moving: true, lampDistance: 50 }, 100)).toBe(TENSION.max);
    expect(stepTension(1, { indoors: true, moving: false, lampDistance: 1 }, 100)).toBe(0);
  });
  it('eases after an event, more for a stronger one', () => {
    expect(afterEvent(50, 2)).toBeLessThan(afterEvent(50, 1));
    expect(afterEvent(3, 4)).toBe(0);
  });
});

describe('fairness', () => {
  const at = { x: 0, z: 0, yaw: 0 }; // looking towards -z
  it('measures the angle from where the player looks', () => {
    expect(angleOff(at, { x: 0, z: -10 })).toBeCloseTo(0);
    expect(angleOff(at, { x: 0, z: 10 })).toBeCloseTo(180);
    expect(angleOff(at, { x: -10, z: 0 })).toBeCloseTo(90);
    expect(angleOff(at, { x: 0, z: 0 })).toBe(0);
  });
  it('lets nothing spawn close, or in view', () => {
    expect(canSpawnAt(at, { x: 0, z: 30 })).toBe(true); // behind, far
    expect(canSpawnAt(at, { x: 0, z: -30 })).toBe(false); // far but in front
    expect(canSpawnAt(at, { x: 0, z: 10 })).toBe(false); // behind but close
    expect(canSpawnAt(at, { x: 30, z: -20 })).toBe(false); // inside the 65 degrees (56)
    expect(canSpawnAt(at, { x: 30, z: -10 })).toBe(true); // just outside it (72)
    expect(canSpawnAt(at, { x: 30, z: 0 })).toBe(true); // beside, far
  });
  it('keeps hostile things out of the first and last seconds', () => {
    expect(hostileAllowed(10, 590)).toBe(false);
    expect(hostileAllowed(FAIR.noHostileBefore, 500)).toBe(true);
    expect(hostileAllowed(300, FAIR.noHostileLast)).toBe(false);
    expect(mayStartAnything(FAIR.firstQuiet - 1, 500)).toBe(false);
    expect(mayStartAnything(100, 500)).toBe(true);
    expect(mayStartAnything(100, FAIR.lastQuiet)).toBe(false);
  });
  it('holds an event to six possible hits and a time tax', () => {
    expect(fitsBudget({ hits: 0, tax: 0 }, 6)).toBe(true);
    expect(fitsBudget({ hits: 0, tax: 0 }, 7)).toBe(false);
    expect(fitsBudget({ hits: 4, tax: 0 }, 3)).toBe(false);
    expect(fitsBudget({ hits: 0, tax: 40 }, 0, 10)).toBe(false);
  });
});

describe('phases', () => {
  const story = (o: Partial<Snapshot['story']> = {}) => snap({ story: o }).story;
  it('follows the story', () => {
    expect(phaseOf(story({ hasFlashlight: false }), 600)).toBe(0);
    expect(phaseOf(story(), 600)).toBe(1);
    expect(phaseOf(story({ components: 2 }), 600)).toBe(2);
    expect(phaseOf(story(), 360)).toBe(2);
    expect(phaseOf(story({ generatorOn: true }), 400)).toBe(3);
    expect(phaseOf(story({ generatorOn: true, churchOpen: true }), 400)).toBe(4);
    expect(phaseOf(story({ bellRung: true }), 400)).toBe(5);
    expect(phaseOf(story({ complete: true }), 400)).toBe(5);
  });
  it('caps how strong anything may be before the generator runs', () => {
    expect(DIRECTOR.ceiling[0]).toBe(1);
    expect(DIRECTOR.ceiling[1]).toBe(2);
    expect(DIRECTOR.ceiling[5]).toBe(0);
  });
});

describe('effects', () => {
  it('interpolates and holds', () => {
    expect(curve([[0, 0], [2, 4]], 1)).toBe(2);
    expect(curve([[0, 0], [2, 4]], -1)).toBe(0);
    expect(curve([[0, 0], [2, 4]], 9)).toBe(4);
  });
  it('makes the lamp dip, go out, and steady', () => {
    expect(lampGain(0)).toBe(1);
    expect(Math.min(...Array.from({ length: 30 }, (_, i) => lampGain(i / 10)))).toBe(0);
    expect(lampGain(2.6)).toBe(1);
    expect(lampGain(30)).toBe(1);
  });
  it('knocks three times and then is still', () => {
    for (const k of KNOCKS) expect(Math.abs(doorShudder(k + 0.02))).toBeGreaterThan(0.005);
    expect(doorShudder(0)).toBe(0);
    expect(Math.abs(doorShudder(4.5))).toBeLessThan(1e-6);
    expect(Math.max(...Array.from({ length: 500 }, (_, i) => Math.abs(doorShudder(i / 100))))).toBeLessThanOrEqual(0.08);
  });
  it('warms and cools the window, and ends dark', () => {
    expect(windowGlow(0)).toBe(0);
    expect(windowGlow(2)).toBeGreaterThan(0.5);
    expect(windowGlow(5.4)).toBe(0);
    expect(windowGlow(99)).toBe(0);
  });
  it('flickers the torch, kills it for a while and gives it back', () => {
    expect(torchGain(0)).toBe(1);
    expect(torchGain(5)).toBe(0);
    expect(torchGain(8.8)).toBe(1);
    expect(torchGain(100)).toBe(1);
  });
  it('thickens and thins the mist back to normal', () => {
    expect(mistScale(0)).toBe(1);
    expect(mistScale(10)).toBeCloseTo(2.15);
    expect(mistScale(30)).toBe(1);
  });
  it('reads from the active events, and nothing otherwise', () => {
    const s = newDirector(1);
    s.now = 1;
    expect(effectsAt(s, 1)).toMatchObject({ window: 0, fog: 1, torch: 1, door: 0 });
    s.active.push({ id: 'lamp-stutter', start: 0, duration: 2.8, params: { lamp: 1 } });
    expect(effectsAt(s, 1).lamps.has(1)).toBe(true);
    expect(effectsAt(s, 1).lamps.size).toBe(1);
  });
});

describe('the director', () => {
  it('does nothing while blocked', () => {
    const s = newDirector(3);
    const before = JSON.stringify(toSave(s));
    for (let t = 30; t < 300; t += 0.1) step(s, snap({ played: t, blocked: true, ...wander(t) }), 0.1);
    expect(JSON.stringify(toSave(s))).toBe(before);
    expect(s.tension).toBe(0);
  });

  it('plays the same village for the same seed, and not the same for every seed', () => {
    const play = (seed: number) => run(newDirector(seed), 560, wander, 0.1, 20).map((l) => `${l.id}@${l.at.toFixed(1)}`);
    expect(play(11)).toEqual(play(11));
    const all = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => play(seed).join(','));
    expect(new Set(all).size).toBeGreaterThan(1);
  });

  it('keeps its promises on every seed: counts, quiet, one at a time, start and end of the clock', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const s = newDirector(seed);
      const at = (t: number) => ({ ...wander(t), story: { flashlightOn: t > 100 } });
      const log = run(s, 600, at, 0.1);
      for (const def of EVENTS) expect(log.filter((l) => l.id === def.id).length).toBeLessThanOrEqual(def.max);
      for (const l of log) {
        expect(l.at).toBeGreaterThanOrEqual(FAIR.firstQuiet);
        expect(600 - l.at).toBeGreaterThan(FAIR.lastQuiet);
      }
      for (let i = 1; i < log.length; i++) {
        const before = log[i - 1];
        expect(log[i].at).toBeGreaterThanOrEqual((before.end ?? before.at) + DIRECTOR.gap[eventById(before.id).intensity] - 0.11);
      }
      expect(s.active.length).toBeLessThanOrEqual(1);
    }
  });

  it('never starts more than the phase ceiling, and nothing that needs the torch without it', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = newDirector(seed);
      // No flashlight yet: phase 0, a ceiling of 1.
      // Stops short of the last six minutes, which are phase 2 whatever has been found.
      const log = run(s, 200, (t) => ({ ...wander(t), story: { hasFlashlight: false } }), 0.1);
      for (const l of log) expect(eventById(l.id).intensity).toBeLessThanOrEqual(1);
      expect(log.some((l) => l.id === 'torch-stutter' || l.id === 'footsteps-behind')).toBe(false);
    }
  });

  it('goes quiet after the bell, and in the ending', () => {
    const s = newDirector(2);
    expect(run(s, 300, (t) => ({ ...wander(t), story: { bellRung: true } }), 0.1, 30)).toEqual([]);
  });

  it('is quiet for the gap after an event, then allowed again', () => {
    const s = newDirector(4);
    s.now = 100;
    s.lastEnd = { at: 95, intensity: 2 };
    expect(quietOver(s)).toBe(false);
    s.now = 116;
    expect(quietOver(s)).toBe(true);
  });

  it('does not repeat a family three times running', () => {
    const s = newDirector(6);
    s.recent = ['A', 'A', 'A'];
    s.now = 100;
    const here = snap({ x: -24.5, z: -1.5, yaw: lookAt(-24.5, -1.5, -25, -1.5) });
    expect(candidates(s, here).map((e) => e.id)).not.toContain('lamp-stutter');
    s.recent = ['A', 'B', 'A'];
    expect(candidates(s, here).map((e) => e.id)).toContain('lamp-stutter');
  });

  it('cuts the chance of an event each time it has already happened', () => {
    const s = newDirector(1);
    const def = eventById('lamp-stutter');
    const first = weight(s, def);
    s.counts['lamp-stutter'] = 1;
    expect(weight(s, def)).toBeCloseTo(first * DIRECTOR.repeat);
    s.counts['lamp-stutter'] = 2;
    expect(weight(s, def)).toBeCloseTo(first * DIRECTOR.repeat ** 2);
  });

  it('never lets an event share a channel with a running one', () => {
    const s = newDirector(8);
    s.now = 100;
    const here = snap({ x: -24.5, z: -1.5, yaw: lookAt(-24.5, -1.5, -25, -1.5) });
    start(s, here, eventById('lamp-stutter'), true);
    expect(candidates(s, here).map((e) => e.id)).not.toContain('lamp-stutter');
  });
});

describe('A1 the lamp stutters', () => {
  const lamp = LAMPS[0];
  const near = (over = {}) => snap({ x: lamp[0] + 4, z: lamp[1], yaw: lookAt(lamp[0] + 4, lamp[1], lamp[0], lamp[1]), ...over });
  const ctx = (s: DirectorState, sn: Snapshot) => ({ s, snap: sn, now: sn.played });
  it('needs a burning lamp, close, in view', () => {
    const s = newDirector(1);
    expect(lampToStutter(ctx(s, near()))).toBe(0);
    expect(lampToStutter(ctx(s, near({ yaw: Math.PI })))).toBeNull(); // looking away
    expect(lampToStutter(ctx(s, near({ x: lamp[0] + 12 })))).toBeNull(); // too far
    expect(lampToStutter(ctx(s, snap({ x: 7, z: -3, yaw: lookAt(7, -3, 7, -7) })))).toBeNull(); // lamp 2 is not one of the lit ones
  });
  it('once for each lamp, twice a run', () => {
    const s = newDirector(1);
    s.now = 100;
    expect(start(s, near(), eventById('lamp-stutter'))).not.toBeNull();
    expect(lampToStutter(ctx(s, near()))).toBeNull();
    expect(s.lampsUsed).toEqual([0]);
  });
});

describe('A2 the church knocks', () => {
  const door = CHURCH_DOOR_OUTSIDE;
  const here = (over = {}) => snap({ x: door.x - 2, z: door.z + 2, yaw: lookAt(door.x - 2, door.z + 2, door.x, door.z), ...over });
  const eligible = (sn: Snapshot) => eventById('church-knock').eligible({ s: newDirector(1), snap: sn, now: sn.played });
  it('needs the door shut, no key, and the player close and looking', () => {
    expect(eligible(here())).toBe(true);
    expect(eligible(here({ story: { churchOpen: true } }))).toBe(false);
    expect(eligible(here({ story: { hasKey: true } }))).toBe(false);
    expect(eligible(here({ yaw: Math.PI }))).toBe(false);
    expect(eligible(here({ x: door.x - 12 }))).toBe(false);
    expect(eligible(here({ played: 10 }))).toBe(false);
  });
});

describe('A3 the room remembers you', () => {
  const mem = (inside: number, leftAt: number | null, over: Over = {}) => {
    const s = newDirector(1);
    s.rooms['house-a'] = { inside, leftAt };
    const sn = snap({ played: 200, x: -30, z: 0, ...over });
    return { s, c: { s, snap: sn, now: 200 } };
  };
  it('waits for a long enough stay, a long enough absence, and the player to be away', () => {
    expect(roomToChange(mem(30, 100).c)).toEqual({ house: 'house-a', kind: 'chair' });
    expect(roomToChange(mem(10, 100).c)).toBeNull(); // did not stay
    expect(roomToChange(mem(30, 160).c)).toBeNull(); // only 40 s ago
    expect(roomToChange(mem(30, null).c)).toBeNull(); // still inside
    expect(roomToChange(mem(30, 100, { x: -10, z: -8, zone: 'main-street', yaw: lookAt(-10, -8, -10, -14) }).c)).toBeNull(); // watching the door
  });
  it('changes a different thing the second time, and never the same house twice running', () => {
    const { s, c } = mem(30, 100);
    s.now = 200;
    start(s, c.snap, eventById('room-remembers'));
    expect(s.changes).toEqual([{ house: 'house-a', kind: 'chair' }]);
    s.rooms['house-a'] = { inside: 30, leftAt: 100 };
    expect(roomToChange(c)).toBeNull(); // House B has not been visited, House A just changed
    s.rooms['house-b'] = { inside: 30, leftAt: 100 };
    expect(roomToChange(c)).toEqual({ house: 'house-b', kind: 'chair' });
  });
  it('tracks the stay as the player walks in and out', () => {
    const s = newDirector(1);
    for (let t = 0; t < 30; t += 0.5) step(s, snap({ played: t, x: -10, z: -14, speed: 0 }), 0.5);
    expect(s.rooms['house-a'].inside).toBeGreaterThanOrEqual(29);
    expect(s.rooms['house-a'].leftAt).toBeNull();
    step(s, snap({ played: 31, x: -30, z: 0 }), 0.5);
    expect(s.rooms['house-a'].leftAt).toBe(31);
  });
});

describe('B1 footsteps behind you', () => {
  it('queues footfalls behind a walking player and stops when they turn round', () => {
    const s = newDirector(1);
    s.tension = 60;
    s.uneasy = 1;
    s.walked = 5;
    // A straight walk west along the main street, long enough to have a trail.
    const walk = (t: number, yaw = Math.PI / 2) => snap({ played: 100 + t, left: 400, x: -2 - t * 3, z: 4, yaw, speed: 3 });
    for (let t = 0; t < 6; t += 0.1) step(s, walk(t), 0.1);
    s.walked = 5;
    start(s, walk(6), eventById('footsteps-behind'), true);
    const got = [] as ReturnType<typeof takeSteps>;
    for (let t = 6; t < 12; t += 0.1) {
      step(s, walk(t), 0.1);
      got.push(...takeSteps(s));
    }
    expect(got.length).toBeGreaterThanOrEqual(3);
    for (const g of got) {
      expect(g.x).toBeGreaterThan(-2 - 12 * 3 + 1); // behind, not ahead: the player is heading to -x
      expect(Math.hypot(g.x - (-2 - 12 * 3), g.z - 4)).toBeGreaterThan(3);
    }
    // Turning to face it ends it, and says nothing more.
    const facing = (t: number) => walk(t, -Math.PI / 2);
    step(s, facing(12), 0.1);
    expect(s.active).toHaveLength(0);
  });
  it('plays one late step when he stops, and ends if he stays still', () => {
    const s = newDirector(1);
    const walk = (t: number) => snap({ played: 100 + t, left: 400, x: -2 - t * 3, z: 4, yaw: Math.PI / 2, speed: 3 });
    for (let t = 0; t < 6; t += 0.1) step(s, walk(t), 0.1);
    start(s, walk(6), eventById('footsteps-behind'), true);
    step(s, walk(6.1), 0.1);
    takeSteps(s);
    const still = (t: number) => snap({ played: 100 + t, left: 400, x: -20, z: 4, yaw: Math.PI / 2, speed: 0 });
    step(s, still(6.2), 0.1);
    expect(takeSteps(s)).toHaveLength(1);
    for (let t = 6.3; t < 16; t += 0.1) step(s, still(t), 0.1);
    expect(s.active).toHaveLength(0);
    expect(takeSteps(s)).toHaveLength(0);
  });
  it('finds a point back along the path', () => {
    const s = newDirector(1);
    s.trail = [0, 1, 2, 3, 4, 5].map((x) => ({ x, z: 0 }));
    const p = trailBack(s, 3, { x: 6, z: 0 });
    expect(p.x).toBeCloseTo(3);
    expect(trailBack(s, 100, { x: 6, z: 0 }).x).toBe(0);
  });
});

describe('B4 the lit window', () => {
  const dx = HOUSE_C_FRONT.x;
  const dz = HOUSE_C_FRONT.z;
  // The street side of House C is towards the north (smaller z).
  const eligible = (over: Over = {}) => {
    const x = dx;
    const z = dz - 18;
    const sn = snap({ played: 120, x, z, yaw: lookAt(x, z, dx, dz), ...over });
    return eventById('lit-window').eligible({ s: newDirector(1), snap: sn, now: sn.played });
  };
  it('shows only from the street, at a distance, in view, before the power', () => {
    expect(eligible()).toBe(true);
    expect(eligible({ story: { generatorOn: true } })).toBe(false);
    expect(eligible({ yaw: 0 })).toBe(false); // looking away from the house
    expect(eligible({ z: dz - 5, yaw: lookAt(dx, dz - 5, dx, dz) })).toBe(false); // too close
    expect(eligible({ z: dz + 20, yaw: lookAt(dx, dz + 20, dx, dz) })).toBe(false); // the wrong side of the house
  });
});

describe('E1 the torch stutters, E4 the mist', () => {
  it('needs the torch lit, in the dark, for a few seconds', () => {
    const s = newDirector(1);
    const def = eventById('torch-stutter');
    const sn = snap({ story: { flashlightOn: true }, zone: 'dark-lane', x: 0, z: -9 });
    expect(def.eligible({ s, snap: sn, now: 100 })).toBe(false);
    s.darkTorch = 5;
    expect(def.eligible({ s, snap: sn, now: 100 })).toBe(true);
    expect(def.eligible({ s, snap: { ...sn, hostileDistance: 8 }, now: 100 })).toBe(false);
    expect(def.eligible({ s, snap: { ...sn, left: 60 }, now: 100 })).toBe(false);
  });
  it('counts torch time only in the dark places, and lets it drain away outside them', () => {
    const s = newDirector(1);
    for (let t = 0; t < 6; t += 0.5) step(s, snap({ played: 50 + t, x: 0, z: -9, story: { flashlightOn: true } }), 0.5);
    expect(s.darkTorch).toBeGreaterThanOrEqual(5.5);
    for (let t = 6; t < 12; t += 0.5) step(s, snap({ played: 50 + t, x: 0, z: 4, story: { flashlightOn: true } }), 0.5);
    expect(s.darkTorch).toBe(0);
  });
  it('mist needs the fountain, time played and tension', () => {
    const s = newDirector(1);
    const def = eventById('mist-comes-in');
    const sn = snap({ played: 200, x: 3, z: 3 });
    expect(def.eligible({ s, snap: sn, now: 200 })).toBe(false);
    s.tension = 40;
    expect(def.eligible({ s, snap: sn, now: 200 })).toBe(true);
    expect(def.eligible({ s, snap: { ...sn, played: 60, x: 3, z: 3 }, now: 60 })).toBe(false);
    expect(def.eligible({ s, snap: snap({ played: 200, x: -20, z: 5 }), now: 200 })).toBe(false);
  });
});

describe('every approved event can be started, runs and ends', () => {
  const all: EventId[] = EVENTS.map((e) => e.id);
  it.each(all)('%s', (id) => {
    const s = newDirector(9);
    s.now = 100;
    const sn = snap({ played: 100, x: -24, z: -1.5, story: { flashlightOn: true } });
    const a = start(s, sn, eventById(id), true);
    expect(a).not.toBeNull();
    expect(s.counts[id]).toBe(1);
    // Runs to its end in a place where it would not end early.
    for (let t = 100; t < 100 + 40; t += 0.1) step(s, { ...sn, played: t, left: 400, speed: 0 }, 0.1);
    expect(s.active).toHaveLength(0);
    expect(s.lastEnd).not.toBeNull();
  });
  it('the list is the seven that were approved, and nothing hostile', () => {
    expect(all.sort()).toEqual(['church-knock', 'footsteps-behind', 'lamp-stutter', 'lit-window', 'mist-comes-in', 'room-remembers', 'torch-stutter']);
    expect(EVENTS.every((e) => e.intensity <= 2)).toBe(true);
  });
});

describe('saving', () => {
  const played = () => {
    const s = newDirector(77);
    run(s, 300, (t) => ({ ...wander(t), story: { flashlightOn: t > 100 } }), 0.1, 20);
    start(s, snap({ played: 320, x: -10, z: -14 }), eventById('room-remembers'), true);
    return s;
  };
  it('round-trips what happened and where the random sequence is', () => {
    const s = played();
    const saved = JSON.parse(JSON.stringify(toSave(s)));
    expect(validDirector(saved)).toBe(true);
    const back = fromSave(saved);
    expect(back.rng).toBe(s.rng);
    expect(back.counts).toEqual(s.counts);
    expect(back.changes).toEqual(s.changes);
    expect(back.lampsUsed).toEqual(s.lampsUsed);
    expect(back.active).toEqual([]);
    expect(draw(back)).toBe(draw(s));
  });
  it('carries on from a save without repeating what was used up', () => {
    const s = played();
    const back = fromSave(toSave(s));
    const log = run(back, 250, (t) => ({ ...wander(t), story: { flashlightOn: true } }), 0.1, 320);
    for (const def of EVENTS) expect((back.counts[def.id] ?? 0)).toBeLessThanOrEqual(def.max);
    expect(log.every((l) => (s.counts[l.id] ?? 0) < eventById(l.id).max)).toBe(true);
  });
  const base = () => ({ version: 1, story: newStory(), checkpoint: { x: 0, z: 0, yaw: 0 } });
  it('accepts a save from before the director, and one with it', () => {
    expect(parseSave(JSON.stringify(base()))).not.toBeNull();
    expect(parseSave(JSON.stringify({ ...base(), director: toSave(newDirector(5)) }))).not.toBeNull();
  });
  it('rejects a damaged director', () => {
    const good = toSave(played());
    const bad: unknown[] = [
      null,
      'x',
      { ...good, seed: -1 },
      { ...good, rng: 1.5 },
      { ...good, tension: 101 },
      { ...good, counts: { 'lamp-stutter': 99 } },
      { ...good, counts: { 'not-an-event': 1 } },
      { ...good, recent: ['A', 'A', 'A', 'A'] },
      { ...good, recent: ['Z'] },
      { ...good, lastEnd: { at: -1, intensity: 1 } },
      { ...good, lampsUsed: [2] },
      { ...good, lampsUsed: [0, 0] },
      { ...good, changes: [{ house: 'house-z', kind: 'chair' }] },
      { ...good, changes: [{ house: 'house-a', kind: 'chair' }, { house: 'house-a', kind: 'chair' }] },
      { ...good, lastChangeHouse: 'garage' },
      { ...good, uneasy: -2 },
    ];
    for (const director of bad) {
      expect(validDirector(director)).toBe(false);
      expect(parseSave(JSON.stringify({ ...base(), director }))).toBeNull();
    }
    // Counts that disagree with what was changed.
    expect(validDirector({ ...good, counts: { ...good.counts, 'room-remembers': 2 } })).toBe(false);
  });
});

describe('what the director may and may not sound like', () => {
  it('uses only the approved step recordings, placed in space, and nothing new', () => {
    for (const surface of ['cobble', 'stone', 'wood', 'mud']) {
      const alias = SOUNDS[`behind.${surface}`];
      expect(alias.files).toEqual(SOUNDS[`step.${surface}`].files);
      expect(alias.spatial).toBeTruthy();
      expect(behindOf(`behind.${surface}`)).toBe(`step.${surface}`);
      expect(APPROVED_SOUNDS.has(behindOf(`behind.${surface}`)!)).toBe(true);
      expect((MIX as Record<string, unknown>)[`behind.${surface}`]).toBeUndefined();
    }
    expect(behindOf('step.cobble')).toBeNull();
    // The movement sounds are still approved, and the director did not add any.
    for (const id of ['player.breath', 'player.cloth', 'player.land', 'step.cobble', 'step.mud', 'step.stone', 'step.wood']) expect(APPROVED_SOUNDS.has(id), id).toBe(true);
  });
});

describe('quiet changes to rooms', () => {
  const chair = (tag: string) => PROPS.find((p) => p.tag === tag)!;
  it('draw a chair back a little and turn it, only once its change has been made', () => {
    const p = chair('house-a.chair');
    expect(changedProp(p, [])).toBe(p);
    expect(changedProp(p, [{ house: 'house-b', kind: 'chair' }])).toBe(p);
    const moved = changedProp(p, [{ house: 'house-a', kind: 'chair' }]);
    expect(Math.hypot(moved.x - p.x, moved.z - p.z)).toBeCloseTo(CHANGE.chairBack);
    expect(moved.yaw - p.yaw).toBeCloseTo(CHANGE.chairTurn);
    expect(CHANGE.chairBack).toBeLessThanOrEqual(0.4);
  });
  it('moves the chair away from the table, towards the wall behind it', () => {
    for (const house of ['house-a', 'house-b'] as const) {
      const p = chair(`${house}.chair`);
      const moved = changedProp(p, [{ house, kind: 'chair' }]);
      const table = PROPS.find((t) => t.model === 'PROP_Table' && Math.hypot(t.x - p.x, t.z - p.z) < 2)!;
      expect(Math.hypot(moved.x - table.x, moved.z - table.z)).toBeGreaterThan(Math.hypot(p.x - table.x, p.z - table.z));
    }
  });
  it('turn the radio only in House A, and only once told to', () => {
    expect(radioTurn([])).toBe(0);
    expect(radioTurn([{ house: 'house-a', kind: 'chair' }])).toBe(0);
    expect(radioTurn([{ house: 'house-a', kind: 'radio' }])).toBe(CHANGE.radioTurn);
  });
});
