/**
 * World 3, The Night Ward: the map and its numbers as data (docs/world-3-design.md). Rendering, collision, navigation and
 * the tests all come from here, so what is seen is what is bumped into. North is -Z. One storey, all on the flat.
 */
import type { Bounds, Collider, Vec2 } from '../../core/collision';

export type Box = Extract<Collider, { kind: 'box' }>;

export const BOUNDS: Bounds = { minX: -22, maxX: 22, minZ: -54, maxZ: 48 };
export const SPAWN = { x: 0, z: 45.5, yaw: 0 };
export const HEIGHT = { room: 3.4, theatre: 7, yard: 4.5 } as const;
const T = 0.3;

export interface Wall { x0: number; x1: number; z0: number; z1: number; height: number }
type Gap = readonly [centre: number, width: number];

/** A straight wall from `a` to `b`, less its doorways. `at` is the coordinate it stands on. */
function run(axis: 'x' | 'z', at: number, a: number, b: number, height: number, gaps: readonly Gap[] = []): Wall[] {
  const out: Wall[] = [];
  const put = (from: number, to: number) => {
    if (to - from < 0.01) return;
    out.push(axis === 'x' ? { x0: from, x1: to, z0: at - T / 2, z1: at + T / 2, height } : { x0: at - T / 2, x1: at + T / 2, z0: from, z1: to, height });
  };
  let from = a;
  for (const [c, w] of [...gaps].sort((p, q) => p[0] - q[0])) {
    put(from, c - w / 2);
    from = c + w / 2;
  }
  put(from, b);
  return out;
}

const R = HEIGHT.room;
export const WALLS: readonly Wall[] = [
  ...run('x', 48, -12, 12, HEIGHT.yard),
  ...run('z', -12, 30, 48, HEIGHT.yard),
  ...run('z', 12, 30, 48, HEIGHT.yard),
  ...run('x', 30, -20, 22, HEIGHT.yard, [[0, 2.4]]),
  ...run('x', 20, -20, -10, R),
  ...run('x', 18, -10, 22, R, [[0, 2]]),
  ...run('x', 16, -22, -2.5, R),
  ...run('x', 16, 2.5, 14, R),
  ...run('x', 8, 2.5, 14, R),
  ...run('x', 6, 2.5, 18, R),
  ...run('x', 2, -22, -2.5, R, [[-18, 1.6]]),
  ...run('x', -4, -22, -14, R),
  ...run('x', -6, 2.5, 18, R),
  ...run('x', -8, -10, -2.5, R),
  ...run('x', -14, -10, -2.5, R),
  ...run('x', -20, -10, -2.5, R),
  ...run('x', -18, 2.5, 10, R),
  ...run('x', -26, -14, 14, HEIGHT.theatre, [[0, 2.4]]),
  ...run('x', -54, -14, 14, HEIGHT.theatre),
  ...run('z', -20, 20, 30, R),
  ...run('z', -10, 18, 30, R, [[27, 1.6]]),
  ...run('z', 10, 18, 30, R, [[24, 1.8]]),
  ...run('z', 22, 18, 30, R),
  ...run('z', -2.5, -26, 18, R, [[13, 1.8], [5, 1.8], [-11, 1.4], [-17, 1.4], [-23, 1.4]]),
  ...run('z', 2.5, -26, 18, R, [[12, 1.8], [0, 1.8], [-22, 1.6]]),
  ...run('z', -22, -4, 16, R),
  ...run('z', -14, -4, 2, R),
  ...run('z', 14, 8, 16, R),
  ...run('z', 18, -6, 6, R),
  ...run('z', -10, -26, -8, R),
  ...run('z', 10, -26, -18, R),
  ...run('z', -14, -54, -26, HEIGHT.theatre),
  ...run('z', 14, -54, -26, HEIGHT.theatre),
];

const box = (w: { x0: number; x1: number; z0: number; z1: number }): Box => ({
  kind: 'box', x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2, width: w.x1 - w.x0, depth: w.z1 - w.z0, rotation: 0,
});

export interface Room { id: string; x0: number; x1: number; z0: number; z1: number; height: number; floor: 'stone' | 'tile' | 'wood'; safe?: true }
export const ROOMS: readonly Room[] = [
  { id: 'lobby', x0: -10, x1: 10, z0: 18, z1: 30, height: R, floor: 'tile' },
  { id: 'lodge', x0: -20, x1: -10, z0: 20, z1: 30, height: R, floor: 'wood', safe: true },
  { id: 'dayroom', x0: 10, x1: 22, z0: 18, z1: 30, height: R, floor: 'wood' },
  { id: 'corridor', x0: -2.5, x1: 2.5, z0: -26, z1: 18, height: R, floor: 'tile' },
  { id: 'ward', x0: -22, x1: -2.5, z0: 2, z1: 16, height: R, floor: 'tile' },
  { id: 'dispensary', x0: 2.5, x1: 14, z0: 8, z1: 16, height: R, floor: 'tile' },
  { id: 'plant', x0: 2.5, x1: 18, z0: -6, z1: 6, height: R, floor: 'stone' },
  { id: 'linen', x0: -22, x1: -14, z0: -4, z1: 2, height: R, floor: 'wood' },
  { id: 'room5', x0: -10, x1: -2.5, z0: -14, z1: -8, height: R, floor: 'tile' },
  { id: 'room6', x0: -10, x1: -2.5, z0: -20, z1: -14, height: R, floor: 'tile' },
  { id: 'room7', x0: -10, x1: -2.5, z0: -26, z1: -20, height: R, floor: 'tile' },
  { id: 'scrub', x0: 2.5, x1: 10, z0: -26, z1: -18, height: R, floor: 'tile', safe: true },
  { id: 'theatre', x0: -14, x1: 14, z0: -54, z1: -26, height: HEIGHT.theatre, floor: 'tile' },
];
export const YARD = { id: 'yard', x0: -12, x1: 12, z0: 30, z1: 48 } as const;
const within = (r: { x0: number; x1: number; z0: number; z1: number }, p: Vec2) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;
/** The room a point is in, or 'yard', or null in the thickness of a wall. */
export const roomAt = (p: Vec2): string | null => ROOMS.find((r) => within(r, p))?.id ?? (within(YARD, p) ? 'yard' : null);
export const isSafe = (p: Vec2) => ROOMS.some((r) => r.safe && within(r, p));

/** The ways that open and close. `x`/`z` is the middle of the opening; each is solid while shut. */
export const DOORS = {
  ward: { x: 0, z: 18, width: 2, depth: 0.2 },
  shutter: { x: 0, z: -8, width: 5, depth: 0.2 },
  theatre: { x: 0, z: -26, width: 2.4, depth: 0.2 },
  linen: { x: -18, z: 2, width: 1.6, depth: 0.4 },
} as const;
export type DoorId = keyof typeof DOORS;
export const doorBox = (id: DoorId): Box => ({ kind: 'box', ...DOORS[id], rotation: 0 });
/** The staff never enter a safe room: to them these doorways are walls. */
export const SAFE_DOORS: readonly Box[] = [
  { kind: 'box', x: -10, z: 27, width: 0.3, depth: 1.6, rotation: 0 },
  { kind: 'box', x: 2.5, z: -22, width: 0.3, depth: 1.6, rotation: 0 },
];

export type FurnitureKind = 'bed' | 'desk' | 'shelf' | 'cabinet' | 'generator' | 'pillar' | 'table' | 'bench' | 'fountain';
export interface Furniture { kind: FurnitureKind; x: number; z: number; width: number; depth: number; height: number }
const f = (kind: FurnitureKind, x: number, z: number, width: number, depth: number, height: number): Furniture => ({ kind, x, z, width, depth, height });
const bed = (x: number, z: number) => f('bed', x, z, 1, 2.1, 0.75);
export const FURNITURE: readonly Furniture[] = [
  f('fountain', 0, 38, 3, 3, 0.8),
  f('bench', -8, 38, 0.6, 2, 0.5), f('bench', 8, 38, 0.6, 2, 0.5),
  f('desk', 0, 22.5, 4, 0.9, 1.1), f('bench', -8.8, 22, 0.6, 2.4, 0.5), f('bench', 8.8, 20.5, 0.6, 2.4, 0.5),
  f('desk', -16, 21, 2.2, 0.9, 0.8), bed(-19, 27.5), f('shelf', -12.5, 29.4, 2, 0.5, 2),
  f('table', 16, 24, 1.6, 1.6, 0.75), f('bench', 21.3, 26, 0.6, 3, 0.5), f('shelf', 14, 18.5, 2.4, 0.5, 2),
  bed(-20, 14.6), bed(-16.5, 14.6), bed(-13, 14.6), bed(-9.5, 14.6), bed(-6, 14.6),
  bed(-13.5, 3.5), bed(-10, 3.5), bed(-6.5, 3.5),
  f('cabinet', 13.4, 12, 0.7, 1.8, 2), f('shelf', 8, 15.4, 3, 0.6, 2), f('desk', 8, 11, 2.4, 0.8, 0.9),
  f('generator', 14, 0, 2.4, 3.6, 1.8), f('shelf', 8, 5.4, 3, 0.6, 2),
  f('shelf', -21.4, -1, 0.6, 4, 2), f('table', -16, -3, 1.6, 0.8, 0.8),
  bed(-8.8, -9.4), bed(-8.8, -15.4), bed(-8.8, -21.4),
  f('desk', 9.4, -22, 0.8, 3, 0.9),
  f('table', 0, -40, 1, 2.2, 0.95),
  f('pillar', -6, -33, 1.2, 1.2, 7), f('pillar', 6, -33, 1.2, 1.2, 7), f('pillar', -6, -48, 1.2, 1.2, 7), f('pillar', 6, -48, 1.2, 1.2, 7),
];
const solid = (i: Furniture): Box => ({ kind: 'box', x: i.x, z: i.z, width: i.width, depth: i.depth, rotation: 0 });
export const WALL_BOXES: readonly Box[] = WALLS.map(box);
export const FURNITURE_BOXES: readonly Box[] = FURNITURE.map(solid);
/** What stops a sight line and a bullet: walls, and furniture taller than a person's chest. */
export const TALL_BOXES: readonly Box[] = FURNITURE.filter((i) => i.height >= 1.7).map(solid);

/** Lamps in the theatre: the light, its switch on the wall, and the tray that stands under it. */
export const LAMPS = [
  { id: 'lamp-w', x: -9, z: -40, switch: { x: -13.5, z: -40 }, tray: 'tray-w' },
  { id: 'lamp-e', x: 9, z: -40, switch: { x: 13.5, z: -40 }, tray: 'tray-e' },
  { id: 'lamp-n', x: 0, z: -47, switch: { x: 0, z: -53.5 }, tray: 'tray-n' },
] as const;
export const LAMP = { radius: 3.2, burn: 1.6, recharge: 9 } as const;

/**
 * The lamp's lesson, once, from a distance: the power brings the Matron to the plant room, and the lamp inside its door
 * comes on over her. He sees what light does to her before he has to use it. `wait` is how long she stands there at most
 * for him to look round; `from` is where she comes from if she was far away and out of sight.
 */
export const LESSON = { id: 'lamp-plant', x: 6, z: 0, near: 1.2, wait: 3, looking: 0.75, giveUp: 25, flinch: 3.2, from: { x: 0, z: 9 }, away: { x: -12, z: 9 } } as const;

/**
 * Three moments with the Matron in the wards, each once. `pass`: she walks by the dispensary's doorway as he turns from the
 * cabinet, and the dead lamp there comes on over her for `light.seconds`. `lean`: he stands still near her, and she comes, listens over him, and goes. `door`: she is in Room 7's doorway
 * when he turns from the wall. She is only ever put where he cannot see her come.
 */
export const SCARES = {
  looking: 0.8, away: 0.1,
  pass: { from: { x: 0, z: 14.4 }, door: { x: 2.5, z: 12 }, leg: 0, wait: 6, light: { lamp: 'corr-1', x: 1.15, y: 2.1, z: 12.2, power: 26, seconds: 5 } },
  lean: { still: 1.2, within: 9, beyond: 2, walk: 1.1, stop: 1.55, seconds: 3.4, spare: 4 },
  door: { at: { x: -1.5, z: -23 }, leg: 0, seconds: 2.4, wait: 9 },
} as const;

/**
 * For the five names. Whoever has found every wristband goes into the theatre with five lights burning at the far end. Once in
 * each fight, the blow that would have killed him does not: they flare, the Matron reels, and they go out.
 */
export const VIGIL = { names: 5, health: 45, safe: 2, flare: 2, lights: [-5, -2.5, 0, 2.5, 5].map((x, i) => ({ x, y: 3.1 + (i % 2) * 0.35, z: -53.5 })) } as const;

/** Trays of instruments. Set one and it falls after `fuse` seconds, somewhere the player no longer is. */
export const TRAYS = [
  { id: 'tray-corridor', x: 1.9, z: 7 }, { id: 'tray-ward', x: -11.5, z: 9 }, { id: 'tray-plant', x: 6, z: -4.8 }, { id: 'tray-north', x: 1.9, z: -13 },
  { id: 'tray-w', x: -9, z: -41.2 }, { id: 'tray-e', x: 9, z: -41.2 }, { id: 'tray-n', x: 1.2, z: -47 },
] as const;
export const TRAY = { fuse: 4, loud: 24, reset: 10 } as const;

/** How long the noise mark stays up after a sound, and after somebody has turned to it. */
export const EAR = { shown: 0.7, heard: 1.4 } as const;

/** How far each sound carries, in metres, in the open. A wall between cuts it to `muffle`. */
export const NOISE = { crouch: 1.5, walk: 6, sprint: 14, landing: 9, impact: 9, shot: 40, generator: 60, muffle: 0.6 } as const;

export const ORDERLY = {
  health: 110, radius: 0.35, height: 1.85, walk: 1.2, run: 3.7, turn: 5,
  sight: { lit: 14, dark: 9, crouched: 5, arc: (55 * Math.PI) / 180 },
  notice: 0.45, reach: 1.5, windup: 0.6, strike: 0.2, recover: 0.9, damage: 16, stagger: 0.45, search: 5, pause: 2.5, giveUp: 3, points: 100,
} as const;
export const SUTURE = { wake: 5, leash: 9, rest: 1.6 } as const;

export const MATRON = {
  health: 900, phases: 3, radius: 0.5, height: 2.5,
  walk: 1.5, hunt: 3.4, turn: 4, wild: 11,
  reach: 2.1, touch: 1.15, windup: 0.9, strike: 0.25, recover: 1.3, damage: 28,
  /** Seconds a sound stays worth following, and seconds she stands listening once there. */
  memory: 6, search: 3.5,
  stunned: 6, crashed: 4, phaseBreak: 2.5,
  scream: { every: 13, windup: 1.3, speed: 9, range: 22, width: 0.9, damage: 18 },
  charge: { aim: 1.1, seconds: 2.2, damage: 34 },
  points: 1000,
} as const;

export interface Post { id: string; route: readonly Vec2[] }
export const ORDERLIES: readonly (Post & { after: 'start' | 'keys' | 'power' | 'boss2' })[] = [
  { id: 'o-ward', after: 'keys', route: [{ x: -19, z: 9 }, { x: -5, z: 9 }] },
  { id: 'o-corridor', after: 'keys', route: [{ x: 0, z: -5 }, { x: 0, z: 15 }] },
  { id: 'o-plant', after: 'keys', route: [{ x: 6, z: 2 }, { x: 10.5, z: -3 }] },
  { id: 'o-day', after: 'start', route: [{ x: 13, z: 21 }, { x: 19, z: 28 }] },
  { id: 'o-north', after: 'power', route: [{ x: 0, z: -11 }, { x: 0, z: -24 }] },
  { id: 'o-boss-a', after: 'boss2', route: [{ x: -11, z: -29 }, { x: -11, z: -51 }] },
  { id: 'o-boss-b', after: 'boss2', route: [{ x: 11, z: -29 }, { x: 11, z: -51 }] },
];
/** Under the beds they start from. */
export const SUTURES: readonly (Vec2 & { id: string })[] = [
  { id: 's-1', x: -16.5, z: 14.6 }, { id: 's-2', x: -9.5, z: 14.6 }, { id: 's-3', x: -10, z: 3.5 }, { id: 's-5', x: -8.8, z: -9.4 }, { id: 's-6', x: -8.8, z: -15.4 },
];
export const MATRON_START = { ward: { x: 0, z: -6 }, theatre: { x: 0, z: -50 } } as const;
export const MATRON_ROUTE: readonly Vec2[] = [{ x: 0, z: -5 }, { x: 0, z: 9 }, { x: -12, z: 9 }, { x: 0, z: 14 }, { x: 5, z: 0 }];
export const THEATRE_ROUTE: readonly Vec2[] = [{ x: -10, z: -31 }, { x: 10, z: -31 }, { x: 10, z: -51 }, { x: -10, z: -51 }];
export const WAYPOINTS: readonly Vec2[] = [
  { x: 0, z: 26 }, { x: 8, z: 24 }, { x: 12, z: 21 }, { x: 13, z: 28 }, { x: 19, z: 28 }, { x: 20, z: 20.5 }, { x: 0, z: 13 }, { x: 0, z: 5 }, { x: 0, z: 0 }, { x: -4.5, z: 13 }, { x: -4.5, z: 9 }, { x: -19, z: 9 },
  { x: 5, z: 12 }, { x: 5, z: 0 }, { x: 0, z: -11 }, { x: 0, z: -24 }, { x: 0, z: -29 }, ...THEATRE_ROUTE,
];
