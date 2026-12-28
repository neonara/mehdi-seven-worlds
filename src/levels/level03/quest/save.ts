/** World 3's own save, under its own key. A damaged or foreign one is ignored whole, never half-used. */
import { validArsenal, type Arsenal } from '../../../core/combat/arsenal';
import type { Score } from '../../../core/combat/score';
import { CHECKPOINTS, SPOTS, type CheckpointId, type Quest } from './quest';

export const SAVE_KEY = 'mehdi.level03';
export interface Checkpoint { id: CheckpointId; health: number; q: Quest; arsenal: Arsenal; score: Score; dead: string[] }
export interface Save { version: 1; checkpoint: Checkpoint; deaths: number }

const FLAGS = ['entered', 'register', 'keys', 'fuse', 'power', 'room7', 'scrub', 'boss', 'fragment', 'ended', 'linen', 'pipe'] as const;
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string') && new Set(v).size === v.length;
const spots = (v: unknown) => strings(v) && v.every((id) => SPOTS.some((s) => s.id === id));
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function isSave(value: unknown): value is Save {
  const s = value as Save | null;
  const c = s?.checkpoint;
  if (!s || s.version !== 1 || !num(s.deaths) || !c || typeof c.id !== 'string' || !Object.hasOwn(CHECKPOINTS, c.id) || !num(c.health) || c.health <= 0) return false;
  const q = c.q;
  if (!q || FLAGS.some((k) => typeof q[k] !== 'boolean') || ![q.charts, q.bands, q.supplies, q.notes].every(spots)) return false;
  if (!Number.isInteger(q.healsUsed) || q.healsUsed < 0 || q.healsUsed > q.supplies.length) return false;
  // Facts that cannot be true without the ones before them.
  if ((q.fuse && q.charts.length < 3) || (q.power && !q.fuse) || (q.room7 && !q.power) || (q.boss && !q.room7) || (q.fragment && !q.boss)) return false;
  return validArsenal(c.arsenal) && strings(c.dead) && !!c.score && num(c.score.total) && strings(c.score.given);
}
export function readSave(): Save | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    return isSave(value) ? value : null;
  } catch {
    return null;
  }
}
export function writeSave(save: Save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* Without storage the run is not remembered. */ }
}
export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* Nothing to clear. */ }
}
