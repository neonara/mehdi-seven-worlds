/**
 * World 2's own save (Step A): the last checkpoint reached, in `localStorage` under its own key. World 1's save, clock and
 * score are never read or written here. Finishing the world is recorded by the store (completeWorld), not in this save.
 */
import type { Pool } from '../pool';
import { SHELVES } from '../harbour.config';
import { PEOPLE } from '../choir/street.config';
import { UNDERTOW } from '../undertow/undertow.config';
import { newQuest, pointsOf, type CheckpointId, type Quest } from './quest';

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

const IDS: readonly string[] = ['C1', 'C2', 'C3', 'C4', 'C5'];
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
  // Bandages came after the first saves: a save without them is a good one, a save with wrong ones is not.
  const shelves: unknown = q.shelves ?? [];
  const used: unknown = q.healsUsed ?? 0;
  if (!Array.isArray(shelves) || new Set(shelves).size !== shelves.length || !shelves.every((id) => SHELVES.some((k) => k.id === id))) return false;
  if (!Number.isInteger(used) || (used as number) < 0 || (used as number) > shelves.length) return false;
  const taken: unknown = q.taken ?? 0;
  if (!Number.isInteger(taken) || (taken as number) < 0 || (taken as number) > UNDERTOW.lamps) return false;
  const freed: unknown = q.freed ?? [];
  if (!Array.isArray(freed) || new Set(freed).size !== freed.length || !freed.every((id) => PEOPLE.some((k) => k.id === id))) return false;
  // So did the boat. One that was never paid for is not a good save.
  for (const k of ['boat', 'sailed'] as const) if (typeof (q[k] ?? false) !== 'boolean') return false;
  if ((q.sailed && !q.boat) || (q.boat && pointsOf({ ...newQuest(), freed: freed as string[], boat: true }) < 0)) return false;
  const p = c.pool as Partial<Pool> | undefined;
  return !!p && typeof p.shut === 'boolean' && isNum(p.level) && isNum(p.drain);
}

export function readSave(): Save | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!isSave(value)) return null;
    const c = value.checkpoint;
    return { ...value, checkpoint: { ...c, q: { ...newQuest(), ...c.q } } };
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
