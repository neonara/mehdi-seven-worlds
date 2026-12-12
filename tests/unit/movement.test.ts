import { describe, expect, it } from 'vitest';
import { moveAxes } from '../../src/core/input';
import { approach, targetVelocity } from '../../src/player/movement';

describe('targetVelocity', () => {
  it('walks toward -Z at yaw 0 and strafes toward +X', () => {
    expect(targetVelocity(0, 1, 0, 2).z).toBeCloseTo(-2);
    expect(targetVelocity(1, 0, 0, 2).x).toBeCloseTo(2);
  });

  it('turns with the camera', () => {
    const v = targetVelocity(0, 1, -Math.PI / 2, 1);
    expect(v.x).toBeCloseTo(1);
    expect(v.z).toBeCloseTo(0);
  });
});

describe('approach', () => {
  it('gives the same result at 30 and 120 fps', () => {
    const run = (fps: number) => {
      let v = { x: 0, z: 0 };
      for (let i = 0; i < fps / 2; i++) v = approach(v, { x: 3, z: 0 }, 12, 1 / fps);
      return v.x;
    };
    expect(run(30)).toBeCloseTo(run(120), 8);
  });
});

describe('moveAxes', () => {
  const axes = (keys: string[], stickX = 0, stickY = 0) =>
    moveAxes({ keys: new Set(keys), stickX, stickY });

  it('does not move faster diagonally', () => {
    const { right, forward } = axes(['KeyW', 'KeyD']);
    expect(Math.hypot(right, forward)).toBeCloseTo(1);
  });

  it('keeps analog stick magnitude', () => {
    expect(axes([], 0, 0.5).forward).toBe(0.5);
  });

  it('cancels opposite keys', () => {
    expect(axes(['KeyW', 'KeyS']).forward).toBe(0);
  });
});
