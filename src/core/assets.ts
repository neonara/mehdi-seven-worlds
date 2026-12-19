/** Asset registry. Runtime files live under public/assets and are addressed by ID. */
export const ASSETS = {
  UI_BACKDROP: 'assets/ui/village-gate.webp',
} as const;

export type AssetId = keyof typeof ASSETS;

export const assetUrl = (id: AssetId) => import.meta.env.BASE_URL + ASSETS[id];

/** PBR texture sets, each stored as T_<name>_{albedo,normal,arm}.webp. */
export const TEXTURE_SETS = [
  'Cobble',
  'StoneWall',
  'StoneBlock',
  'Plaster',
  'Slate',
  'Planks',
  'Mud',
  'Flagstone',
] as const;

export type TextureSet = (typeof TEXTURE_SETS)[number];

export const TEXTURE_MAPS = ['albedo', 'normal', 'arm'] as const;

export const texturePath = (set: TextureSet, map: (typeof TEXTURE_MAPS)[number]) =>
  `assets/textures/T_${set}_${map}.webp`;

/** Optimised models, written by scripts/assets/optimise.mjs. */
export const MODEL_IDS = [
  'PROP_DoorChurch',
  'PROP_GateRear',
  'PROP_StreetLampPost',
  'PROP_StreetLampWall',
  'PROP_Barrel',
  'PROP_CrateA',
  'PROP_CrateB',
  'PROP_Table',
  'PROP_TableLong',
  'PROP_Chair',
  'PROP_Shelf',
  'PROP_Cabinet',
  'PROP_Pew',
  'PROP_Lantern',
  'PROP_Frame',
  'PROP_Bucket',
  'PROP_Barricade',
  'PROP_Bottle',
  'PROP_Jar',
  'ENV_Fern',
] as const;

export type ModelId = (typeof MODEL_IDS)[number];

export const modelPath = (id: ModelId) =>
  `assets/${id.startsWith('ENV_') ? 'environment' : 'props'}/${id}.glb`;

export function loadImage(id: AssetId): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Missing asset ${id}: ${ASSETS[id]}`));
    image.src = assetUrl(id);
  });
}
