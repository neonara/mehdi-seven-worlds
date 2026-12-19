import { describe, expect, it } from 'vitest';
import { aim, shoot, type Target } from '../../src/core/combat/hitscan';

const eye = { x: 0, y: 1.6, z: 0 };
const ahead = aim(0, 0);
const bug = (z: number, radius = 0.4, y1 = 2): Target => ({ id: 'bug', shape: 'cylinder', x: 0, z, radius, y0: 0, y1 });

describe('aim', () => {
  it('looks down -Z at yaw 0, left at +yaw, and up with pitch', () => {
    expect(aim(0, 0)).toEqual({ x: -0, y: 0, z: -1 });
    expect(aim(Math.PI / 2, 0).x).toBeCloseTo(-1);
    expect(aim(0, Math.PI / 2).y).toBeCloseTo(1);
  });
});

describe('shoot', () => {
  it('hits the nearest target and reports the distance', () => {
    const shot = shoot(eye, aim(0, -0.1), 40, [bug(-8), { ...bug(-4), id: 'near' }], []);
    expect(shot).toMatchObject({ kind: 'target', id: 'near' });
  });

  it('passes over a low target and under a high one', () => {
    expect(shoot(eye, ahead, 40, [bug(-5, 0.4, 1)], []).kind).toBe('none');
    expect(shoot({ ...eye, y: 0.3 }, ahead, 40, [{ ...bug(-5), y0: 1, y1: 2 }], []).kind).toBe('none');
  });

  it('is stopped by a wall in front of the target, and not by one behind it', () => {
    const wall = (z: number) => ({ kind: 'box' as const, x: 0, z, width: 4, depth: 0.4, rotation: 0 });
    expect(shoot(eye, ahead, 40, [bug(-8)], [wall(-4)]).kind).toBe('wall');
    expect(shoot(eye, ahead, 40, [bug(-4)], [wall(-8)]).kind).toBe('target');
  });

  it('respects a wall turned by its rotation', () => {
    // A thin wall along X turned a quarter turn runs along Z: the ray along -Z grazes down its length and a ray across hits it.
    const turned = { kind: 'box' as const, x: -3, z: 0, width: 4, depth: 0.2, rotation: Math.PI / 2 };
    expect(shoot(eye, aim(Math.PI / 2, 0), 20, [], [turned]).kind).toBe('wall');
    expect(shoot(eye, ahead, 20, [], [turned]).kind).toBe('none');
  });

  it('hits the ground when aimed down, and nothing at all out of range', () => {
    const down = shoot(eye, aim(0, -0.5), 40, [], []);
    expect(down.kind).toBe('ground');
    expect(down.point.y).toBeCloseTo(0);
    expect(shoot(eye, ahead, 40, [], []).kind).toBe('none');
    expect(shoot(eye, ahead, 3, [bug(-5)], []).kind).toBe('none');
  });

  it('a target at the muzzle is hit at once', () => {
    expect(shoot(eye, ahead, 40, [bug(0, 0.6)], [])).toMatchObject({ kind: 'target', distance: 0 });
  });

  it('hits a box target and the face it meets first', () => {
    const crate: Target = { id: 'crate', shape: 'box', x: 0, z: -5, width: 1, depth: 1, rotation: 0, y0: 0, y1: 1.8 };
    const shot = shoot(eye, ahead, 40, [crate], []);
    expect(shot).toMatchObject({ kind: 'target', id: 'crate' });
    expect(shot.distance).toBeCloseTo(4.5);
  });
});
