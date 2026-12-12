import type { Bounds, Collider } from '../../core/collision';

/** Single source for the village layout: rendering and collision are both derived from it. */

export interface Building {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  /** Radians, three.js rotation.y. The front (door) faces local +Z. */
  rotation: number;
}

export const SPAWN = { x: -29.5, z: 4, yaw: -Math.PI / 2 };

export const BOUNDS: Bounds = { minX: -33, maxX: 36, minZ: -38, maxZ: 31 };

export const BUILDINGS: Building[] = [
  { id: 'house-a', x: -10, z: -14, width: 9, depth: 8, height: 6, rotation: 0.62 },
  { id: 'house-b', x: -4, z: -28, width: 8, depth: 7, height: 5, rotation: 0.1 },
  { id: 'house-c', x: -15, z: 11, width: 7, depth: 7, height: 5, rotation: Math.PI },
  { id: 'house-south', x: 1, z: 22, width: 11, depth: 8, height: 6, rotation: Math.PI },
  { id: 'garage', x: 27, z: 6, width: 11, depth: 9, height: 4, rotation: -Math.PI / 2 },
  { id: 'church', x: 14, z: -16, width: 10, depth: 16, height: 8, rotation: -0.72 },
];

export const CHURCH_TOWER = { offsetX: -3, offsetZ: 6, size: 4, height: 17 };

export const FOUNTAIN = { x: 0, z: 0, radius: 2.6 };

export const CAR = { x: -24, z: 11, width: 1.9, depth: 4.4, rotation: 0.9 };

/** West gate: two pillars and the wall running off each side. */
export const GATE = {
  x: -31,
  pillars: [
    { z: 0.8, depth: 2 },
    { z: 7.2, depth: 2 },
  ],
  walls: [
    { z: -5.2, depth: 10 },
    { z: 13.2, depth: 10 },
  ],
  thickness: 1.6,
  height: 5,
};

export const LAMPS: ReadonlyArray<readonly [number, number]> = [
  // The first entries get real lights on low quality, so keep the important ones first.
  [-25, -1.5],
  [-5, 4],
  [7, -7],
  [21, 8],
  [-8, -7],
  [4, 15],
];

export const COLLIDERS: Collider[] = [
  ...BUILDINGS.map((b) => ({ kind: 'box' as const, ...b })),
  { kind: 'box', ...CAR },
  { kind: 'circle', ...FOUNTAIN },
  ...[...GATE.pillars, ...GATE.walls].map((s) => ({
    kind: 'box' as const,
    x: GATE.x,
    z: s.z,
    width: GATE.thickness,
    depth: s.depth,
    rotation: 0,
  })),
  ...LAMPS.map(([x, z]) => ({ kind: 'circle' as const, x, z, radius: 0.15 })),
];
