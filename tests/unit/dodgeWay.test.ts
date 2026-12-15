/** Which way a dodge goes: steered where steered, otherwise back, and away from a Watcher that back would run into. */
import { describe, expect, it } from 'vitest';
import { COMBAT } from '../../src/core/combat/config';
import { dodgeWay } from '../../src/core/combat/dodge';
import { targetVelocity } from '../../src/player/movement';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const DISTANCE = COMBAT.dodgeSpeed * COMBAT.dodgeTime;
const REACH = WATCHER.attack.reach;
const FROM = { x: 0, z: 0 };
const length = (v: { x: number; z: number }) => Math.hypot(v.x, v.z);
const dot = (a: { x: number; z: number }, b: { x: number; z: number }) => a.x * b.x + a.z * b.z;

/** Facing yaw 0 means facing -Z, so "straight back" is +Z. */
const BACK = { x: 0, z: 1 };
const FORWARD = { x: 0, z: -1 };
const RIGHT = { x: 1, z: 0 };
const LEFT = { x: -1, z: 0 };

/** The Watcher `metres` away, `degrees` round from straight back (0 = directly behind, 180 = directly ahead). */
const watcherAt = (degrees: number, metres: number = WATCHER.attack.range) => {
  const a = (degrees * Math.PI) / 180;
  // Round from +Z towards +X.
  return { x: Math.sin(a) * metres, z: Math.cos(a) * metres, reach: REACH };
};
const ends = (way: { x: number; z: number }, w: { x: number; z: number }) =>
  Math.hypot(way.x * DISTANCE - w.x, way.z * DISTANCE - w.z);

describe('an unsteered dodge', () => {
  it('goes straight back with no Watcher about', () => {
    expect(dodgeWay(BACK, false, FROM, null, DISTANCE)).toEqual(BACK);
  });

  it('goes straight back with the Watcher in front (whatever the angle ahead, back clears it)', () => {
    for (const degrees of [180, 160, 135, 120, 100]) {
      const w = watcherAt(degrees);
      const way = dodgeWay(BACK, false, FROM, w, DISTANCE);
      expect(way, `${degrees}`).toEqual(BACK);
      expect(ends(way, w)).toBeGreaterThan(REACH);
    }
  });

  it('goes straight back with the Watcher beside, on either side', () => {
    for (const degrees of [90, -90]) {
      const w = watcherAt(degrees);
      expect(dodgeWay(BACK, false, FROM, w, DISTANCE), `${degrees}`).toEqual(BACK);
    }
  });

  it('goes straight away from a Watcher directly behind, which back would run into', () => {
    const w = watcherAt(0);
    const way = dodgeWay(BACK, false, FROM, w, DISTANCE);
    expect(way.x).toBeCloseTo(0, 9);
    expect(way.z).toBeCloseTo(-1, 9);
    expect(ends(way, w)).toBeGreaterThan(REACH);
  });

  it('goes away from a Watcher behind and off to either side, wherever back would still leave it in reach', () => {
    for (const degrees of [10, 30, 45, -45, -30]) {
      const w = watcherAt(degrees);
      // Back alone would leave it in reach: this is a case the fix is for.
      expect(ends(BACK, w), `${degrees} back`).toBeLessThanOrEqual(REACH);
      const way = dodgeWay(BACK, false, FROM, w, DISTANCE);
      expect(length(way)).toBeCloseTo(1, 9);
      expect(ends(way, w), `${degrees} away`).toBeGreaterThan(REACH);
      // Straight away from it.
      expect(dot(way, { x: -Math.sin((degrees * Math.PI) / 180), z: -Math.cos((degrees * Math.PI) / 180) })).toBeCloseTo(1, 9);
    }
  });

  it('keeps going back when back clears the reach, however near behind the Watcher is, and changes only where it does not', () => {
    const changed: number[] = [];
    for (let degrees = -180; degrees <= 180; degrees += 5) {
      const w = watcherAt(degrees);
      const way = dodgeWay(BACK, false, FROM, w, DISTANCE);
      if (ends(BACK, w) > REACH) expect(way, `${degrees}`).toEqual(BACK);
      else changed.push(degrees);
      // Either way, the dodge ends out of reach.
      expect(ends(way, w), `${degrees}`).toBeGreaterThan(REACH);
    }
    // Only a cone behind the player (about 50 degrees either side), nothing beside or ahead.
    expect(Math.min(...changed)).toBeGreaterThanOrEqual(-60);
    expect(Math.max(...changed)).toBeLessThanOrEqual(60);
  });

  it('leaves a Watcher out of reach alone, close behind or not', () => {
    expect(dodgeWay(BACK, false, FROM, watcherAt(0, 5), DISTANCE)).toEqual(BACK);
    expect(dodgeWay(BACK, false, FROM, watcherAt(0, REACH + DISTANCE + 0.1), DISTANCE)).toEqual(BACK);
  });

  it('stays straight back when it cannot tell which way is away (on top of the Watcher)', () => {
    expect(dodgeWay(BACK, false, FROM, { x: 0, z: 0, reach: REACH }, DISTANCE)).toEqual(BACK);
  });

  it('works from anywhere, not just the origin', () => {
    const from = { x: -20, z: 4 };
    // Facing east (+X): back is -X. Watcher 1.2 m behind, to the west.
    const way = dodgeWay({ x: -1, z: 0 }, false, from, { x: -21.2, z: 4, reach: REACH }, DISTANCE);
    expect(way.x).toBeCloseTo(1, 9);
    expect(way.z).toBeCloseTo(0, 9);
  });
});

describe('a steered dodge', () => {
  it('goes where it is steered, whatever the Watcher does', () => {
    for (const degrees of [0, 20, 90, 180]) {
      const w = watcherAt(degrees);
      for (const steer of [FORWARD, RIGHT, LEFT, BACK, { x: 0.6, z: -0.8 }]) {
        const way = dodgeWay(steer, true, FROM, w, DISTANCE);
        expect(way.x).toBeCloseTo(steer.x, 9);
        expect(way.z).toBeCloseTo(steer.z, 9);
      }
    }
  });

  it('is the same unit direction the controller made before (targetVelocity, normalised)', () => {
    for (const yaw of [0, 0.7, -2.1, 3]) {
      for (const [right, forward] of [[1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
        const raw = targetVelocity(right, forward, yaw, 1);
        const old = { x: raw.x / Math.hypot(raw.x, raw.z), z: raw.z / Math.hypot(raw.x, raw.z) };
        const way = dodgeWay(raw, true, FROM, watcherAt(0), DISTANCE);
        expect(way.x).toBeCloseTo(old.x, 12);
        expect(way.z).toBeCloseTo(old.z, 12);
      }
    }
  });

  it('with the controller\'s own unsteered input and no Watcher, matches the old straight-back direction at any facing', () => {
    for (const yaw of [0, 1, -2, 2.5]) {
      const raw = targetVelocity(0, -1, yaw, 1);
      const way = dodgeWay(raw, false, FROM, null, DISTANCE);
      expect(way.x).toBeCloseTo(raw.x, 12);
      expect(way.z).toBeCloseTo(raw.z, 12);
    }
  });
});

describe('what a dodge is', () => {
  it('still covers two metres in 0.2 s, costs 25 and waits 0.55 s', () => {
    expect(DISTANCE).toBeCloseTo(2, 9);
    expect(COMBAT).toMatchObject({ dodgeTime: 0.2, dodgeSpeed: 10, dodgeCost: 25, dodgeCooldown: 0.55, dodgeEvade: 0.35 });
  });

  it('the Watcher\'s strike is as it was: stops 1.3 m off, reaches 1.6 m, 0.8 s warning, 35 damage', () => {
    expect(WATCHER.attack).toMatchObject({ range: 1.3, reach: 1.6, windup: 0.8, recover: 1.2, damage: 35 });
  });
});
