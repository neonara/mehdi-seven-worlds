/**
 * Those who have been freed, waiting by the boat. They do nothing: no hum, no water running from them, and nobody is in their way.
 * Pure: the drawing is WaitingChoir.tsx.
 */
import type { Banded } from '../../../core/terrain';
import { LEVEL } from '../harbour.config';
import type { Quest } from '../quest/quest';
import type { At } from './brain';
import { PEOPLE, STREET } from './street.config';

export const WAITING = {
  /** Seconds after one is freed before it is to be seen here, and seconds it takes to come into sight. */
  after: 3,
  appears: 2.5,
  /** How fast they turn after the boat: the share of the way in a second. */
  turns: 0.5,
  /** The lantern's warmth on them, beside what its light gives. */
  warmth: 0.75,
} as const;

/**
 * Each one's own place: along the quay's edge either side of the boat, or against the chapel's wall, out of the way of whoever
 * is still fighting between. `aside`: radians it stands turned from the boat, so that they are not a row of soldiers.
 */
export const PLACES: Readonly<Record<string, At & { aside: number }>> = {
  'street-coat': { x: -49.3, z: -13.5, aside: 0.2 },
  'street-cap': { x: -55.2, z: -13.5, aside: -0.15 },
  'street-dress': { x: -48.2, z: -13.5, aside: -0.1 },
  'chapel-dress': { x: -54.6, z: -6.5, aside: 0.15 },
  'chapel-coat': { x: -53.5, z: -6.52, aside: -0.2 },
  'quay-cap': { x: -49.8, z: -6.5, aside: 0.1 },
  'quay-dress': { x: -56.5, z: -13.5, aside: 0.25 },
  'lifeboat-cap': { x: -46.9, z: -13.5, aside: 0.1 },
  'lifeboat-coat': { x: -47.1, z: -6.5, aside: -0.1 },
  'lifeboat-dress': { x: -48.6, z: -6.52, aside: 0.25 },
};

/** They wait until the lighthouse burns again. */
export const waits = (q: Pick<Quest, 'freed' | 'lamp'>, id: string) => !q.lamp && q.freed.includes(id);

/** Solid, each in its place. Moved, never replaced. */
export const WAITING_COLLIDERS = PEOPLE.map((): Banded & { kind: 'circle' } => ({ kind: 'circle', x: 1e4, z: 1e4, radius: STREET.radius, band: { min: LEVEL.harbour - 1.7, max: LEVEL.harbour + 1.7 } }));
export const settleWaiting = (q: Pick<Quest, 'freed' | 'lamp'>) =>
  PEOPLE.forEach(({ id }, i) => Object.assign(WAITING_COLLIDERS[i], waits(q, id) ? { x: PLACES[id].x, z: PLACES[id].z } : { x: 1e4, z: 1e4 }));
