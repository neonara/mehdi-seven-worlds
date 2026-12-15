/**
 * Nour's photograph at the village entrance: a framed print standing on the crate
 * beside the first street lamp, turned between the gate and the lamp, so that whoever
 * arrives sees its face and the lamp lights it. Pure data, so the position
 * is tested; NourPhotograph.tsx draws it.
 */
import { modelBounds, PROPS } from './props';

/** The picture supplied by the project owner, unchanged. Its size is what the mat is cut for. */
export const PHOTOGRAPH = {
  url: 'assets/props/nour-photograph.webp',
  width: 505,
  height: 550,
  /** The frame model is 0.25 m tall; this makes it a framed print on a shelf. */
  scale: 2,
  /** Which crate it stands on. */
  crate: { x: -26.8, z: -1.9 },
  /** What it faces: the way in from the gate, and a little towards the lamp that lights it. */
  facing: { x: -25.5, z: 3 },
  /** Cream card around the picture, as a fraction of the opening. */
  mat: 0.07,
} as const;

/** Where the frame stands and which way it faces, in world coordinates. */
export function photographSpot() {
  const crate = PROPS.find((p) => p.model === 'PROP_CrateB' && p.x === PHOTOGRAPH.crate.x && p.z === PHOTOGRAPH.crate.z);
  if (!crate) throw new Error('The crate that holds the photograph is not in the props');
  const top = crate.y + modelBounds('PROP_CrateB').max[1] * crate.scale;
  // The frame's face is its local +X.
  const dx = PHOTOGRAPH.facing.x - crate.x;
  const dz = PHOTOGRAPH.facing.z - crate.z;
  return { x: crate.x, y: top, z: crate.z, yaw: Math.atan2(-dz, dx), scale: PHOTOGRAPH.scale };
}
