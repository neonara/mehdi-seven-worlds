/**
 * Where the bugs wait. Configured points only: nothing is spawned anywhere else, nothing respawns, and each point
 * holds one bug. They wake only once the player has the pipe, and each is worth its points once.
 */
import type { BugKind } from '../../core/combat/bug';

export interface BugSpawn {
  id: string;
  kind: BugKind;
  x: number;
  z: number;
  /** Radians: three.js yaw, 0 faces -Z. */
  yaw: number;
}

export const BUG_SPAWNS: readonly BugSpawn[] = [
  { id: 'crawler-1', kind: 'crawler', x: 16, z: 15, yaw: 2.4 },
  { id: 'crawler-2', kind: 'crawler', x: 19.5, z: 17.5, yaw: 3.2 },
  { id: 'crawler-3', kind: 'crawler', x: -25, z: -22, yaw: 0.4 },
  { id: 'crawler-4', kind: 'crawler', x: -27.5, z: -28, yaw: 1.1 },
  { id: 'crawler-5', kind: 'crawler', x: 29, z: 24, yaw: 0.8 },
  { id: 'crawler-6', kind: 'crawler', x: -21, z: 23, yaw: 5.6 },
  { id: 'crawler-7', kind: 'crawler', x: -10, z: 19, yaw: 0.2 },
  { id: 'crawler-8', kind: 'crawler', x: 33, z: -6, yaw: 1.4 },
  { id: 'shellback-1', kind: 'shellback', x: 8, z: 22, yaw: 0.3 },
  { id: 'shellback-2', kind: 'shellback', x: 32, z: -18, yaw: 1.2 },
];
