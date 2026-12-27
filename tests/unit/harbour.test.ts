/** World 2, Stage 2: tide, floors and stairs, water, and the harbour's layout walked end to end by the real rules. */
import { describe, expect, it } from 'vitest';
import { moveWithCollision } from '../../src/core/collision';
import { blocksAt, groundAt, heightsAt, ringWall, settle, STEP, type HelixSurface } from '../../src/core/terrain';
import { cycleSeconds, tideAt, untilAbove, untilBelow } from '../../src/core/tide';
import { PLAYER } from '../../src/player/player.config';
import {
  AREAS,
  BOUNDS,
  COLLIDERS,
  HELIX,
  LAMP_OPENING,
  LEVEL,
  REFUGE_HEIGHT,
  REFUGES,
  SHELTERS,
  SPAWN,
  SURFACES,
  TIDE,
  TOWER,
  WATER,
  POOL,
} from '../../src/levels/level02/harbour.config';
import { inPool, livePool, newPool, poolDepth, resetPool, stepPool, trapped, turnSluice } from '../../src/levels/level02/pool';
import { aimFor, depthAt, drift, paceIn, shelterFor, supportAt, wallBetween, wetness } from '../../src/levels/level02/water';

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
    expect(paceIn('dry')).toEqual({ speed: 1, run: true, dodge: 1 });
    // A dodge covers only as much in deep water as a stroke does; in wading depth it is the full dodge.
    expect(paceIn('deep').dodge).toBe(WATER.deepPace);
    expect(paceIn('wading').dodge).toBe(1);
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
    // The cannery's lower floor is its own pool: see the sluice tests.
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
    // Into the room by the floor, not across the opening, which is a drop back onto the stair.
    const a = LAMP_OPENING.from + LAMP_OPENING.width + 0.5;
    const room = walk([{ x: TOWER.x + 1.9 * Math.sin(a), z: TOWER.z + 1.9 * Math.cos(a) }, { x: TOWER.x + 1.5, z: TOWER.z + 1.2 }], LOW, top);
    expect(room.ground).toBeCloseTo(TOWER.lampRoom);
    // Up here, walking at the doorway meets wall: there is no stepping out twelve metres up.
    const out = walk([{ x: TOWER.x, z: TOWER.z + TOWER.radius + 2 }], LOW, room);
    expect(out.stuckAt).not.toBeNull();
    expect(out.ground).toBeCloseTo(TOWER.lampRoom);
  });

  it('the opening in the lamp room floor has no floor to walk on: what is there is the stair, up to where the floor begins', () => {
    const r = (HELIX.inner + HELIX.outer) / 2;
    const at = (a: number) => groundAt(SURFACES, TOWER.x + r * Math.sin(a), TOWER.z + r * Math.cos(a), 100);
    const end = LAMP_OPENING.from + LAMP_OPENING.width;
    for (const f of [0.1, 0.5, 0.9]) {
      // Inside the opening: the stair's own height, below the lamp room, and rising toward it.
      expect(at(LAMP_OPENING.from + LAMP_OPENING.width * f)).toBeLessThan(TOWER.lampRoom - 0.01);
    }
    expect(at(LAMP_OPENING.from + LAMP_OPENING.width * 0.5)).toBeLessThan(at(LAMP_OPENING.from + LAMP_OPENING.width * 0.9)!);
    // Past it, the floor.
    expect(at(end + 0.2)).toBeCloseTo(TOWER.lampRoom);
    expect(at(end + Math.PI)).toBeCloseTo(TOWER.lampRoom);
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

describe('the current', () => {
  /** Lets the current carry a swimmer for ninety seconds, with the walls that block someone floating. */
  function carried(from: { x: number; z: number }, played: number) {
    const solid = COLLIDERS.filter((c) => blocksAt(c, -Infinity));
    let at = { ...from };
    for (let t = 0; t < 90; t += 1 / 4) {
      // The current only carries someone out of their depth: on ground they can stand on, they are out of it.
      if (wetness(depthAt(at.x, at.z, -Infinity, played)) !== 'deep') break;
      // Nothing remembered: only the shelters, as when the last safe place is under water too.
      const to = shelterFor(at, { x: 1e6, z: 1e6 }, played);
      const p = moveWithCollision(at, drift(at, to, 1 / 4, aimFor(at, to)), PLAYER.radius, solid, BOUNDS);
      at = { x: p.x, z: p.z };
    }
    return { at, to: shelterFor(at, { x: 1e6, z: 1e6 }, played) };
  }

  it('from any open water, takes a swimmer all the way to a shelter they can haul out from, never against a wall', () => {
    for (const played of [LOW, HIGH]) {
      for (let x = BOUNDS.minX + 2; x < BOUNDS.maxX; x += 8) {
        for (let z = BOUNDS.minZ + 2; z < -14; z += 8) {
          // Only open water: nowhere with a pier, a quay or the island under it, however high above the sea.
          if (tideAt(TIDE, played).level - (groundAt(SURFACES, x, z, 100) ?? -Infinity) <= WATER.deep) continue;
          const { at, to } = carried({ x, z }, played);
          const out = wetness(depthAt(at.x, at.z, -Infinity, played)) !== 'deep';
          const near = Math.hypot(to.x - at.x, to.z - at.z) <= WATER.slack + 0.05;
          expect(out || near, `from ${x},${z} at ${played} s ended at ${at.x.toFixed(1)},${at.z.toFixed(1)}, still deep, ${to.x},${to.z} the shelter`).toBe(true);
        }
      }
    }
  }, 60_000);

  it('passes over a shelter with a wall in the way, for one the current can reach', () => {
    // Off the east end of the boathouse, the nearest shelter is behind its wall: the causeway slipway's is the one chosen.
    expect(wallBetween({ x: 31, z: -20 }, { x: 31, z: -7 })).toBe(true);
    expect(wallBetween({ x: -1, z: -30 }, { x: 1.75, z: REFUGES[1] + 6 })).toBe(false);
    const to = shelterFor({ x: 31, z: -20 }, { x: 1e6, z: 1e6 }, HIGH);
    expect(wallBetween({ x: 31, z: -20 }, to)).toBe(false);
  });

  it('every shelter is a place a swimmer can walk up out of the water from: ground within reach, not behind a wall', () => {
    for (const s of SHELTERS) {
      const solid = COLLIDERS.filter((c) => blocksAt(c, -Infinity));
      const clear = moveWithCollision(s, { x: 0, z: 0 }, PLAYER.radius, solid, BOUNDS);
      expect(Math.hypot(clear.x - s.x, clear.z - s.z), `shelter ${s.x},${s.z} is inside a wall`).toBeLessThan(1e-9);
    }
  });
});

describe('the cannery sluice', () => {
  const seaAt = (t: number) => tideAt(TIDE, t).level;

  /** Runs the pool for `seconds` of play from `from`, with the sea following the tide. */
  function run(p: ReturnType<typeof newPool>, from: number, seconds: number) {
    for (let t = 0; t < seconds; t += 0.25) p = stepPool(p, seaAt(from + t), 0.25);
    return p;
  }

  it('is flooded at the start, standing at the sea level over a floor below the low-water mark', () => {
    const p = newPool(seaAt(0));
    expect(poolDepth(p)).toBeGreaterThan(WATER.deep);
    expect(LEVEL.pool).toBeLessThan(TIDE.lowLevel);
  });

  it('shut at low tide, the floor drains in about twenty seconds and stays dry', () => {
    let p = newPool(seaAt(10));
    p = turnSluice(p, true, tideAt(TIDE, 10).phase, seaAt(10));
    expect(trapped(p)).toBe(false);
    p = run(p, 10, 19);
    expect(poolDepth(p)).toBeGreaterThan(0);
    p = run(p, 29, 3);
    expect(poolDepth(p)).toBe(0);
    // The tide rises outside and nothing comes in.
    p = run(p, 32, 150);
    expect(poolDepth(p)).toBe(0);
  });

  it('shut at any other time, it shuts the sea in: the water stays, and opening it again lets it follow the sea', () => {
    const high = TIDE.low + TIDE.rising + 10;
    let p = newPool(seaAt(high));
    p = turnSluice(p, true, tideAt(TIDE, high).phase, seaAt(high));
    expect(trapped(p)).toBe(true);
    const level = p.level;
    p = run(p, high, 120);
    expect(p.level).toBe(level);
    p = turnSluice(p, false, 'low', seaAt(10));
    expect(p.level).toBe(seaAt(10));
    // Wrong the first time costs only time: now shut it at low tide and it drains.
    p = turnSluice(p, true, 'low', seaAt(10));
    p = run(p, 10, 25);
    expect(poolDepth(p)).toBe(0);
  });

  it('the water rules use the pool inside the cannery and the sea everywhere else', () => {
    expect(inPool(-16, -8)).toBe(true);
    expect(inPool(0, -8)).toBe(false);
    const before = livePool.p;
    livePool.p = { shut: true, level: LEVEL.pool, drain: 0 };
    expect(depthAt(-16, -8, -Infinity, LOW)).toBe(0);
    expect(wetness(depthAt(-1, -45, LEVEL.causeway, HIGH))).toBe('deep');
    livePool.p = { shut: false, level: 0.5, drain: 0 };
    expect(wetness(depthAt(-16, -8, -Infinity, LOW))).toBe('deep');
    livePool.p = before;
    resetPool(seaAt(0));
  });

  it('the paraffin spot at the far end of the floor can be walked to when drained, and not when flooded', () => {
    livePool.p = { shut: true, level: LEVEL.pool, drain: 0 };
    const dry = walk([{ x: -16, z: 4 }, { x: -16, z: -2 }, { x: -16, z: -10 }], LOW, { x: -16, z: 10, ground: LEVEL.harbour });
    expect(dry.stuckAt).toBeNull();
    expect(dry.ground).toBeCloseTo(LEVEL.pool);
    expect(wetness(depthAt(-16, -10, dry.ground, LOW))).toBe('dry');
    livePool.p = newPool(seaAt(LOW));
    expect(wetness(depthAt(-16, -10, dry.ground, LOW))).toBe('deep');
    resetPool(seaAt(0));
  });
});

describe('the tide as a clock', () => {
  const limit = LEVEL.causeway + WATER.wade;
  it('the causeway can be crossed for a little over the low phase, then the water is too high', () => {
    const closes = untilAbove(TIDE, 0, limit);
    expect(closes).toBeGreaterThan(TIDE.low);
    expect(closes).toBeLessThan(TIDE.low + TIDE.rising / 2);
    // Already over it: nothing left of the window, and it never "re-opens" until the water has fallen again.
    expect(untilAbove(TIDE, closes + 1, limit)).toBe(0);
    expect(untilBelow(TIDE, closes + 1, limit)).toBeGreaterThan(TIDE.high);
  });

  it('counts the seconds to the next low from any point in the cycle', () => {
    const cycle = cycleSeconds(TIDE);
    expect(untilBelow(TIDE, 0, TIDE.lowLevel + 0.001)).toBe(0);
    for (const t of [105, 140, 200, 260]) {
      const left = untilBelow(TIDE, t, TIDE.lowLevel + 0.001);
      expect(left).toBeGreaterThan(0);
      // Then it really is low.
      expect(tideAt(TIDE, t + left).level).toBeLessThanOrEqual(TIDE.lowLevel + 0.001);
      expect(tideAt(TIDE, t + left - 1).level).toBeGreaterThan(TIDE.lowLevel);
      // And a cycle later is the same answer.
      expect(untilBelow(TIDE, t + cycle, TIDE.lowLevel + 0.001)).toBe(left);
    }
  });

  it('the first low is long enough to turn the sluice, wait for the drain and cross, if the wheel is reached in time', () => {
    // Four seconds on the wheel, the drain, then roughly a minute's walk down the steps, back up, along the quay and over 50 m of causeway.
    const needed = 4 + POOL.drainSeconds + 35;
    const window = untilAbove(TIDE, 0, limit);
    expect(window - needed).toBeGreaterThan(20);
    expect(window - needed).toBeLessThan(80);
  });
});
