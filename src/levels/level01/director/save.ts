/**
 * What the director keeps in a save: the seed and where it is in its sequence,
 * what has happened, and the changes made to rooms. What it was watching is not
 * kept, and an event that was running when the game was saved counts as done.
 */
import { EVENTS } from './events';
import { EMERGENCY_POSTS } from '../props';
import { newDirector } from './director';
import type { Category, Change, DirectorState, EventId } from './types';

export interface DirectorSave {
  seed: number;
  rng: number;
  tension: number;
  uneasy: number;
  counts: Partial<Record<EventId, number>>;
  last: Partial<Record<EventId, number>>;
  recent: Category[];
  lastEnd: { at: number; intensity: number } | null;
  lampsUsed: number[];
  changes: Change[];
  lastChangeHouse: Change['house'] | null;
}

export function toSave(s: DirectorState): DirectorSave {
  return {
    seed: s.seed,
    rng: s.rng,
    tension: Math.round(s.tension * 10) / 10,
    uneasy: s.uneasy,
    counts: { ...s.counts },
    last: { ...s.last },
    recent: [...s.recent],
    lastEnd: s.lastEnd && { ...s.lastEnd },
    lampsUsed: [...s.lampsUsed],
    changes: s.changes.map((c) => ({ ...c })),
    lastChangeHouse: s.lastChangeHouse,
  };
}

const uint32 = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffffffff;
const count = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
const HOUSES = ['house-a', 'house-b'];
const KINDS = ['chair', 'radio'];

/** Whether a saved director is something the game could really have written. */
export function validDirector(d: unknown): d is DirectorSave {
  if (!d || typeof d !== 'object') return false;
  const v = d as DirectorSave;
  if (!uint32(v.seed) || !uint32(v.rng) || !Number.isFinite(v.tension) || v.tension < 0 || v.tension > 100) return false;
  if (!count(v.uneasy, 1000)) return false;
  for (const [field, max] of [['counts', null], ['last', Infinity]] as const) {
    const table = v[field] as Record<string, unknown> | undefined;
    if (!table || typeof table !== 'object' || Array.isArray(table)) return false;
    for (const [id, n] of Object.entries(table)) {
      const def = EVENTS.find((e) => e.id === id);
      if (!def) return false;
      if (max === null ? !count(n, def.max) : !(typeof n === 'number' && Number.isFinite(n) && n >= 0)) return false;
    }
  }
  if (!Array.isArray(v.recent) || v.recent.length > 3 || !v.recent.every((c) => c === 'A' || c === 'B' || c === 'E')) return false;
  if (v.lastEnd !== null && !(v.lastEnd && Number.isFinite(v.lastEnd.at) && v.lastEnd.at >= 0 && [1, 2, 3, 4].includes(v.lastEnd.intensity))) return false;
  if (!Array.isArray(v.lampsUsed) || new Set(v.lampsUsed).size !== v.lampsUsed.length || !v.lampsUsed.every((i) => EMERGENCY_POSTS.includes(i))) return false;
  if (!Array.isArray(v.changes) || v.changes.length > 2) return false;
  if (!v.changes.every((c) => c && HOUSES.includes(c.house) && KINDS.includes(c.kind))) return false;
  if (new Set(v.changes.map((c) => `${c.house}.${c.kind}`)).size !== v.changes.length) return false;
  if (v.lastChangeHouse !== null && !HOUSES.includes(v.lastChangeHouse)) return false;
  // What was done and what was recorded agree.
  return v.lampsUsed.length === (v.counts['lamp-stutter'] ?? 0) && v.changes.length === (v.counts['room-remembers'] ?? 0);
}

/** A director carrying on from a save. */
export function fromSave(d: DirectorSave): DirectorState {
  const s = newDirector(d.seed);
  s.rng = d.rng;
  s.tension = d.tension;
  s.uneasy = d.uneasy;
  s.counts = { ...d.counts };
  s.last = { ...d.last };
  s.recent = [...d.recent];
  s.lastEnd = d.lastEnd && { ...d.lastEnd };
  s.lampsUsed = [...d.lampsUsed];
  s.changes = d.changes.map((c) => ({ ...c }));
  s.lastChangeHouse = d.lastChangeHouse;
  return s;
}
