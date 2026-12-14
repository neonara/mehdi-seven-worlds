/** Where the player is, in the terms the director thinks in. Pure: positions in, a name out. */
import { inBox } from '../../../core/collision';
import { BUILDINGS, CAR, FOUNTAIN } from '../level01.config';

export type Zone =
  | 'house-a'
  | 'house-b'
  | 'garage'
  | 'church'
  | 'gate'
  | 'car'
  | 'west-street'
  | 'fountain'
  | 'main-street'
  | 'dark-lane'
  | 'church-front'
  | 'house-c-front'
  | 'east-street'
  | 'north'
  | 'south';

/** The church door's own position, as the story has it (on the wall line). */
const DOOR = { x: 10.3, z: -8.7 };
/** A step and a half outside the church door, where the locked door can be seen close to. */
export const CHURCH_DOOR_OUTSIDE = (() => {
  const church = BUILDINGS.find((b) => b.id === 'church')!;
  // The front of a building faces local +z.
  return { x: DOOR.x + Math.sin(church.rotation) * 1.5, z: DOOR.z + Math.cos(church.rotation) * 1.5 };
})();

const INTERIORS = BUILDINGS.filter((b) => b.enterable);

/** The enterable building the point is inside, if any. */
export function interiorAt(x: number, z: number): 'house-a' | 'house-b' | 'garage' | 'church' | null {
  for (const b of INTERIORS) {
    if (inBox({ x, z }, { kind: 'box', x: b.x, z: b.z, width: b.width, depth: b.depth, rotation: b.rotation })) {
      return b.id as 'house-a' | 'house-b' | 'garage' | 'church';
    }
  }
  return null;
}

export const isIndoors = (zone: Zone) => zone === 'house-a' || zone === 'house-b' || zone === 'garage' || zone === 'church';

const near = (x: number, z: number, at: { x: number; z: number }, r: number) => Math.hypot(x - at.x, z - at.z) < r;

/**
 * The straight way from House A's door to the church door runs along z about -9.
 * Its lamps stay dark until the generator runs, which makes it the darkest street.
 */
export function inDarkLane(x: number, z: number) {
  return x > -9 && x < 10 && Math.abs(z + 9) < 3.5;
}

export function zoneOf(x: number, z: number): Zone {
  const inside = interiorAt(x, z);
  if (inside) return inside;
  if (near(x, z, CHURCH_DOOR_OUTSIDE, 6)) return 'church-front';
  if (inDarkLane(x, z)) return 'dark-lane';
  if (near(x, z, FOUNTAIN, 8)) return 'fountain';
  const c = BUILDINGS.find((b) => b.id === 'house-c')!;
  if (near(x, z, { x: c.x, z: c.z - 6 }, 7)) return 'house-c-front';
  if (near(x, z, CAR, 6)) return 'car';
  if (x < -24) return 'gate';
  if (x < -8) return 'west-street';
  if (z < -17) return 'north';
  if (z > 14) return 'south';
  if (x > 14) return 'east-street';
  return 'main-street';
}
