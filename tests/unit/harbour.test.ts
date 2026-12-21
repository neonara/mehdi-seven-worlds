/** World 2, Stage 2: tide, floors and stairs, water, and the harbour's layout walked end to end by the real rules. */
import { describe, expect, it } from 'vitest';
import { moveWithCollision } from '../../src/core/collision';
import { blocksAt, groundAt, heightsAt, ringWall, settle, STEP, type HelixSurface } from '../../src/core/terrain';
import { cycleSeconds, tideAt } from '../../src/core/tide';
import { PLAYER } from '../../src/player/player.config';
import {
  AREAS,
  BOUNDS,
  COLLIDERS,
  HELIX,
  LEVEL,
  REFUGE_HEIGHT,
  REFUGES,
  SHELTERS,
  SPAWN,
  SURFACES,
  TIDE,
  TOWER,
  WATER,
} from '../../src/levels/level02/harbour.config';
import { depthAt, drift, paceIn, shelterFor, supportAt, wetness } from '../../src/levels/level02/water';

const LOW = 10;
const RISING = TIDE.low + TIDE.rising / 2;
const HIGH = TIDE.low + TIDE.rising + TIDE.high / 2;

describe('tide', () => {
  it('runs low, rising, high, falling, and repeats', () => {
    expect(cycleSeconds(TIDE)).toBe(270);
    expect(tideAt(TIDE, 0)).toMatchObject({ phase: 'low', level: TIDE.lowLevel, fill: 0 });
    expect(tideAt(TIDE, RISING).phase).toBe('rising');
    expect(tideAt(TIDE, HIGH)).toMatchObject({ phase: 'high', level: TIDE.highLevel, fill: 1 });
    expect(tideAt(TIDE, 260).phase).toBe('falling');
    expect(tideAt(TIDE, 270 + 5).level).toBeCloseTo(tideAt(TIDE, 5).level);
    expect(tideAt(TIDE, 100).left).toBeCloseTo(50);
  });

  it('never jumps: the level changes smoothly through every phase change', () => {
    let last = tideAt(TIDE, 0).level;
    for (let t = 0; t <= 540; t += 0.05) {
      const now = tideAt(TIDE, t).level;
      expect(Math.abs(now - last)).toBeLessThan(0.01);
      last = now;
    }
  });

  it('handles nonsense time without breaking', () => {
    expect(tideAt(TIDE, -10).phase).toBe('falling');
    expect(tideAt(TIDE, Number.NaN).phase).toBe('low');
  });
});

describe('terrain', () => {
  const helix: HelixSurface = { kind: 'helix', x: 0, z: 0, inner: 0.5, outer: 2, start: 0, bottom: 0, rise: 3, turns: 2 };

  it('a spiral stair has one height per turn at each angle, and none outside its radii or above its top', () => {
    // A quarter turn round from the start: a quarter of the rise, then a turn above that.
    expect(heightsAt(helix, 1 * Math.sin(Math.PI / 2), 1 * Math.cos(Math.PI / 2))).toEqual([0.75, 3.75]);
    expect(heightsAt(helix, 0.2, 0)).toEqual([]);
    expect(heightsAt(helix, 3, 0)).toEqual([]);
    expect(Math.max(...heightsAt(helix, 0, 1))).toBeLessThanOrEqual(6);
  });

  it('stands on the highest surface within a step, so stairs climb and floors above stay out of reach', () => {
    const floor = { kind: 'ramp' as const, x: 0, z: 0, width: 10, depth: 10, rotation: 0, from: 0, to: 0 };
    const above = { kind: 'disc' as const, x: 0, z: 0, radius: 3, height: 6 };
    expect(groundAt([floor, above], 0, 0, 0 + STEP.up)).toBe(0);
    // Feet at 5.7 (the top of a stair): the floor at 6 is within a step.
    expect(groundAt([floor, above], 0, 0, 5.7 + STEP.up)).toBe(6);
    expect(groundAt([floor], 20, 0, 1)).toBeNull();
  });

  it('follows ground a little lower, and falls from ground much lower', () => {
    expect(settle(1, 0, 0, 1.3)).toEqual({ ground: 1.3, y: 0 });
    expect(settle(1, 0, 0, 0.7)).toEqual({ ground: 0.7, y: 0 });
    expect(settle(1.2, 0, 0, -0.3)).toEqual({ ground: -0.3, y: 1.5 });
    // In the air, a drop of any size stays a fall.
    const air = settle(1, 0.2, 1, 0.9);
    expect(air.ground).toBe(0.9);
    expect(air.y).toBeCloseTo(0.3);
  });

  it('a ring wall leaves its gaps open, and a banded gap is open only below its band', () => {
    const plain = ringWall(0, 0, 3, 0.5, 24);
    expect(plain).toHaveLength(24);
    const doored = ringWall(0, 0, 3, 0.5, 24, [{ angle: 0, width: 0.6, band: { min: 2, max: Infinity } }]);
    const filler = doored.filter((c) => c.band);
    expect(filler.length).toBeGreaterThan(0);
    expect(filler.every((c) => !blocksAt(c, 0) && blocksAt(c, 4))).toBe(true);
    expect(ringWall(0, 0, 3, 0.5, 24, [{ angle: 0, width: 0.6 }]).length).toBeLessThan(24);
  });
});

describe('water', () => {
  it('reads dry, wading and deep from depth', () => {
    expect(wetness(0)).toBe('dry');
    expect(wetness(WATER.wade + 0.01)).toBe('wading');
    expect(wetness(WATER.deep + 0.01)).toBe('deep');
    expect(paceIn('dry')).toEqual({ speed: 1, run: true });
    expect(paceIn('wading').run).toBe(false);
    expect(paceIn('deep').speed).toBeLessThan(paceIn('wading').speed);
  });

  it('the street and the island are always dry; the causeway is dry at low tide and deep at high', () => {
    for (const t of [LOW, RISING, HIGH]) {
      expect(depthAt(0, 12, LEVEL.harbour, t)).toBe(0);
      expect(depthAt(10, -90, LEVEL.island, t)).toBe(0);
      for (const p of REFUGES) expect(depthAt(2.5, p, REFUGE_HEIGHT, t)).toBe(0);
    }
    expect(depthAt(-1, -45, LEVEL.causeway, LOW)).toBe(0);
    expect(wetness(depthAt(-1, -45, LEVEL.causeway, HIGH))).toBe('deep');
    // The cannery's lower floor floods to wading depth at high tide.
    expect(wetness(depthAt(-16, -8, 0.3, HIGH))).toBe('wading');
  });

  it('in water too deep to stand, the feet float and the head stays above the surface', () => {
    const level = tideAt(TIDE, LOW).level;
    const feet = supportAt(20, -40, -1, LOW);
    expect(feet).toBeCloseTo(level - WATER.float);
    expect(feet + PLAYER.eyeHeight).toBeGreaterThan(level);
  });

  it('the current carries a swimmer toward shelter, never past it, and goes slack close to it', () => {
    expect(drift({ x: 0, z: 0 }, { x: 6, z: 8 }, 1)).toEqual({ x: (6 / 10) * WATER.current, z: (8 / 10) * WATER.current });
    const near = drift({ x: 0, z: 0 }, { x: WATER.slack + 0.1, z: 0 }, 1);
    expect(near.x).toBeCloseTo(0.1);
    expect(drift({ x: 0, z: 0 }, { x: WATER.slack, z: 0 }, 1)).toEqual({ x: 0, z: 0 });
  });

  it('caught on the causeway by the tide, the current takes you to the nearest refuge or shore, not where you stand', () => {
    const at = { x: -1, z: -30 };
    // Standing here at low tide was safe; at high tide it is not, so the nearest shelter wins: the foot of the ramp of
    // the refuge at -40 (its ramp runs back toward the shore), 4.9 m away.
    expect(shelterFor(at, at, HIGH)).toEqual({ x: 1.75, z: REFUGES[1] + 6 });
    // A place you stood that is still above water counts too, when it is the nearest.
    expect(shelterFor({ x: -1, z: -14.9 }, { x: -1, z: -14.8 }, HIGH)).toEqual({ x: -1, z: -14.8 });
    // One that is under water now does not.
    expect(shelterFor({ x: -1, z: -30.2 }, { x: -1, z: -30 }, HIGH)).not.toEqual({ x: -1, z: -30 });
    for (const s of SHELTERS) expect(groundAt(SURFACES, s.x, s.z, 20)).toBeGreaterThan(LEVEL.seabed);
  });

  it('from every refuge shelter a swimmer at high tide walks up out of their depth within a few metres', () => {
    for (const p of REFUGES) {
      let wet = 'deep';
      for (let z = p + 6; z > p + 1.5 && wet === 'deep'; z -= 0.1) wet = wetness(depthAt(1.75, z, -Infinity, HIGH));
      expect(wet, `refuge ${p}`).not.toBe('deep');
    }
  });
});

/**
 * A walker that uses the same rules as the game: collision with the walls that block its feet, then the ground under it
 * (core/terrain settle + water.supportAt), at walking speed in sixtieths of a second. Returns where it ended up.
 */
function walk(points: { x: number; z: number }[], played: number, start: { x: number; z: number; ground: number } = { x: SPAWN.x, z: SPAWN.z, ground: SPAWN.ground }) {
  const b = { ...start, y: 0, vy: 0 };
  const dt = 1 / 60;
  for (const target of points) {
    for (let i = 0; i < 60 * 30; i++) {
      const dx = target.x - b.x;
      const dz = target.z - b.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.15) break;
      const step = Math.min(d, PLAYER.walkSpeed * dt);
      const feet = b.ground + b.y;
      const solid = COLLIDERS.filter((c) => blocksAt(c, feet));
      const p = moveWithCollision(b, { x: (dx / d) * step, z: (dz / d) * step }, PLAYER.radius, solid, BOUNDS);
      b.x = p.x;
      b.z = p.z;
      const next = settle(b.ground, b.y, b.vy, supportAt(b.x, b.z, feet, played));
      b.ground = next.ground;
      // Falls land at once here: the walker has no jump arc.
      b.y = 0;
    }
    if (Math.hypot(target.x - b.x, target.z - b.z) >= 0.3) return { ...b, stuckAt: target };
  }
  return { ...b, stuckAt: null };
}

/** Points along the stair's middle line, from its foot to its top. */
function stairPoints(stepRad = 0.12) {
  const r = (HELIX.inner + HELIX.outer) / 2;
  const out: { x: number; z: number }[] = [];
  for (let a = HELIX.start + 0.05; a <= HELIX.start + HELIX.turns * Math.PI * 2; a += stepRad) {
    out.push({ x: HELIX.x + r * Math.sin(a), z: HELIX.z + r * Math.cos(a) });
  }
  return out;
}

const TO_THE_TOWER = [
  { x: 0, z: 34 }, // top of the cliff road
  { x: 0, z: 20 }, // down on the harbour street
  { x: -1, z: 0 },
  { x: -1, z: -13 }, // the quay
  { x: -1, z: -22 }, // down the slipway
  { x: -1, z: -69 }, // across the causeway
  { x: -1, z: -80 }, // up onto the island
  { x: 0, z: -91 },
  { x: 0, z: -93.6 }, // through the door
  { x: 0.9, z: -94.7 },
];

describe('the harbour layout', () => {
  it('starts on the cliff top, clear of every wall, with every named place on ground above the sea floor', () => {
    expect(groundAt(SURFACES, SPAWN.x, SPAWN.z, SPAWN.ground + STEP.up)).toBe(SPAWN.ground);
    const clear = moveWithCollision(SPAWN, { x: 0, z: 0 }, PLAYER.radius, COLLIDERS, BOUNDS);
    expect(Math.hypot(clear.x - SPAWN.x, clear.z - SPAWN.z)).toBeLessThan(1e-9);
    for (const a of AREAS) expect(groundAt(SURFACES, a.x, a.z, 20), a.label).toBeGreaterThan(LEVEL.seabed);
  });

  it('at low tide you can walk from the gate down to the harbour, across the causeway and into the lighthouse', () => {
    const end = walk(TO_THE_TOWER, LOW);
    expect(end.stuckAt).toBeNull();
    expect(end.ground).toBe(LEVEL.island);
  });

  it('the spiral stair climbs all the way to the lamp room, and the lamp room has no way out but down', () => {
    const atDoor = walk(TO_THE_TOWER, LOW);
    const top = walk(stairPoints(), LOW, atDoor);
    expect(top.stuckAt).toBeNull();
    expect(top.ground).toBeGreaterThan(TOWER.lampRoom - 0.5);
    const room = walk([{ x: TOWER.x + 1.5, z: TOWER.z + 1.2 }], LOW, top);
    expect(room.ground).toBeCloseTo(TOWER.lampRoom);
    // Up here, walking at the doorway meets wall: there is no stepping out twelve metres up.
    const out = walk([{ x: TOWER.x, z: TOWER.z + TOWER.radius + 2 }], LOW, room);
    expect(out.stuckAt).not.toBeNull();
    expect(out.ground).toBeCloseTo(TOWER.lampRoom);
  });

  it('from the street, the floor of the lamp room is never within reach', () => {
    expect(groundAt(SURFACES, TOWER.x + 1.5, TOWER.z, LEVEL.island + STEP.up)).toBe(LEVEL.island);
  });

  it('every refuge post is reached by its ramp and stands above the high tide', () => {
    for (const p of REFUGES) {
      const end = walk([{ x: -1, z: p + 7 }, { x: 1.75, z: p + 6.5 }, { x: 1.75, z: p + 2 }, { x: 2.5, z: p }], LOW, { x: -1, z: p + 8, ground: LEVEL.causeway });
      expect(end.stuckAt, `refuge at ${p}`).toBeNull();
      expect(end.ground).toBe(REFUGE_HEIGHT);
      expect(REFUGE_HEIGHT - TIDE.highLevel).toBeGreaterThan(WATER.wade);
    }
  });

  it('the harbour wall keeps the street from dropping into the deep basin', () => {
    const end = walk([{ x: 15, z: -20 }], LOW, { x: 15, z: -10, ground: LEVEL.harbour });
    expect(end.stuckAt).not.toBeNull();
    expect(end.ground).toBe(LEVEL.harbour);
  });
});
