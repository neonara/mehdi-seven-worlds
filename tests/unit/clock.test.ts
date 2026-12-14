import { describe, expect, it } from 'vitest';
import { MAX_FRAME, MAX_STEP, simulate } from '../../src/core/clock';
import { approach } from '../../src/player/movement';

/** Walks for two seconds at a given frame rate and returns the distance covered. */
function walk(fps: number) {
  let v = { x: 0, z: 0 };
  let x = 0;
  for (let frame = 0; frame < fps * 2; frame++) {
    simulate(1 / fps, (dt) => {
      v = approach(v, { x: 3.2, z: 0 }, 12, dt);
      x += v.x * dt;
    });
  }
  return x;
}

describe('simulate', () => {
  it.each([4, 10, 30, 45, 144])('covers the same distance at %i fps as at 60', (fps) => {
    expect(walk(fps)).toBeCloseTo(walk(60), 1);
  });

  it('never takes a step longer than the limit, and adds up to the frame', () => {
    const steps: number[] = [];
    simulate(0.11, (dt) => steps.push(dt));
    expect(Math.max(...steps)).toBeLessThanOrEqual(MAX_STEP + 1e-9);
    expect(steps.reduce((a, b) => a + b)).toBeCloseTo(0.11);
  });

  it('drops time beyond the frame limit and ignores bad deltas', () => {
    let total = 0;
    simulate(10, (dt) => (total += dt));
    expect(total).toBeCloseTo(MAX_FRAME);
    simulate(0, () => (total = -1));
    simulate(Number.NaN, () => (total = -1));
    expect(total).toBeCloseTo(MAX_FRAME);
  });
});
