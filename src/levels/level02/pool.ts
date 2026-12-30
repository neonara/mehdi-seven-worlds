/**
 * The cannery's flooded floor and its sluice (blueprint P1). Pure rules plus one live instance for the game to read.
 *
 * The room is sealed from the sea, so its water is its own. With the sluice open it stands at the sea's level. Shut it at
 * low tide and the drains empty it over `POOL.drainSeconds`; shut it at any other time and the sea is shut in with you: the
 * water stays where it was until the sluice is opened and shut again at the right moment. It never costs more than time.
 */
import type { TidePhase } from '../../core/tide';
import { LEVEL, POOL, RUSH } from './harbour.config';

export interface Pool {
  shut: boolean;
  /** Water height, metres. */
  level: number;
  /** Metres a second the level falls while the sluice is shut and draining; 0 when it is not. */
  drain: number;
  /** The sluice has given way: the sea is coming back in. */
  rush?: true;
}

export const newPool = (sea: number): Pool => ({ shut: false, level: sea, drain: 0 });

/** The sluice turned: shut or opened, at this tide phase and sea level. */
export function turnSluice(p: Pool, shut: boolean, phase: TidePhase, sea: number): Pool {
  if (shut === p.shut) return p;
  if (!shut) return { shut: false, level: sea, drain: 0 };
  const drains = phase === 'low';
  return { shut: true, level: p.level, drain: drains ? Math.max(0, p.level - LEVEL.pool) / POOL.drainSeconds : 0 };
}

/** The sluice gives way: the sea comes back in, by itself, from wherever the water stands. */
export const breach = (p: Pool): Pool => ({ shut: false, level: p.level, drain: 0, rush: true });

export function stepPool(p: Pool, sea: number, dt: number): Pool {
  if (p.rush) {
    const { rate } = RUSH.find((r) => poolDepth(p) < r.depth)!;
    const level = p.level + rate * dt;
    return level >= sea ? { shut: false, level: sea, drain: 0 } : { ...p, level };
  }
  if (!p.shut) return p.level === sea ? p : { ...p, level: sea };
  if (p.drain <= 0 || p.level <= LEVEL.pool) return p;
  return { ...p, level: Math.max(LEVEL.pool, p.level - p.drain * dt) };
}

/** Whether the shut sluice has trapped the sea in: shut, but not draining, and still wet. */
export const trapped = (p: Pool) => p.shut && p.drain <= 0 && p.level > LEVEL.pool + 0.05;

export type WheelHint = 'wait' | 'now' | 'trapped' | 'draining' | 'dry';

/** What someone at the wheel needs to be told, while there is still something to fetch from the cannery's floor. */
export function wheelHint(p: Pool, phase: TidePhase): WheelHint {
  if (!p.shut) return phase === 'low' ? 'now' : 'wait';
  if (trapped(p)) return 'trapped';
  return poolDepth(p) > 0.05 ? 'draining' : 'dry';
}

/** How deep the water stands over the floor. */
export const poolDepth = (p: Pool) => Math.max(0, p.level - LEVEL.pool);

export const inPool = (x: number, z: number) => x >= POOL.x0 && x <= POOL.x1 && z >= POOL.z0 && z <= POOL.z1;

/** The one live pool: stepped by the game each frame, read by the water rules. */
export const livePool: { p: Pool } = { p: newPool(-0.4) };

export const resetPool = (sea: number) => {
  livePool.p = newPool(sea);
};
