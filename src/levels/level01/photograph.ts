/**
 * Nour's photograph at the village entrance: a framed print standing on the crate
 * beside the first street lamp, turned towards the gate. Pure data, so the position
 * is tested; NourPhotograph.tsx draws it.
 */
import { SPAWN } from './level01.config';
import { modelBounds, PROPS } from './props';

/** The picture supplied by the project owner, unchanged. Its size is what the mat is cut for. */
export const PHOTOGRAPH = {
  url: 'assets/props/nour-photograph.webp',
  width: 505,
  height: 550,
  /** The frame model is 0.25 m tall; this makes it a framed print on a shelf. */
  scale: 1.6,
  /** Which crate it stands on. */
  crate: { x: -26.8, z: -1.9 },
  /** Cream card around the picture, as a fraction of the opening. */
  mat: 0.07,
} as const;

/** Where the frame stands and which way it faces, in world coordinates. */
export function photographSpot() {
  const crate = PROPS.find((p) => p.model === 'PROP_CrateB' && p.x === PHOTOGRAPH.crate.x && p.z === PHOTOGRAPH.crate.z);
  if (!crate) throw new Error('The crate that holds the photograph is not in the props');
  const top = crate.y + modelBounds('PROP_CrateB').max[1] * crate.scale;
  // Turned towards the gate, where the player arrives. The frame's face is its local +X.
  const dx = SPAWN.x - crate.x;
  const dz = SPAWN.z - crate.z;
  return { x: crate.x, y: top, z: crate.z, yaw: Math.atan2(-dz, dx), scale: PHOTOGRAPH.scale };
}
