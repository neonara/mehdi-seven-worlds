/**
 * What Mehdi's feet sound like in the harbour. Pure rules, no Web Audio or React, so they are tested in Node.
 * Only the four approved footstep recordings are used; nothing else in World 2 is voiced yet.
 */
import { createGait } from '../../../player/gait';
import { LEVEL, POOL, WOOD_FLOORS } from '../harbour.config';
import type { Wet } from '../water';

export type Floor = 'cobble' | 'stone' | 'wood' | 'mud';

const within = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** The floor under (x, z), where the ground is `ground` metres high. */
export function floorAt(x: number, z: number, ground: number): Floor {
  if (WOOD_FLOORS.some((r) => within(r, x, z))) return 'wood';
  // The cliff road (and the gate at its top).
  if (z > 24) return 'cobble';
  // The cannery's flooded floor is concrete: stone, not mud, although it is low.
  if (within({ x0: POOL.x0, x1: POOL.x1, z0: POOL.z0, z1: 0 }, x, z)) return 'stone';
  // The flats: below the causeway (-0.1), so mud and sand, never the causeway or the quay.
  if (ground < LEVEL.causeway - 0.1) return 'mud';
  // The harbour street along the front of the buildings.
  if (ground < LEVEL.harbour + 0.5 && z >= 0) return 'cobble';
  return 'stone';
}

export interface Footstep {
  floor: Floor;
  running: boolean;
}

/**
 * Steps come from distance actually covered. In water there is no step to play yet (no wading recording is approved), so
 * the stride is still counted but nothing sounds.
 */
export function createHarbourSteps() {
  const gait = createGait();
  return {
    reset: () => gait.reset(),
    update(x: number, z: number, ground: number, dt: number, wet: Wet, grounded = true): Footstep | null {
      const { footfall, running } = gait.update(x, z, dt, grounded);
      return footfall && wet === 'dry' ? { floor: floorAt(x, z, ground), running } : null;
    },
  };
}
