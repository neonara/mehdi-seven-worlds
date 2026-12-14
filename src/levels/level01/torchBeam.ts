/**
 * Where the flashlight's beam starts when the torch is in Mehdi's hand. The arms
 * write it each frame and the light reads it; without the arms it stays off and
 * the light keeps its own place below the eye.
 */
import { Vector3 } from 'three';
import { segmentHitsBox, type Collider, type Vec2 } from '../../core/collision';

export const torchBeam = { held: false, origin: new Vector3(), target: new Vector3() };

type Box = Extract<Collider, { kind: 'box' }>;

/**
 * The same drawing back for something alive standing right in front of you.
 */
export function closeReach(eye: Vec2, thing: Vec2) {
  // Full reach from 3.5 m out; from the eye at 1.2 m, or the cone would be a spot on its chest.
  return Math.max(0, Math.min(1, (Math.hypot(thing.x - eye.x, thing.z - eye.z) - 1.2) / 2.3));
}

/**
 * How far along the way from the eye to the lens the light may start, 0 to 1. The
 * torch reaches further than the body, so against a wall its lens would be on the
 * far side, lighting the outside of the room instead. The margin also keeps the
 * light clear of the wall: started right against it, it shrinks to a white dot.
 */
export function reachOf(eye: Vec2, lens: Vec2, walls: readonly Box[], margin = 0.35): number {
  const length = Math.hypot(lens.x - eye.x, lens.z - eye.z);
  if (length === 0) return 1;
  const clear = (f: number) => {
    const end = { x: eye.x + (lens.x - eye.x) * f, z: eye.z + (lens.z - eye.z) * f };
    return !walls.some((wall) => segmentHitsBox(eye, end, wall));
  };
  const stretched = 1 + margin / length;
  if (clear(stretched)) return 1;
  let low = 0;
  let high = stretched;
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2;
    if (clear(middle)) low = middle;
    else high = middle;
  }
  return Math.max(0, low - margin / length);
}
