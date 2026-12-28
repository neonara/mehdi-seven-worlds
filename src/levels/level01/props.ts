/**
 * Where every prop stands. Pure data plus the maths that turns it into world
 * positions, colliders and light sources. Model sizes come from the asset
 * pipeline's report, so colliders follow the files that are actually shipped.
 */
import report from '../../../scripts/assets/report.json';
import type { ModelId } from '../../core/assets';
import type { Collider } from '../../core/collision';
import { BOUNDS, BUILDINGS, LAMPS } from './level01.config';
import type { Supply } from './story/story';
import { CHURCH_DOOR, STRUCTURES, toWorld } from './structures';

export interface Placement {
  model: ModelId;
  /** Structure the coordinates are local to; world coordinates when omitted. */
  on?: string;
  x: number;
  y?: number;
  z: number;
  /** Radians, relative to the structure. Models face +Z. */
  yaw?: number;
  scale?: number;
  /** Defaults to true for anything standing on the floor. */
  solid?: boolean;
  /** A name for a prop the director may move, such as `house-a.chair`, or for a shelf, the supply that lies on it. */
  tag?: string;
}

export interface Placed {
  model: ModelId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  solid: boolean;
  tag?: string;
}

const QUARTER = Math.PI / 2;
const HALF = Math.PI;

const at = (on: string) => (model: ModelId, x: number, z: number, extra: Partial<Placement> = {}): Placement => ({
  model,
  on,
  x,
  z,
  ...extra,
});
const world = (model: ModelId, x: number, z: number, extra: Partial<Placement> = {}): Placement => ({
  model,
  x,
  z,
  ...extra,
});

const houseA = at('house-a');
const houseB = at('house-b');
const houseC = at('house-c');
const south = at('house-south');
const garage = at('garage');
const church = at('church');

const TABLE_TOP = 0.8;
const CABINET_TOP = 1.182;
const BENCH_TOP = 0.92;
const ALTAR_TOP = 1.09;

const INTERIORS: Placement[] = [
  // House A: the radio goes on the table, the fuse near the cabinet.
  houseA('PROP_Table', -2.4, -1.2),
  houseA('PROP_Chair', -2.4, -2.1, { tag: 'house-a.chair' }),
  houseA('PROP_Chair', -3.45, -1.2, { yaw: QUARTER }),
  houseA('PROP_Lantern', -2.75, -1.15, { y: TABLE_TOP }),
  houseA('PROP_Cabinet', -0.4, -3.32),
  houseA('PROP_Frame', -0.4, -3.35, { y: CABINET_TOP, yaw: -QUARTER }),
  houseA('PROP_Shelf', 2.3, -3.33, { tag: 'supplies-house-a' }),
  houseA('PROP_Barrel', 3.6, 3),
  houseA('PROP_CrateB', 3.85, 1.7, { yaw: QUARTER }),

  // House B: the right wall stays clear for the power switch.
  houseB('PROP_Table', 1.6, -1.1),
  houseB('PROP_Chair', 1.6, -2, { tag: 'house-b.chair' }),
  houseB('PROP_Lantern', 1.9, -1.1, { y: TABLE_TOP }),
  houseB('PROP_Shelf', -3.33, -0.6, { yaw: QUARTER, tag: 'supplies-house-b' }),
  houseB('PROP_CrateA', 2.95, -2.45),
  houseB('PROP_CrateB', 2.95, -2.35, { y: 0.464, yaw: 1.3 }),
  houseB('PROP_Barrel', -3.15, -2.6),
  houseB('PROP_Bucket', -3.25, 2.4),

  // Garage.
  garage('PROP_Lantern', -2.7, -3.65, { y: BENCH_TOP }),
  garage('PROP_Barrel', 4.6, -3.6),
  garage('PROP_Barrel', 3.8, -3.65),
  garage('PROP_Barrel', 4.65, -2.8),
  garage('PROP_CrateA', -4.75, -1),
  garage('PROP_CrateB', -4.75, -1.1, { y: 0.464, yaw: QUARTER + 0.2 }),
  garage('PROP_CrateB', -4.8, 0.7, { yaw: QUARTER }),
  garage('PROP_Shelf', 4.75, 0.6, { yaw: -QUARTER, tag: 'supplies-garage' }),
  garage('PROP_Bucket', 0.2, -3.75),

  // Church: pews face the altar, leaving a centre aisle.
  ...[-3, -1.5, 0, 1.5, 3].flatMap((z) => [
    church('PROP_Pew', -1.45, z, { yaw: HALF }),
    church('PROP_Pew', 1.45, z, { yaw: HALF }),
  ]),
  church('PROP_TableLong', -3.55, -5.6, { yaw: QUARTER }),
  church('PROP_Lantern', -0.9, -6.2, { y: ALTAR_TOP }),
  church('PROP_Lantern', 0.9, -6.2, { y: ALTAR_TOP }),
];

const STREETS: Placement[] = [
  houseA('PROP_Lantern', 1.35, 4.35, { solid: false }),
  houseA('PROP_Barrel', -3.9, 4.5),
  // Glass on the ground beside the clutter: small things to shoot at.
  world('PROP_Bottle', -6.3, 8.2, { solid: false }),
  world('PROP_Jar', -6.6, 8.6, { solid: false }),
  world('PROP_Bottle', 9.4, 5.1, { solid: false, yaw: 1.2 }),
  world('PROP_Jar', 9.7, 5.5, { solid: false }),
  world('PROP_Bottle', -26.2, -1.0, { solid: false }),
  // Barricades: half-built defences across the street's edges. Wood goes to a few blows or a magazine.
  world('PROP_Barricade', -13, 5.2, { yaw: 0.15 }),
  world('PROP_Barricade', 3.4, 9.4, { yaw: -0.1 }),
  world('PROP_Barricade', 19.5, 11, { yaw: 0.5 }),
  world('PROP_Barricade', -22, -6.5, { yaw: -0.3 }),
  houseA('PROP_Barrel', -3.1, 4.55),
  houseA('PROP_CrateA', 5.1, -1.2),
  houseB('PROP_Bucket', -1.5, 3.85),
  houseB('PROP_CrateB', 2.9, 3.85),
  houseC('PROP_Barrel', 2.9, 3.95),
  houseC('PROP_CrateB', 1.9, 3.8),
  south('PROP_Barrel', -4.7, 4.45),
  south('PROP_CrateA', 4.6, 4.4, { yaw: QUARTER }),
  south('PROP_Barrel', 3.5, 4.45),
  garage('PROP_Barrel', -4.7, 5),
  garage('PROP_Barrel', -3.9, 5.05),
  garage('PROP_CrateB', -4.4, 5.8, { yaw: 0.4 }),
  // Cover along the main street.
  world('PROP_CrateA', -8.4, 7.6, { yaw: 0.9 }),
  world('PROP_Barrel', -7.2, 8.45),
  world('PROP_Barrel', 10.2, 5.4),
  world('PROP_CrateA', 11.1, 5.9, { yaw: -0.4 }),
  world('PROP_Barrel', -27.6, -1.4),
  world('PROP_CrateB', -26.8, -1.9, { yaw: 0.6 }),
  world('PROP_Bucket', 3.3, 1.5),
  // Against the church's east side, leaving the generator spot (further forward) clear.
  church('PROP_Barrel', 6, -5),
  church('PROP_CrateA', 6.05, -3.6),
];

/** Lanterns bracketed to house walls, above head height. `z` puts the bracket on the face. */
const WALL_LAMPS: Placement[] = [
  houseA('PROP_StreetLampWall', 4.91, 1.5, { y: 1.9, yaw: QUARTER, solid: false }),
  houseC('PROP_StreetLampWall', -2.7, 3.91, { y: 1.9, solid: false }),
  south('PROP_StreetLampWall', 4.4, 4.41, { y: 2, solid: false }),
  garage('PROP_StreetLampWall', 4.6, 4.9, { y: 2, solid: false }),
];

const POSTS: Placement[] = LAMPS.map(([x, z]) => world('PROP_StreetLampPost', x, z, { solid: false }));

const REAR: Placement[] = [
  at('gate-rear')('PROP_GateRear', 0, 0),
  // One lantern on each pillar, so the way out can be picked out in the dark.
  ...[-1.8, 1.8].map((x) => at('gate-rear')('PROP_Lantern', x, 0, { y: 3.55, solid: false })),
];

function resolve({ on, x, y = 0, z, yaw = 0, scale = 1, solid, model, tag }: Placement): Placed {
  const structure = on ? STRUCTURES.find((s) => s.id === on) : undefined;
  if (on && !structure) throw new Error(`Unknown structure: ${on}`);
  const p = structure ? toWorld(structure, x, z) : { x, z };
  return { model, x: p.x, y, z: p.z, yaw: (structure?.rotation ?? 0) + yaw, scale, solid: solid ?? y === 0, ...(tag && { tag }) };
}

export const PROPS: Placed[] = [...INTERIORS, ...STREETS, ...WALL_LAMPS, ...POSTS, ...REAR].map(resolve);

/** The shelves that hold a bandage, each under the name of its supply. */
export const SUPPLY_SHELVES = PROPS.filter((p) => p.model === 'PROP_Shelf' && p.tag).map((p) => ({ id: p.tag as Supply, x: p.x, y: p.y, z: p.z, yaw: p.yaw }));

/**
 * Sizes of the models made for the combat expansion (scripts/assets/props/build_*.py). They are not run through
 * the optimiser, so they are not in its report; these are read back from the shipped files.
 */
const ORIGINAL_BOUNDS: Partial<Record<ModelId, { min: [number, number, number]; max: [number, number, number] }>> = {
  PROP_Barricade: { min: [-0.976, 0, -0.091], max: [0.989, 1.365, 0.205] },
  PROP_Bottle: { min: [-0.0405, 0, -0.0405], max: [0.0405, 0.3, 0.0405] },
  PROP_Jar: { min: [-0.055, 0, -0.0545], max: [0.055, 0.18, 0.0545] },
};

export function modelBounds(model: ModelId) {
  const original = ORIGINAL_BOUNDS[model];
  if (original) return original;
  const found = report.models.find((m) => m.out.endsWith(`/${model}.glb`));
  if (!found) throw new Error(`No size recorded for ${model}`);
  return found.bounds as { min: [number, number, number]; max: [number, number, number] };
}

/** Floor footprint of a placed model as an oriented box. */
export function footprint(p: Placed) {
  const { min, max } = modelBounds(p.model);
  const offset = toWorld(
    { x: p.x, z: p.z, rotation: p.yaw },
    ((min[0] + max[0]) / 2) * p.scale,
    ((min[2] + max[2]) / 2) * p.scale,
  );
  return {
    kind: 'box' as const,
    ...offset,
    width: (max[0] - min[0]) * p.scale,
    depth: (max[2] - min[2]) * p.scale,
    rotation: p.yaw,
  };
}

/** The church door stands open until the key puzzle exists (M4). */
export const CHURCH_DOOR_PROP = (() => {
  const b = BUILDINGS.find((b) => b.id === 'church')!;
  const scale = 1.09;
  // The model is centred 4 cm left of its origin. The wall's centre line is at d/2 - 0.4.
  const local = { x: CHURCH_DOOR.x + 0.044 * scale, z: b.depth / 2 - 0.4 };
  const origin = toWorld(b, local.x, local.z);
  /** Each leaf swings inwards about its outer edge. */
  const leaves = [
    { node: 'large_castle_door_right', hinge: 0.92, angle: -1.65 },
    { node: 'large_castle_door_left', hinge: -1.01, angle: 1.65 },
  ];
  return { ...origin, yaw: b.rotation, scale, leaves, width: 0.97 * scale };
})();

export const DOOR_OPEN_COLLIDERS: Collider[] = CHURCH_DOOR_PROP.leaves.map((leaf) => {
  const d = CHURCH_DOOR_PROP;
  const hinge = toWorld({ x: d.x, z: d.z, rotation: d.yaw }, leaf.hinge * d.scale, -d.width / 2);
  return { kind: 'box', ...hinge, width: 0.14, depth: d.width, rotation: d.yaw };
});

/** The two leaves shut across the doorway. */
export const DOOR_CLOSED_COLLIDER = (() => {
  const d = CHURCH_DOOR_PROP;
  return { kind: 'box' as const, x: d.x, z: d.z, width: CHURCH_DOOR.width, depth: 0.25, rotation: d.yaw };
})();

export const GATE_COLLIDER = footprint(PROPS.find((p) => p.model === 'PROP_GateRear')!);

/** Props that never move. */
const SOLID_PROPS = PROPS.filter((p) => p.solid && p.model !== 'PROP_GateRear');
export const PROP_COLLIDERS: Collider[] = SOLID_PROPS.map(footprint);

/** A name for one placed prop, to tell it apart from others of its model. */
export const propKey = (p: Pick<Placed, 'model' | 'x' | 'y' | 'z'>) => `${p.model}@${p.x.toFixed(2)},${p.z.toFixed(2)},${p.y.toFixed(2)}`;

/** The collider of each solid prop, by its key: so that one that is broken can be taken out of the player's way. */
export const COLLIDER_OF = new Map<string, Collider>(SOLID_PROPS.map((p, i) => [propKey(p), PROP_COLLIDERS[i]]));

export interface LightSource {
  /** Position in LIGHT_SOURCES: the street lamps come first, in the order of LAMPS. */
  id: number;
  x: number;
  y: number;
  z: number;
  intensity: number;
  /** Dark until the church generator runs. */
  needsPower: boolean;
}

/** The few lamps still burning before the power is restored: enough to find the way. */
export const EMERGENCY_POSTS = [0, 1, 3];

/** Whether a lamp placed at this spot is one that waits for the generator. */
export function needsPower(x: number, z: number) {
  const post = LAMPS.findIndex(([lx, lz]) => lx === x && lz === z);
  if (post >= 0) return !EMERGENCY_POSTS.includes(post);
  const onHouse = (id: string) => {
    const b = BUILDINGS.find((b) => b.id === id)!;
    return Math.hypot(b.x - x, b.z - z) < Math.max(b.width, b.depth) * 0.75;
  };
  return onHouse('house-c') || onHouse('house-south');
}

/** Street lamps first: they are the brightest. */
export const LIGHT_SOURCES: LightSource[] = [
  ...LAMPS.map(([x, z]) => ({ x, y: 3.35, z, intensity: 38, needsPower: needsPower(x, z) })),
  ...PROPS.filter((p) => p.model === 'PROP_StreetLampWall').map((p) => {
    const lantern = toWorld({ x: p.x, z: p.z, rotation: p.yaw }, 0, 0.28);
    return { ...lantern, y: p.y + 1.15, intensity: 16, needsPower: needsPower(p.x, p.z) };
  }),
].map((source, id) => ({ id, ...source }));

export const lightsOn = (power: boolean) => LIGHT_SOURCES.filter((l) => power || !l.needsPower);

/** Small flames: they glow but do not light the scene. */
export const LANTERN_GLOWS = PROPS.filter((p) => p.model === 'PROP_Lantern').map((p) => ({
  x: p.x,
  y: p.y + 0.22,
  z: p.z,
}));

/** Ferns along the edge of the forest, deterministic so screenshots are comparable. */
export function fernPositions(count: number) {
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
  const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
  const rx = (BOUNDS.maxX - BOUNDS.minX) / 2;
  const rz = (BOUNDS.maxZ - BOUNDS.minZ) / 2;
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const k = 1 / Math.max(Math.abs(cos), Math.abs(sin));
    const out = -0.4 + random() * 4;
    return {
      x: cx + cos * k * (rx + out),
      z: cz + sin * k * (rz + out),
      yaw: random() * Math.PI * 2,
      scale: 0.8 + random() * 0.7,
      variant: Math.floor(random() * 4),
    };
  });
}
