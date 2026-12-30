/**
 * World 2, The Drowned Lighthouse: the map as data (docs/world-2-design-blueprint.md, section 9). Rendering, collision,
 * the map screen and the tests are all derived from what is here, so what you see is what you stand on and bump into.
 *
 * Stage 2 greybox: layout, heights, tide and stairs only. No threats, items or story yet.
 * North is -Z (the sea and the island); the cliff road and the open gate are at +Z.
 */
import type { Bounds } from '../../core/collision';
import { ringWall, type Banded, type HelixSurface, type RampSurface, type Surface } from '../../core/terrain';
import type { TideSpec } from '../../core/tide';

export const BOUNDS: Bounds = { minX: -60, maxX: 60, minZ: -114, maxZ: 44 };

/** Ground heights, metres. Water runs from TIDE.lowLevel to TIDE.highLevel. */
export const LEVEL = {
  seabed: -2,
  sand: -0.35,
  mud: -0.3,
  /** The cannery's lower floor: under the sea's low water mark, so it floods until the sluice is closed (P1). */
  pool: -1.3,
  causeway: -0.1,
  harbour: 1.2,
  island: 1.5,
  cliff: 6,
} as const;

/** Approved tide (blueprint 9.3): 100 s low, 50 s rising, 70 s high, 50 s falling. */
export const TIDE: TideSpec = { low: 100, rising: 50, high: 70, falling: 50, lowLevel: -0.4, highLevel: 0.9 };

/**
 * What water does to the player. Deeper than `wade`: slower and no running. Deeper than `deep`: much slower, no running,
 * and a current carries you back toward the last place you stood safely. In deep water the feet float `float` below
 * the surface (the head stays out), and you can haul yourself onto anything up to `climb` above the water.
 */
export const WATER = {
  wade: 0.3,
  deep: 0.75,
  float: 1.3,
  climb: 0.5,
  wadePace: 0.6,
  deepPace: 0.35,
  /** Metres a second. */
  current: 1.5,
  /** The current goes slack this close to where it carries you, so you can walk up out of the water from there. */
  slack: 2.5,
} as const;

/**
 * Out of his depth for this long he starts to drown, then loses this much health a second (blueprint 7.3; 3 seconds until
 * 29 December 2026).
 */
export const DROWN = { after: 6, perSecond: 6 } as const;

/**
 * The cannery's own water (blueprint P1). It is walled off from the sea, so its level is not the tide's: it follows the sea
 * while the sluice is open, and a sluice shut at low tide lets it drain over `drainSeconds`.
 */
export const POOL = { x0: -22, x1: -10, z0: -12, z1: 0, drainSeconds: 20 } as const;

/** Metres a second the sea comes back at once the sluice has given way: up to the first depth over the floor, then the next, then to its own level. */
export const RUSH = [{ depth: 0.36, rate: 0.5 }, { depth: 0.76, rate: 0.04 }, { depth: Infinity, rate: 0.12 }] as const;

/**
 * The tide clock starts when the player first walks down into the harbour (this far along the road, past the gate wall),
 * not at the gate, so the first low tide is not spent on the cliff road. The numbers of the cycle are the approved ones.
 */
export const CLOCK_STARTS_AT_Z = 24;

/**
 * The causeway can be crossed while the water is below this height (its floor plus the depth where wading begins). The
 * tide dial pulses when the window to cross, or to turn the sluice, has this many seconds left.
 */
export const CROSSING = { limit: LEVEL.causeway + WATER.wade, warn: 25 } as const;

/** The top of the cliff road, just through the open gate, facing the sea. */
export const SPAWN = { x: 0, z: 40, yaw: 0, ground: LEVEL.cliff };

/** An axis-aligned rectangle, x0..x1 by z0..z1, as a ramp surface. `from` is the height at z0, `to` at z1. */
const rect = (x0: number, x1: number, z0: number, z1: number, from: number, to = from): RampSurface => ({
  kind: 'ramp',
  x: (x0 + x1) / 2,
  z: (z0 + z1) / 2,
  width: x1 - x0,
  depth: z1 - z0,
  rotation: 0,
  from,
  to,
});

/** An axis-aligned wall from (x0, z0) to (x1, z1), `t` thick. Drawn `height` tall. */
interface Wall {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Height of the drawn wall above the ground it stands on. */
  height: number;
  base: number;
}

const T = 0.3;
const wallX = (x0: number, x1: number, z: number, base: number, height = 3): Wall => ({ x0, x1, z0: z - T / 2, z1: z + T / 2, base, height });
const wallZ = (x: number, z0: number, z1: number, base: number, height = 3): Wall => ({ x0: x - T / 2, x1: x + T / 2, z0, z1, base, height });

/** A wall along x from x0 to x1 at z, leaving out each [a, b] gap. */
function wallXGaps(x0: number, x1: number, z: number, gaps: [number, number][], base: number, height = 3): Wall[] {
  const out: Wall[] = [];
  let at = x0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > at) out.push(wallX(at, a, z, base, height));
    at = Math.max(at, b);
  }
  if (x1 > at) out.push(wallX(at, x1, z, base, height));
  return out;
}

/** A building's four walls with one doorway: `side` is the wall it is in, `at` its centre along that wall. */
function building(x0: number, x1: number, z0: number, z1: number, door: { side: 'n' | 's' | 'e' | 'w'; at: number; width?: number }, base: number, height = 4): Wall[] {
  const w = (door.width ?? 1.6) / 2;
  const gap: [number, number][] = [[door.at - w, door.at + w]];
  const zGaps = (side: 'e' | 'w') => (door.side === side ? gap : []);
  const zWall = (x: number, gaps: [number, number][]) => {
    const out: Wall[] = [];
    let at = z0;
    for (const [a, b] of gaps) {
      if (a > at) out.push(wallZ(x, at, a, base, height));
      at = b;
    }
    if (z1 > at) out.push(wallZ(x, at, z1, base, height));
    return out;
  };
  return [
    ...wallXGaps(x0, x1, z0, door.side === 'n' ? gap : [], base, height),
    ...wallXGaps(x0, x1, z1, door.side === 's' ? gap : [], base, height),
    ...zWall(x0, zGaps('w')),
    ...zWall(x1, zGaps('e')),
  ];
}

/** The lighthouse: a round tower with a spiral stair up to the lamp room. */
export const TOWER = {
  x: 0,
  z: -96,
  /** Outer radius of the wall, and its thickness. */
  radius: 3.2,
  wall: 0.5,
  column: 0.5,
  /** The door faces the harbour (+Z, angle 0), this many radians wide. */
  door: 0.55,
  lampRoom: LEVEL.island + 10.5,
  height: 16,
} as const;

/**
 * The lamp room's windows. The tower is drawn as a ring of `segments`; from `sill` to `head` above the lamp room's floor, all but
 * every `every`th are glass, with a bar across at `transom`. Drawn only: the wall is as solid as it was.
 */
export const LAMP_WINDOWS = { segments: 28, every: 4, sill: 0.8, transom: 2.35, head: 3.1 } as const;

export const HELIX: HelixSurface = {
  kind: 'helix',
  x: TOWER.x,
  z: TOWER.z,
  inner: TOWER.column,
  outer: TOWER.radius - TOWER.wall - 0.05,
  // Starts just beside the door, so the doorway is always under a full turn of stair.
  start: 0.6,
  bottom: LEVEL.island,
  rise: 3,
  turns: 3.5,
};

/**
 * The lamp room floor has a wedge left open where the stair comes up, so the climb can be seen and the last steps are
 * not buried under a floor. It runs back round from the stair's end, `width` radians. The floor is drawn and walked to match.
 */
export const LAMP_OPENING = { from: HELIX.start + HELIX.turns * Math.PI * 2 - 2.2, width: 2.2 } as const;

/** Refuge posts on the causeway: a raised hut platform reached by a short ramp, at these z. */
export const REFUGES = [-28, -40, -52, -64] as const;
export const REFUGE_HEIGHT = 2;

/**
 * Where the current carries someone out of their depth (blueprint 7.3: "toward the nearest refuge or shore"): the foot
 * of each refuge ramp, both ends of the causeway, the chapel's slipway and the cannery steps. Each is reachable from open water: the
 * boathouse slip is not one, because the boathouse is walled off from the sea.
 */
export const SHELTERS: readonly { x: number; z: number }[] = [
  ...REFUGES.map((p) => ({ x: 1.75, z: p + 6 })),
  { x: -1, z: -15.5 },
  { x: -1, z: -74.5 },
  { x: -44, z: -15.5 },
  // The head of the cannery steps, for anyone swimming in its flooded floor.
  { x: -16, z: -1.5 },
];

export const SURFACES: readonly Surface[] = [
  // The sea floor everywhere: deep water at any tide.
  rect(BOUNDS.minX, BOUNDS.maxX, BOUNDS.minZ, BOUNDS.maxZ, LEVEL.seabed),
  // The gate and the top of the cliff road, then the road down to the harbour (6 m over 10 m).
  rect(-4, 4, 34, 44, LEVEL.cliff),
  rect(-2.5, 2.5, 24, 34, LEVEL.harbour, LEVEL.cliff),
  // The cliff itself, either side of the road: drawn, never reached (walled off).
  rect(-60, -2.5, 24, 34, LEVEL.cliff),
  rect(2.5, 60, 24, 34, LEVEL.cliff),
  rect(-60, -4, 34, 44, LEVEL.cliff),
  rect(4, 60, 34, 44, LEVEL.cliff),
  // The harbour: street, buildings and quay at 1.2 m, cut around the cannery's lower floor and the boathouse slip.
  rect(-60, 60, 0, 24, LEVEL.harbour),
  rect(-60, -22, -14, 0, LEVEL.harbour),
  rect(-10, 27, -14, 0, LEVEL.harbour),
  rect(35, 60, -14, 0, LEVEL.harbour),
  rect(-22, -10, -14, -12, LEVEL.harbour),
  rect(27, 35, -6, 0, LEVEL.harbour),
  // The cannery's lower floor (flooded until the sluice is shut at low tide) and the broad steps up to the yard level.
  rect(-22, -10, -12, -4, LEVEL.pool),
  rect(-22, -10, -4, 0, LEVEL.pool, LEVEL.harbour),
  // The boathouse slip, running down to the water.
  rect(27, 35, -14, -6, 0.2, LEVEL.harbour),
  // Piers: the quay beacon pier and the cannery pier.
  rect(4, 8, -34, -14, LEVEL.harbour),
  rect(-30, -26, -26, -14, LEVEL.harbour),
  // The slipway down from the quay to the causeway, and the chapel's slipway down to the sand.
  rect(-3, 1, -20, -14, LEVEL.causeway, LEVEL.harbour),
  rect(-46, -42, -20, -14, LEVEL.sand, LEVEL.harbour),
  // Low-tide flats: mud around the causeway, sand to the west where the wreck lies.
  rect(-14, 12, -70, -20, LEVEL.mud),
  rect(-48, -14, -60, -20, LEVEL.sand),
  // The causeway, 50 m, then the ramp up onto the island.
  rect(-3, 1, -70, -20, LEVEL.causeway),
  rect(-3, 1, -76, -70, LEVEL.island, LEVEL.causeway),
  // Refuge posts: platform and ramp, beside the causeway.
  ...REFUGES.flatMap((p) => [rect(1, 4, p - 1.5, p + 1.5, REFUGE_HEIGHT), rect(1, 2.5, p + 1.5, p + 5.5, REFUGE_HEIGHT, LEVEL.causeway)]),
  // The island, its jetty, the tower's stair and the lamp room.
  rect(-26, 26, -112, -76, LEVEL.island),
  rect(-22, -18, -76, -66, LEVEL.island),
  HELIX,
  { kind: 'disc', x: TOWER.x, z: TOWER.z, radius: TOWER.radius - TOWER.wall, height: TOWER.lampRoom, open: LAMP_OPENING },
];

/** The buildings, as footprints with one doorway each. Doors are on the street side; the cannery's lower floor is inside its walls. */
export const BUILDINGS: readonly { x0: number; x1: number; z0: number; z1: number; door: Parameters<typeof building>[4]; base: number; height?: number }[] = [
  // Cannery, harbourmaster's office, boathouse, net lofts, chapel, lifeboat house, keeper's cottage.
  { x0: -24, x1: -8, z0: -14, z1: 2, door: { side: 's', at: -16, width: 2.4 }, base: LEVEL.harbour, height: 6 },
  { x0: 8, x1: 16, z0: -8, z1: 0, door: { side: 's', at: 12 }, base: LEVEL.harbour },
  { x0: 26, x1: 36, z0: -14, z1: -4, door: { side: 's', at: 31, width: 2.4 }, base: LEVEL.harbour, height: 5 },
  { x0: -40, x1: -30, z0: -10, z1: -2, door: { side: 's', at: -35 }, base: LEVEL.harbour },
  { x0: -56, x1: -44, z0: -6, z1: 6, door: { side: 'e', at: 0, width: 2 }, base: LEVEL.harbour, height: 7 },
  { x0: 42, x1: 50, z0: -12, z1: -4, door: { side: 's', at: 46 }, base: LEVEL.harbour },
  { x0: 12, x1: 20, z0: -88, z1: -80, door: { side: 'w', at: -84 }, base: LEVEL.island },
];

/** Whether (x, z) is under a roof: inside a building or the lighthouse. */
export const underRoof = (x: number, z: number) =>
  Math.hypot(x - TOWER.x, z - TOWER.z) < TOWER.radius || BUILDINGS.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

/**
 * Shelves with a bandage on each, as in World 1 (blueprint 8: 6 in World 2, 4 on the way and 2 for looking round). Each stands
 * with its back to a wall and faces along its yaw (0 = +Z).
 */
export const SHELVES = [
  { id: 'k-office-1', x: 12.5, z: -7.52, yaw: 0, level: LEVEL.harbour },
  { id: 'k-office-2', x: 15.52, z: -3, yaw: -Math.PI / 2, level: LEVEL.harbour },
  { id: 'k-cannery', x: -8.48, z: 0.9, yaw: -Math.PI / 2, level: LEVEL.harbour },
  { id: 'k-cottage', x: 17, z: -87.52, yaw: 0, level: LEVEL.island },
  { id: 'k-chapel', x: -55.52, z: 3, yaw: Math.PI / 2, level: LEVEL.harbour },
  { id: 'k-lifeboat', x: 46, z: -11.52, yaw: 0, level: LEVEL.harbour },
] as const;
export type ShelfId = (typeof SHELVES)[number]['id'];

export const WALLS: readonly Wall[] = [
  // The gate behind the spawn, and the cliff on either side of the road.
  wallX(-4, 4, 44, LEVEL.cliff),
  wallZ(-4, 34, 44, LEVEL.cliff),
  wallZ(4, 34, 44, LEVEL.cliff),
  ...wallXGaps(-60, 60, 24, [[-2.5, 2.5]], LEVEL.harbour, 4.8),
  wallZ(-2.5, 24, 34, LEVEL.harbour, 5),
  wallZ(2.5, 24, 34, LEVEL.harbour, 5),
  wallX(-4, -2.5, 34, LEVEL.cliff, 1),
  wallX(2.5, 4, 34, LEVEL.cliff, 1),
  // The harbour wall along the water, open at the chapel slipway, the cannery pier, the causeway slipway and the beacon pier.
  ...wallXGaps(-60, 60, -14, [[-46, -42], [-30, -26], [-3, 1], [4, 8]], LEVEL.harbour, 1),
  // Pier parapets.
  wallZ(4, -34, -14, LEVEL.harbour, 1),
  wallZ(8, -34, -14, LEVEL.harbour, 1),
  wallX(4, 8, -34, LEVEL.harbour, 1),
  wallZ(-30, -26, -14, LEVEL.harbour, 1),
  wallZ(-26, -26, -14, LEVEL.harbour, 1),
  wallX(-30, -26, -26, LEVEL.harbour, 1),
  // Ramps that rise out of the flats are walled at the sides, so nothing walks into them from below.
  wallZ(-3, -20, -14, LEVEL.causeway, 1.6),
  wallZ(1, -20, -14, LEVEL.causeway, 1.6),
  wallZ(-46, -20, -14, LEVEL.sand, 1.6),
  wallZ(-42, -20, -14, LEVEL.sand, 1.6),
  wallZ(-3, -76, -70, LEVEL.causeway, 1.8),
  wallZ(1, -76, -70, LEVEL.causeway, 1.8),
  // Refuge posts: rails round the platform (open only to its ramp) and down both sides of the ramp.
  ...REFUGES.flatMap((p) => [
    wallX(1, 4, p - 1.5, LEVEL.mud, 3.3),
    wallZ(4, p - 1.5, p + 1.5, LEVEL.mud, 3.3),
    wallZ(1, p - 1.5, p + 1.5, LEVEL.mud, 3.3),
    wallX(2.5, 4, p + 1.5, LEVEL.mud, 3.3),
    wallZ(1, p + 1.5, p + 5.5, LEVEL.mud, 2.4),
    wallZ(2.5, p + 1.5, p + 5.5, LEVEL.mud, 2.4),
  ]),
  ...BUILDINGS.flatMap((b) => building(b.x0, b.x1, b.z0, b.z1, b.door, b.base, b.height)),
  // The island's low wall, open at the causeway ramp and the jetty; the jetty's parapets.
  ...wallXGaps(-26, 26, -76, [[-3, 1], [-22, -18]], LEVEL.island, 1),
  wallZ(-26, -112, -76, LEVEL.island, 1),
  wallZ(26, -112, -76, LEVEL.island, 1),
  wallX(-26, 26, -112, LEVEL.island, 1),
  wallZ(-22, -76, -66, LEVEL.island, 1),
  wallZ(-18, -76, -66, LEVEL.island, 1),
  wallX(-22, -18, -66, LEVEL.island, 1),
];

/**
 * What the ground sounds like, for the footsteps (the four approved recordings: cobble, stone, wood, mud). Everything
 * else is worked out from the height of the ground: the cliff road and the harbour street are cobbles, the low flats are
 * mud, the rest (quay, yards, causeway, island, tower, cannery) is stone. These rectangles are the wooden floors.
 */
export const WOOD_FLOORS: readonly { x0: number; x1: number; z0: number; z1: number }[] = [
  // Harbourmaster's office, boathouse, keeper's cottage.
  { x0: 8, x1: 16, z0: -8, z1: 0 },
  { x0: 26, x1: 36, z0: -14, z1: -4 },
  { x0: 12, x1: 20, z0: -88, z1: -80 },
  // The two piers.
  { x0: 4, x1: 8, z0: -34, z1: -14 },
  { x0: -30, x1: -26, z0: -26, z1: -14 },
];

/** Where the wind-worn timber creaks (piers, boathouse), and where water drips (cannery, lighthouse stair). Heights in metres. */
export const CREAKS = [{ x: 6, y: 1.4, z: -20 }, { x: -28, y: 1.4, z: -20 }, { x: 31, y: 4, z: -9 }] as const;
export const DRIPS = [{ x: -20, y: 2.5, z: -8 }, { x: -12, y: 2.5, z: -5 }, { x: 0.8, y: 5, z: -96.8 }] as const;

/** Solid round things: harbour lamp posts, the quay beacon, the bronze pylons, the stair's central column, the wreck. */
export const LAMP_POSTS = [-32, -16, 0, 16, 32].map((x) => ({ x, z: 14 }));
export const BEACON = { x: 6, z: -32, radius: 0.7 };
export const PYLONS = [0, 1, 2].map((i) => {
  const a = Math.PI + (i * Math.PI * 2) / 3;
  return { x: TOWER.x + 9 * Math.sin(a), z: TOWER.z + 9 * Math.cos(a) };
});
export const WRECK = { x: -36, z: -48, width: 4, depth: 11, rotation: 0.5 };

/**
 * Cargo left on the quay: crates and barrels, solid, all in corners off every route and clear of everything to be found.
 * `w` is a crate's side or a barrel's width; `on` stands it on the one before.
 */
export const CARGO: readonly { kind: 'crate' | 'barrel'; x: number; z: number; w: number; yaw: number; on?: number }[] = [
  // Between the office and the boathouse, against the quay wall.
  { kind: 'crate', x: 18, z: -12.6, w: 1.15, yaw: 0.2 },
  { kind: 'crate', x: 19.5, z: -12.9, w: 0.95, yaw: -0.3 },
  { kind: 'crate', x: 18.1, z: -12.6, w: 0.8, yaw: 0.6, on: 1.15 },
  { kind: 'barrel', x: 17.3, z: -11.2, w: 0.8, yaw: 0 },
  // Between the boathouse and the lifeboat house.
  { kind: 'barrel', x: 38, z: -12.9, w: 0.8, yaw: 1 },
  { kind: 'barrel', x: 39, z: -13, w: 0.8, yaw: 2 },
  { kind: 'crate', x: 40.4, z: -12.7, w: 1.1, yaw: 0.4 },
  // Under the cliff, along the back of the street.
  { kind: 'crate', x: 11, z: 22.9, w: 1.2, yaw: 0.15 },
  { kind: 'crate', x: 12.5, z: 22.7, w: 1, yaw: -0.4 },
  { kind: 'crate', x: 11.1, z: 22.9, w: 0.85, yaw: 0.5, on: 1.2 },
  { kind: 'barrel', x: 9.7, z: 22.9, w: 0.8, yaw: 0 },
  { kind: 'barrel', x: -12, z: 22.9, w: 0.8, yaw: 0 },
  { kind: 'barrel', x: -13, z: 22.6, w: 0.8, yaw: 1 },
  { kind: 'crate', x: -14.4, z: 22.8, w: 1.1, yaw: 0.3 },
  // Beside the net lofts.
  { kind: 'crate', x: -28.9, z: -3, w: 1, yaw: 0.1 },
  { kind: 'barrel', x: -29.1, z: -4.4, w: 0.8, yaw: 0 },
];

/** The paraffin drum in the cannery, along its sea wall beside where the can is taken from. `x` and `z` are its middle. */
export const PARAFFIN_DRUM = { x: -16.62, z: -11.5, width: 0.92, depth: 0.58 } as const;

/** The harbourmaster's desk, against the office's west wall just behind where the log is read from. `width` is out from the wall. */
export const OFFICE_DESK = { x: 8.5, z: -6.5, width: 0.6, depth: 1.16 } as const;

export const COLLIDERS: readonly Banded[] = [
  ...WALLS.map((w): Banded => ({ kind: 'box', x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2, width: w.x1 - w.x0, depth: w.z1 - w.z0, rotation: 0 })),
  ...SHELVES.map((s): Banded => ({ kind: 'box', x: s.x, z: s.z, width: 1.35, depth: 0.55, rotation: s.yaw })),
  ...LAMP_POSTS.map((p): Banded => ({ kind: 'circle', x: p.x, z: p.z, radius: 0.18 })),
  { kind: 'circle', ...BEACON },
  ...PYLONS.map((p): Banded => ({ kind: 'circle', x: p.x, z: p.z, radius: 0.45 })),
  { kind: 'box', ...WRECK },
  { kind: 'box', ...OFFICE_DESK, rotation: 0 },
  { kind: 'box', ...PARAFFIN_DRUM, rotation: 0 },
  ...CARGO.filter((c) => !c.on).map((c): Banded => (c.kind === 'crate' ? { kind: 'box', x: c.x, z: c.z, width: c.w, depth: c.w, rotation: c.yaw } : { kind: 'circle', x: c.x, z: c.z, radius: c.w / 2 })),
  // The sides of the cannery's lower floor: solid to anyone standing below the yard, the steps the only way up.
  ...([[-24, POOL.x0, -14, POOL.z1], [POOL.x1, -8, -14, POOL.z1], [POOL.x0, POOL.x1, -14, POOL.z0]] as const).map(
    ([x0, x1, z0, z1]): Banded => ({ kind: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, rotation: 0, band: { min: -Infinity, max: LEVEL.harbour - 0.4 } }),
  ),
  // The tower: the door is open only at the foot of the stair; above it the wall is whole.
  ...ringWall(TOWER.x, TOWER.z, TOWER.radius, TOWER.wall, 28, [
    { angle: 0, width: TOWER.door, band: { min: LEVEL.island + 2, max: Infinity } },
  ]),
  { kind: 'circle', x: TOWER.x, z: TOWER.z, radius: TOWER.column, band: { min: -Infinity, max: TOWER.lampRoom - 0.2 } },
  // The lamp in the lamp room.
  { kind: 'circle', x: TOWER.x, z: TOWER.z, radius: 0.7, band: { min: TOWER.lampRoom - 0.2, max: Infinity } },
];

/** Named places, for the map. */
export const AREAS = [
  { label: 'Gate', x: 0, z: 40 },
  { label: 'Cliff road', x: 0, z: 30 },
  { label: 'Harbour street', x: -8, z: 18 },
  { label: 'Cannery', x: -16, z: -6 },
  { label: "Harbourmaster's office", x: 12, z: -4 },
  { label: 'Boathouse', x: 31, z: -9 },
  { label: 'Net lofts', x: -35, z: -6 },
  { label: 'Chapel', x: -50, z: 0 },
  { label: 'Lifeboat house', x: 46, z: -8 },
  { label: 'Quay beacon', x: 6, z: -30 },
  { label: 'Causeway', x: -8, z: -45 },
  { label: 'Wreck', x: -36, z: -54 },
  { label: 'Lighthouse', x: 0, z: -101 },
  { label: "Keeper's cottage", x: 16, z: -84 },
] as const;

export type { Wall };

/**
 * The night: dim enough that the dark means something, with just enough moon to read the shapes of the harbour before the
 * lantern is found. The lantern is then the light that matters. All of it is lighting values only.
 */
export const LIGHTING = {
  sky: '#0d1824',
  fogDensity: 0.02,
  hemisphere: { sky: '#6a82a6', ground: '#1a1712', intensity: 0.9 },
  moon: { color: '#9fb4d0', intensity: 0.8, position: [-30, 40, -60] as const },
  ambient: 0.14,
  /** Carried by the player once taken: a warm pool of light, with a small flicker. */
  lantern: { color: '#ffb360', intensity: 11, distance: 22, decay: 1.2, flicker: 0.1 },
  /** The lit lamp: strong enough to light the room and the island, not so strong that standing beside it whites out the view. */
  lamp: { intensity: 8, distance: 40, decay: 1.6, glow: 0.9 },
} as const;

/**
 * How much the game tells the player. The objective line shows for `objectiveShown` seconds when it changes, then goes quiet
 * (the map always shows it); after `remindAfter` seconds without progress it comes back, with pins on the map. A prompt to
 * use something only appears when the player is looking within `facing` degrees of it, or is right on top of it.
 */
export const GUIDE = { objectiveShown: 8, remindAfter: 90, facing: 55, closeEnough: 0.7 } as const;
