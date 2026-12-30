import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BAZOOKA } from '../../src/core/combat/config';
import { aim, intoSphere } from '../../src/core/combat/hitscan';
import { trace } from '../../src/levels/level01/aiming';
import { launch, rockets, stepRockets } from '../../src/levels/level01/rockets';
import { bullets } from '../../src/levels/level01/targets';
import { createWatcher, updateWatcher, type World } from '../../src/levels/level01/watcher/brain';
import { watcherBody, watcherHead } from '../../src/levels/level01/watcher/encounter';
import { hitsLeft } from '../../src/levels/level01/watcher/power';
import { magnification, scope, scoped, stepScope, zoomedFov } from '../../src/player/scope';

const stand = (x: number, z: number) => {
  Object.assign(watcherBody, { x, z, radius: 0.45 });
  Object.assign(watcherHead, { x, y: 1.9, z, radius: 0.27 });
};
const fly = () => { for (let i = 0; i < 200 && rockets.length; i++) stepRockets(1 / 60); };
const eye = { x: -20, y: 1.6, z: 4 };
/** From the eye to a height on something 8 m along +X. */
const at = (y: number) => aim(-Math.PI / 2, Math.atan2(y - eye.y, 8));

beforeEach(() => {
  rockets.length = 0;
  Object.assign(bullets, { hits: 0, blasts: 0, headshots: 0 });
  stand(-12, 4);
});
afterEach(() => {
  Object.assign(watcherBody, { x: 1e6, z: 1e6, radius: 0 });
  watcherHead.radius = 0;
});

describe('the scope', () => {
  it('goes to four times and back, and at once for less motion', () => {
    scope.wanted = true;
    stepScope(BAZOOKA.scope.seconds / 2, false);
    expect(scoped()).toBe(false);
    stepScope(BAZOOKA.scope.seconds, false);
    expect(scoped()).toBe(true);
    expect(magnification()).toBe(4);
    scope.wanted = false;
    stepScope(0.001, true);
    expect(scope.amount).toBe(0);
    expect(zoomedFov(70, 1)).toBeCloseTo(70);
    expect(Math.tan((zoomedFov(70, 4) * Math.PI) / 360) * 4).toBeCloseTo(Math.tan((70 * Math.PI) / 360));
  });
});

describe('a shot to the head', () => {
  it('meets a sphere where it should', () => {
    const ball = { x: 0, y: 0, z: -5, radius: 1 };
    expect(intoSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, ball, 10)).toBeCloseTo(4);
    expect(intoSphere({ x: 0, y: 1.1, z: 0 }, { x: 0, y: 0, z: -1 }, ball, 10)).toBeNull();
    expect(intoSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, ball, 10)).toBeNull();
    expect(intoSphere({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, ball, 3)).toBeNull();
  });

  it('tells the head from the chest, and sees nothing of one that is not there', () => {
    expect(trace(eye, at(1.9), 60)).toMatchObject({ id: 'watcher', head: true });
    expect(trace(eye, at(1.2), 60)).toMatchObject({ id: 'watcher', head: false });
    Object.assign(watcherBody, { radius: 0 });
    expect(trace(eye, at(1.9), 60).head).toBe(false);
  });

  it('counts once, as a headshot and not as a blast too, at either speed', () => {
    for (const speed of [BAZOOKA.speed, BAZOOKA.scope.speed]) {
      Object.assign(bullets, { blasts: 0, headshots: 0 });
      launch(eye, at(1.9), 60, speed);
      fly();
      expect(bullets).toMatchObject({ blasts: 0, headshots: 1 });
      launch(eye, at(1.2), 60, speed);
      fly();
      expect(bullets).toMatchObject({ blasts: 1, headshots: 1 });
    }
  });

  it('is judged where the head is when the rocket gets there', () => {
    launch(eye, at(1.9), 60);
    stepRockets(1 / 60);
    stand(-12, 12);
    fly();
    expect(bullets).toMatchObject({ blasts: 0, headshots: 0 });
  });

  it('takes all of its Resolve: killed when it can be, otherwise driven off', () => {
    const world = { navigator: { path: () => null, clear: () => true, setColliders() {} }, colliders: [], bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }, lines: { walls: [], cover: [] }, hiding: [] } as unknown as World;
    const player = { x: 0, z: -12, yaw: Math.PI, crouching: false, sprinting: false, flashlightOn: false, flare: false, hiddenIn: null };
    for (const mortal of [false, true]) {
      const w = Object.assign(createWatcher(2), { present: true, stage: 'hunting' as const, state: 'attack' as const, brace: 2, lastKnown: { x: 0, z: -12 } });
      const events = updateWatcher(w, { player, stage: 'hunting', mortal, stimuli: [{ kind: 'blast', head: true }] }, world, 1 / 60);
      expect(events).toContain(mortal ? 'killed' : 'driven');
      expect(w).toMatchObject({ resolve: 0, blow: { head: true } });
    }
    expect(hitsLeft(100).rockets).toBe(3);
  });
});
