/**
 * The way out of the cannery. Taking the paraffin breaks the sluice: the sea comes back in, and three of the Choir come up out
 * of it while the player makes for the door. Pure, but for the one live count. Numbers are in choir.config.ts.
 */
import { inPool } from '../pool';
import { ESCAPE } from './choir.config';

/** Seconds since the sluice gave way, or null when there is nothing to escape from. */
export const liveEscape: { since: number | null } = { since: null };

/** It is over once the player is up in the yard, or out of the pool any other way. */
export const stepEscape = (since: number | null, at: { x: number; z: number }, dt: number): number | null =>
  since === null || !inPool(at.x, at.z) || at.z > ESCAPE.out ? null : since + dt;
