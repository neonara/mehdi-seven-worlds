/**
 * What Mehdi's feet sound like in the harbour. Pure rules, no Web Audio or React, so they are tested in Node.
 * Only the approved movement recordings are used (approved.ts).
 */
import { createGait } from '../../../player/gait';
import type { Move } from '../../level01/audio/scene';
import { LEVEL, POOL, TIDE, WOOD_FLOORS } from '../harbour.config';
import type { Wet } from '../water';

/** `wet` is stone the tide has been over, and `wade` is not a floor but shallow water over any. */
export type Floor = 'cobble' | 'stone' | 'wood' | 'mud' | 'wet' | 'wade';

const within = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** The floor under (x, z), where the ground is `ground` metres high. */
export function floorAt(x: number, z: number, ground: number): Floor {
  if (WOOD_FLOORS.some((r) => within(r, x, z))) return 'wood';
  // The cliff road (and the gate at its top).
  if (z > 24) return 'cobble';
  // The cannery's flooded floor is concrete: stone, not mud, although it is low.
  if (within({ x0: POOL.x0, x1: POOL.x1, z0: POOL.z0, z1: 0 }, x, z)) return ground < TIDE.highLevel ? 'wet' : 'stone';
  // The flats: below the causeway (-0.1), so mud and sand, never the causeway or the quay.
  if (ground < LEVEL.causeway - 0.1) return 'mud';
  // The harbour street along the front of the buildings.
  if (ground < LEVEL.harbour + 0.5 && z >= 0) return 'cobble';
  // The causeway and the slipways, as high as the tide comes.
  return ground < TIDE.highLevel ? 'wet' : 'stone';
}

/** Its sound: a World 1 recording, or one of the harbour's own. */
export const stepSound = (floor: Floor) => (floor === 'wet' || floor === 'wade' ? (`harbour.${floor}` as const) : (`step.${floor}` as const));

export interface Footstep {
  floor: Floor;
  running: boolean;
}

/**
 * Steps come from distance actually covered. In shallow water they are wading; out of
 * his depth the stride is still counted but nothing sounds.
 */
export function createHarbourSteps() {
  const gait = createGait();
  return {
    reset: () => gait.reset(),
    update(x: number, z: number, ground: number, dt: number, wet: Wet, grounded = true): Footstep | null {
      const { footfall, running } = gait.update(x, z, dt, grounded);
      return footfall && wet !== 'deep' ? { floor: wet === 'wading' ? 'wade' : floorAt(x, z, ground), running } : null;
    },
  };
}

/** The landing thud is of feet on ground: coming down in water has no approved sound, so it is silent. */
export const heardMoves = (moves: readonly Move[], wet: Wet): Move[] => moves.filter((m) => m !== 'land' || wet === 'dry');
