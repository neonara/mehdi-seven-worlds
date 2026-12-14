/**
 * Approved third-party assets. Adding an entry is an asset approval: see
 * design/level-01/asset-checklist.md. All sources are Poly Haven, CC0.
 */

/** Ordinary props. A higher figure needs individual approval for that asset. */
export const PROP_BUDGET = 2000;

/**
 * @typedef {object} ModelSpec
 * @property {string} id       Poly Haven asset id
 * @property {string} out      path under public/assets
 * @property {number} maxTris
 * @property {number} texture  longest texture side in pixels
 * @property {boolean} [keepNodes] do not merge meshes (sets, door leaves)
 * @property {'blender'} [decimator] use Blender where meshoptimizer damages the shape
 */

const prop = (id, out, texture = 512, extra = {}) => ({
  id,
  out: `props/${out}.glb`,
  maxTris: PROP_BUDGET,
  texture,
  ...extra,
});

/** @type {ModelSpec[]} */
export const MODELS = [
  prop('large_castle_door', 'PROP_DoorChurch', 1024, { keepNodes: true }),
  prop('large_iron_gate', 'PROP_GateRear', 1024, { keepNodes: true, decimator: 'blender' }),
  prop('street_lamp_01', 'PROP_StreetLampPost'),
  prop('street_lamp_02', 'PROP_StreetLampWall'),
  prop('wine_barrel_01', 'PROP_Barrel', 512, { decimator: 'blender' }),
  prop('wooden_crate_02', 'PROP_CrateA'),
  prop('wooden_crate_01', 'PROP_CrateB'),
  prop('wooden_table_02', 'PROP_Table'),
  prop('WoodenTable_01', 'PROP_TableLong'),
  prop('painted_wooden_chair_02', 'PROP_Chair'),
  prop('wooden_bookshelf_worn', 'PROP_Shelf'),
  prop('painted_wooden_cabinet', 'PROP_Cabinet'),
  prop('painted_wooden_bench', 'PROP_Pew'),
  prop('wooden_lantern_01', 'PROP_Lantern'),
  prop('standing_picture_frame_01', 'PROP_Frame'),
  prop('wooden_bucket_01', 'PROP_Bucket'),
  { id: 'fern_02', out: 'environment/ENV_Fern.glb', maxTris: 1500, texture: 512, keepNodes: true },
];

/** `tile` is the size in metres that one repeat covers. */
export const TEXTURES = [
  { id: 'cobblestone_floor_04', name: 'Cobble', size: 1024 },
  { id: 'rustic_stone_wall_02', name: 'StoneWall', size: 1024 },
  { id: 'stone_brick_wall_001', name: 'StoneBlock', size: 1024 },
  { id: 'plastered_stone_wall', name: 'Plaster', size: 1024 },
  { id: 'roof_slates_03', name: 'Slate', size: 1024 },
  { id: 'weathered_brown_planks', name: 'Planks', size: 1024 },
  { id: 'brown_mud_leaves_01', name: 'Mud', size: 1024 },
  { id: 'rusty_metal_02', name: 'Rust', size: 512 },
  { id: 'monastery_stone_floor', name: 'Flagstone', size: 1024 },
];

/** Poly Haven map key → our suffix. */
export const MAPS = { Diffuse: 'albedo', nor_gl: 'normal', arm: 'arm' };
