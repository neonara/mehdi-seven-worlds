import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { SPAWN } from '../../src/levels/level01/level01.config';
import { PHOTOGRAPH, photographSpot } from '../../src/levels/level01/photograph';
import { PROPS } from '../../src/levels/level01/props';

describe("Nour's photograph", () => {
  it('ships the supplied picture', () => {
    expect(existsSync(`public/${PHOTOGRAPH.url}`)).toBe(true);
  });

  it('stands on top of its crate, turned towards the gate', () => {
    const spot = photographSpot();
    const crate = PROPS.find((p) => p.model === 'PROP_CrateB' && p.x === spot.x && p.z === spot.z)!;
    expect(spot.y).toBeGreaterThan(crate.y + 0.3);
    expect(spot.y).toBeLessThan(crate.y + 0.4);
    // The face is local +X turned by yaw: (cos, -sin).
    const face = { x: Math.cos(spot.yaw), z: -Math.sin(spot.yaw) };
    const toGate = { x: SPAWN.x - spot.x, z: SPAWN.z - spot.z };
    const along = (face.x * toGate.x + face.z * toGate.z) / Math.hypot(toGate.x, toGate.z);
    expect(along).toBeGreaterThan(0.99);
  });

  it('is in the open, within a few metres of a lit street lamp and not in anyone’s way', () => {
    const spot = photographSpot();
    expect(Math.hypot(spot.x - -25, spot.z - -1.5)).toBeLessThan(3);
  });
});
