import type { Collider } from '../../core/collision';
import { GENERATOR_COLLIDER } from './interactables';
import { CAR, FOUNTAIN, LAMPS } from './level01.config';
import { DOOR_CLOSED_COLLIDER, DOOR_OPEN_COLLIDERS, GATE_COLLIDER, PROP_COLLIDERS } from './props';
import { STRUCTURES, toWorld } from './structures';

const BUILDING_BOXES = STRUCTURES.flatMap((s) =>
  s.boxes
    .filter((b) => b.solid)
    .map((b) => ({
      kind: 'box' as const,
      ...toWorld(s, b.x, b.z),
      width: b.w,
      depth: b.d,
      rotation: s.rotation,
    })),
);

const FIXED: Collider[] = [
  ...BUILDING_BOXES,
  GENERATOR_COLLIDER,
  { kind: 'box', ...CAR },
  { kind: 'circle', ...FOUNTAIN },
  ...LAMPS.map(([x, z]) => ({ kind: 'circle' as const, x, z, radius: 0.2 })),
  ...PROP_COLLIDERS,
];

interface Doors {
  churchOpen: boolean;
  escaped: boolean;
}

/** What blocks movement, given which of the two doors are open. */
export const collidersFor = ({ churchOpen, escaped }: Doors): Collider[] => [
  ...FIXED,
  ...(churchOpen ? DOOR_OPEN_COLLIDERS : [DOOR_CLOSED_COLLIDER]),
  ...(escaped ? [] : [GATE_COLLIDER]),
];

/** What blocks reaching and seeing. */
export const wallsFor = ({ churchOpen }: Doors) =>
  churchOpen ? BUILDING_BOXES : [...BUILDING_BOXES, DOOR_CLOSED_COLLIDER];

/** The village with the church open and the way out still shut. */
export const COLLIDERS: Collider[] = collidersFor({ churchOpen: true, escaped: false });
