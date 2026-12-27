/**
 * World 2's own save (Step A): the last checkpoint reached, in `localStorage` under its own key. World 1's save, clock and
 * score are never read or written here, and nothing here records a finished world or a key fragment.
 */
import type { Pool } from '../pool';
import type { CheckpointId, Quest } from './quest';

export const SAVE_KEY = 'mehdi.level02';

export interface Checkpoint {
  id: CheckpointId;
  /** Seconds played of the tide: always the start of a low tide, so a retry never begins mid-flood. */
  played: number;
  health: number;
  q: Quest;
  pool: Pool;
}

export interface Save {
  version: 1;
  checkpoint: Checkpoint;
  deaths: number;
}

const IDS: readonly string[] = ['C1', 'C2', 'C3', 'C4'];
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Whether `value` is a save this build wrote: a damaged or foreign one is ignored, never half-used. */
export function isSave(value: unknown): value is Save {
  const s = value as Save | null;
  if (!s || s.version !== 1 || !isNum(s.deaths)) return false;
  const c = s.checkpoint;
  if (!c || !IDS.includes(c.id) || !isNum(c.played) || !isNum(c.health)) return false;
  const q = c.q as Partial<Quest> | undefined;
  if (!q || !Array.isArray(q.bottles) || !Array.isArray(q.valves)) return false;
  for (const k of ['lantern', 'office', 'beacon', 'paraffin', 'cottage', 'lamp', 'fragment', 'ended'] as const) if (typeof q[k] !== 'boolean') return false;
  const p = c.pool as Partial<Pool> | undefined;
  return !!p && typeof p.shut === 'boolean' && isNum(p.level) && isNum(p.drain);
}

export function readSave(): Save | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return isSave(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeSave(save: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Without storage the run simply is not remembered.
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear.
  }
}
