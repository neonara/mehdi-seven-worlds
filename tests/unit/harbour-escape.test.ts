import { beforeEach, describe, expect, it } from 'vitest';
import { useApp } from '../../src/core/appStore';
import { moveWithCollision } from '../../src/core/collision';
import { blocksAt, type Banded } from '../../src/core/terrain';
import { createPlaceSound, type PlaceNow } from '../../src/levels/level02/audio/place';
import { newChoir, stepChoir, wayBack, type Choir, type Sense } from '../../src/levels/level02/choir/brain';
import { CHOIR, DRIVEN, ESCAPE, POSTS } from '../../src/levels/level02/choir/choir.config';
import { liveEscape, stepEscape } from '../../src/levels/level02/choir/escape';
import { harbourWalls, liveChoir, resetChoir, tickChoir } from '../../src/levels/level02/choir/live';
import { BOUNDS, COLLIDERS, LEVEL, RUSH, SHELTERS } from '../../src/levels/level02/harbour.config';
import { breach, livePool, poolDepth, stepPool, turnSluice, type Pool } from '../../src/levels/level02/pool';
import { newQuest } from '../../src/levels/level02/quest/quest';
import { isSave } from '../../src/levels/level02/quest/save';
import { useQuest } from '../../src/levels/level02/quest/store';
import { harbourClock } from '../../src/levels/level02/store';
import { placePlayer } from '../../src/player/body';
import { useVitals } from '../../src/player/vitals';

const DT = 1 / 60;
const dry: Pool = { shut: true, level: LEVEL.pool, drain: 0 };
const THREE = POSTS.filter((p) => p.group === 'cannery');

describe('the sea coming back in', () => {
  const after = (seconds: number, sea: number) => {
    let p = breach(dry);
    for (let t = 0; t < seconds; t += DT) p = stepPool(p, sea, DT);
    return p;
  };
  it('is up to his shins within a second, slow after that, and never over the sea', () => {
    expect(poolDepth(after(1, 0.9))).toBeGreaterThan(0.3);
    // Ten seconds before he would be out of his depth.
    expect(poolDepth(after(10, 0.9))).toBeLessThan(0.75);
    let was = -Infinity;
    for (let t = 0; t < 40; t += 0.5) {
      const { level } = after(t, -0.4);
      expect(level).toBeGreaterThanOrEqual(was);
      expect(level).toBeLessThanOrEqual(-0.4);
      was = level;
    }
  });
  it('ends as an open sluice, which goes with the tide and can be shut again', () => {
    const p = after(40, -0.4);
    expect(p).toEqual({ shut: false, level: -0.4, drain: 0 });
    expect(turnSluice(p, true, 'low', -0.4).drain).toBeGreaterThan(0);
    expect(RUSH.at(-1)!.depth).toBe(Infinity);
  });
});

describe('those who come up out of it', () => {
  const active = { beach: false, quay: false, cannery: true, causeway: false, stair: false };
  const sense = (patch: Partial<Sense> = {}): Sense => ({ x: -16, z: -10.6, y: LEVEL.pool, turn: null, yaw: 0, lantern: true, beacon: null, active, busy: false, roof: true, escape: 0, ...patch });
  const under = () => stepChoir(newChoir(harbourWalls.ground), sense({ active: { ...active, cannery: false }, escape: null }), DT, harbourWalls).choir;
  const play = (c: Choir, seconds: number, how: (t: number) => Partial<Sense>, each?: (c: Choir, t: number) => void) => {
    let reached: string | null = null;
    for (let t = 0; t < seconds && !reached; t += DT) {
      ({ choir: c, reached } = stepChoir(c, sense({ escape: t, ...how(t) }), DT, harbourWalls));
      each?.(c, t);
    }
    return { c, reached };
  };
  const mine = (c: Choir) => c.members.filter((m) => m.group === 'cannery');

  it('three, one after the other, each slowly and harmless until it is up', () => {
    const up: Record<string, number> = {};
    play(under(), 4.2, () => ({ lantern: false, x: -21, z: -11 }), (c, t) => {
      for (const m of mine(c)) {
        if (m.state === 'here') up[m.id] ??= t;
        if (m.rising > 0) expect([m.x, m.z]).toEqual([THREE.find((p) => p.id === m.id)!.x, THREE.find((p) => p.id === m.id)!.z]);
      }
    });
    for (const p of THREE) expect(up[p.id], p.id).toBeCloseTo(p.comes!, 1);
    expect(new Set(Object.values(up).map((t) => t.toFixed(1))).size).toBe(3);
  });
  it('nobody is taken in the first two seconds, wherever they stand', () => {
    for (let x = -21.5; x <= -10.5; x += 1) for (let z = -11.5; z <= -1; z += 1) expect(play(under(), 0.6 + ESCAPE.rise, () => ({ x, z, lantern: false })).reached, `${x} ${z}`).toBeNull();
  });
  it('none comes up on top of the player', () => {
    const p = THREE[0];
    expect(mine(play(under(), 1.5, () => ({ x: p.x, z: p.z })).c).find((m) => m.id === p.id)!.state).toBe('gone');
  });
  it('the lantern holds them and drives them under, once they are up', () => {
    // On the floor in front of the steps, facing the door, with only that one about.
    const alone = { ...under(), members: under().members.map((m) => (m.id === 'steps' ? m : { ...m, left: 999 })) };
    const c = play(alone, 1.2 + ESCAPE.rise + DRIVEN.after - 0.2, () => ({ z: -7, yaw: Math.PI })).c;
    expect(c.members.find((m) => m.id === 'steps')).toMatchObject({ state: 'here', x: -15.7, z: -3.4 });
    expect(play(alone, 1.2 + ESCAPE.rise + DRIVEN.after + 0.3, () => ({ z: -7, yaw: Math.PI })).c.members.find((m) => m.id === 'steps')!.state).toBe('gone');
  });
  it('they keep to the water: never up into the yard, and gone once the player is there', () => {
    const { c, reached } = play(under(), 20, () => ({ x: -16, z: -0.2, y: 1.1, lantern: false }), (now) => {
      for (const m of mine(now)) if (m.state === 'here') expect(m.z).toBeLessThanOrEqual(-1.2);
    });
    expect(reached).toBeNull();
    expect(mine(play(c, 0.1, () => ({ active: { ...active, cannery: false }, escape: null })).c).every((m) => m.state === 'gone')).toBe(true);
    expect(stepEscape(3, { x: -16, z: ESCAPE.out + 0.1 }, DT)).toBeNull();
    expect(stepEscape(3, { x: -16, z: -8 }, DT)).toBeGreaterThan(3);
    expect(stepEscape(null, { x: -16, z: -8 }, DT)).toBeNull();
  });
  it('they wade, slower than on dry ground but a little faster than a wading player', () => {
    livePool.p = { ...dry, level: LEVEL.pool + 0.5 };
    expect(harbourWalls.pace({ x: -16, z: -8 })).toBeLessThan(1);
    expect(CHOIR.speed).toBeGreaterThan(3.2);
  });
  it('being held costs ground: back from the door', () => {
    expect(wayBack({ x: -16, z: -5 }).z).toBeLessThan(0);
  });
});

describe('in the game', () => {
  beforeEach(() => {
    useApp.setState({ phase: 'playing' });
    harbourClock.played = 20;
    harbourClock.running = true;
    livePool.p = dry;
    useVitals.getState().reset(100);
    resetChoir();
    placePlayer(-16, -10.6, 0, 0, LEVEL.pool);
    useQuest.setState({ q: { ...newQuest(), bottles: ['b1'], lantern: true, office: true, beacon: true }, card: null, target: 'paraffin', sluiceShut: true });
  });
  it('taking the paraffin breaks the sluice, and what is saved is a dry start at the door', () => {
    useQuest.getState().act();
    expect(livePool.p.rush).toBe(true);
    expect(liveEscape.since).toBe(0);
    expect(useQuest.getState().sluiceShut).toBe(false);
    const c = useQuest.getState().checkpoint!;
    expect(c).toMatchObject({ id: 'C3', pool: { shut: false, level: -0.4, drain: 0 } });
    expect(isSave({ version: 1, checkpoint: c, deaths: 0 })).toBe(true);
    resetChoir();
    expect(liveEscape.since).toBeNull();
  });
  it('without the lantern the sea still comes, but nothing in it', () => {
    useQuest.setState({ q: { ...useQuest.getState().q, lantern: false } });
    useQuest.getState().act();
    for (let t = 0; t < 6; t += DT) tickChoir(DT, COLLIDERS);
    expect(liveChoir.c.members.some((m) => m.group === 'cannery' && m.state === 'here')).toBe(false);
  });
  it('the approved flood sound is heard once, as it breaks', () => {
    const s = createPlaceSound();
    const now = (pool: Pool): PlaceNow => ({ q: newQuest(), target: null, hold: 0, sluiceShut: pool.shut, pool, tide: 'low', wet: 'dry' });
    s.update(now(dry), DT);
    expect(s.update(now(breach(dry)), DT).play.map((p) => p.id)).toEqual(['harbour.flood']);
    expect(s.update(now(breach(dry)), DT).play).toEqual([]);
  });
});

describe('the edge of the lower floor', () => {
  const walk = (x: number, z: number, dx: number, dz: number, feet: number) => {
    const solid = COLLIDERS.filter((c) => blocksAt(c as Banded, feet));
    let at = { x, z };
    for (let i = 0; i < 300; i++) at = moveWithCollision(at, { x: dx * 0.05, z: dz * 0.05 }, 0.35, solid, BOUNDS);
    return at;
  };
  it('is solid from below on its three sides, open up the steps and from the yard', () => {
    expect(walk(-12, -10, 0, -1, LEVEL.pool).z).toBeGreaterThan(-12);
    expect(walk(-20, -8, -1, 0, LEVEL.pool).x).toBeGreaterThan(-22);
    expect(walk(-12, -8, 1, 0, LEVEL.pool).x).toBeLessThan(-10);
    expect(walk(-16, -8, 0, 1, LEVEL.pool).z).toBeGreaterThan(0);
    expect(walk(-23, 1, 0, -1, LEVEL.harbour).z).toBeLessThan(-12);
    expect(SHELTERS.some((s) => s.x === -16)).toBe(true);
  });
});
