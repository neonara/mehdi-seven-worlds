import { describe, expect, it } from 'vitest';
import { createFootsteps } from '../../src/levels/level01/audio/scene';
import { COLLIDERS, collidersFor } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, SPAWN } from '../../src/levels/level01/level01.config';
import { MAX_FRAME, simulate } from '../../src/core/clock';
import { moveWithCollision, segmentHitsBox, type Collider } from '../../src/core/collision';
import { input, resetInput } from '../../src/core/input';
import { body, placePlayer } from '../../src/player/body';
import { fall, jumpSpeed } from '../../src/player/movement';
import { PLAYER } from '../../src/player/player.config';
import { createViewMotion } from '../../src/player/viewMotion';

/** One jump, stepped the way the controller steps it. */
function jump(fps: number) {
  let y = 0;
  let vy = jumpSpeed(PLAYER.jumpHeight, PLAYER.gravity);
  let peak = 0;
  let lowest = 0;
  let landings = 0;
  let airtime = 0;
  let time = 0;
  while (time < 2) {
    simulate(1 / fps, (dt) => {
      const next = fall(y, vy, PLAYER.gravity, dt);
      ({ y, vy } = next);
      time += dt;
      if (next.landed) {
        landings++;
        airtime = time;
      }
      peak = Math.max(peak, y);
      lowest = Math.min(lowest, y);
    });
  }
  return { y, vy, peak, lowest, landings, airtime };
}

describe('jumping', () => {
  const expected = (2 * jumpSpeed(PLAYER.jumpHeight, PLAYER.gravity)) / PLAYER.gravity;

  it.each([8, 30, 60, 144])('follows one arc and lands once at %i fps', (fps) => {
    const result = jump(fps);
    expect(result.peak).toBeGreaterThan(PLAYER.jumpHeight - 0.02);
    expect(result.peak).toBeLessThanOrEqual(PLAYER.jumpHeight + 1e-9);
    expect(Math.abs(result.airtime - expected)).toBeLessThan(1 / 60);
    expect(result).toMatchObject({ y: 0, vy: 0, lowest: 0, landings: 1 });
  });

  it('keeps the eyes under a doorway', () => {
    expect(PLAYER.eyeHeight + PLAYER.jumpHeight + 0.1).toBeLessThan(2.4);
  });

  it('rests on the ground, and a long stall cannot push anyone through it', () => {
    expect(fall(0, 0, PLAYER.gravity, 1)).toEqual({ y: 0, vy: 0, landed: false });
    expect(fall(0.4, -3, PLAYER.gravity, MAX_FRAME * 10)).toEqual({ y: 0, vy: 0, landed: true });
  });

  it('forgets a press on pause, and height when the player is placed', () => {
    input.jump = true;
    resetInput();
    expect(input.jump).toBe(false);
    Object.assign(body, { y: 0.3, vy: 2 });
    placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw);
    expect(body).toMatchObject({ y: 0, vy: 0 });
  });
});

describe('movement animation', () => {
  /** Walks a straight line and returns what the camera did. */
  function travel(speed: number, seconds = 3, grounded = true) {
    const view = createViewMotion();
    const frames = [];
    for (let i = 0; i <= seconds * 60; i++) frames.push(view.update((i * speed) / 60, 0, 1 / 60, grounded, false));
    const settled = frames.slice(60);
    const offsets = settled.map((f) => f.offset);
    return { swing: Math.max(...offsets) - Math.min(...offsets), fov: settled.at(-1)!.fov };
  }

  it('is still when standing, bobs when walking and more, with a wider view, when running', () => {
    const [standing, walking, running] = [travel(0), travel(PLAYER.walkSpeed), travel(PLAYER.sprintSpeed)];
    expect(standing).toEqual({ swing: 0, fov: 0 });
    expect(walking.swing).toBeGreaterThan(0.03);
    expect(walking.fov).toBeCloseTo(0, 5);
    expect(running.swing).toBeGreaterThan(walking.swing * 1.5);
    expect(running.fov).toBeGreaterThan(6);
  });

  it('does not bob in the air', () => {
    expect(travel(PLAYER.sprintSpeed, 3, false).swing).toBe(0);
  });

  it('dips on landing and comes back', () => {
    const view = createViewMotion();
    view.update(0, 0, 1 / 60, true, true);
    const offsets = Array.from({ length: 30 }, () => view.update(0, 0, 1 / 60, true, false).offset);
    expect(Math.min(...offsets)).toBeLessThan(-0.07);
    expect(offsets.at(-1)).toBeCloseTo(0, 5);
  });

  it('makes no footsteps in the air, and no burst of them on landing', () => {
    const steps = createFootsteps();
    const at = (i: number, grounded: boolean) => steps.update(SPAWN.x + (i * 5.4) / 60, SPAWN.z, 1 / 60, grounded);
    for (let i = 0; i < 60; i++) at(i, true);
    const airborne = Array.from({ length: 90 }, (_, i) => at(60 + i, false));
    expect(airborne.every((step) => step === null)).toBe(true);
    const after = Array.from({ length: 20 }, (_, i) => at(150 + i, true)).filter(Boolean);
    expect(after.length).toBeLessThanOrEqual(1);
  });
});

describe('running into things', () => {
  const overlap = (p: { x: number; z: number }, colliders: readonly Collider[]) => {
    const free = moveWithCollision(p, { x: 0, z: 0 }, PLAYER.radius, colliders, BOUNDS);
    return Math.hypot(free.x - p.x, free.z - p.z);
  };

  it.each([
    ['door shut, gate shut', collidersFor({ churchOpen: false, escaped: false })],
    ['door open, gate shut', COLLIDERS],
    ['door open, gate open', collidersFor({ churchOpen: true, escaped: true })],
  ])('never passes through anything: %s', (_label, colliders) => {
    let worst = 0;
    let crossed = 0;
    let runs = 0;
    for (const target of colliders) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
        let p = { x: target.x + Math.sin(angle) * 9, z: target.z + Math.cos(angle) * 9 };
        if (p.x < BOUNDS.minX || p.x > BOUNDS.maxX || p.z < BOUNDS.minZ || p.z > BOUNDS.maxZ) continue;
        if (overlap(p, colliders) > 0.001) continue;
        runs++;
        const step = PLAYER.sprintSpeed / 60;
        for (let i = 0; i < 150; i++) {
          const from = p;
          p = moveWithCollision(p, { x: -Math.sin(angle) * step, z: -Math.cos(angle) * step }, PLAYER.radius, colliders, BOUNDS);
          if (colliders.some((c) => c.kind === 'box' && segmentHitsBox(from, p, c))) crossed++;
          worst = Math.max(worst, overlap(p, colliders));
        }
      }
    }
    expect(runs).toBeGreaterThan(200);
    expect(crossed).toBe(0);
    // Where a prop meets a wall the body can press a few centimetres in (about 11
    // at a sprint). The radius is 35, so it never gets near the far side.
    expect(worst).toBeLessThan(0.12);
  }, 120_000);
});
