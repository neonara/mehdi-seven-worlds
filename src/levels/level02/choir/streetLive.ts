/** The fight on the street as it is now: run by the player's frame, read by the drawing, the arms, the sound and the HUD. */
import { create } from 'zustand';
import { moveWithCollision, type Collider } from '../../../core/collision';
import { MELEE } from '../../../core/combat/config';
import { inSwing, landBlow, newMelee, stepMelee } from '../../../core/combat/melee';
import { input } from '../../../core/input';
import { blocksAt, type Banded } from '../../../core/terrain';
import { body } from '../../../player/body';
import { kick } from '../../../player/kick';
import { PLAYER } from '../../../player/player.config';
import { useVitals } from '../../../player/vitals';
import { combatEvents } from '../../level01/combatEvents';
import { pipe, resetPipe, useSwing } from '../../level01/melee';
import { BOUNDS, underRoof } from '../harbour.config';
import type { Quest } from '../quest/quest';
import { useQuest } from '../quest/store';
import { snuffed } from './flame';
import { harbourWalls, liveChoir, senseNow } from './live';
import { PEOPLE, SLOTS, STREET } from './street.config';
import { groupAt, held, newStreet, open, quiet, slipped, stands, stepStreet, streetMarks, struck, type StreetEvent, type StreetSense } from './street';

export const liveStreet = { st: newStreet(), listeners: new Set<(e: StreetEvent | { kind: 'blow'; heavy: boolean; id: string }) => void>() };
const tell = (e: Parameters<Parameters<typeof liveStreet.listeners.add>[0]>[0]) => liveStreet.listeners.forEach((l) => l(e));

/** What the help line says. */
export type FightHint = 'pipe' | 'kneels' | 'freed' | 'more' | 'ten';
interface StreetView {
  hint: FightHint | null;
  /** 0 to 1 while the lantern is setting one free. */
  light: number;
  left: boolean;
  right: boolean;
  behind: boolean;
}
const NOTHING: StreetView = { hint: null, light: 0, left: false, right: false, behind: false };
export const useStreet = create<StreetView>(() => NOTHING);
/** Blows landed and people freed, for the help lines; seconds the last freeing is still told. */
const told = { blows: 0, freed: 0, showing: 0 };

export const STREET_COLLIDERS = SLOTS.map((): Banded & { kind: 'circle' } => ({ kind: 'circle', x: 1e4, z: 1e4, radius: STREET.radius, band: { min: 0, max: 0 } }));
const settle = () =>
  SLOTS.forEach((outfit, i) => {
    const f = liveStreet.st.people.find((p) => p.outfit === outfit);
    Object.assign(STREET_COLLIDERS[i], f && stands(f) && f.doing !== 'rising' ? { x: f.x, z: f.z, band: { min: f.y - 1.7, max: f.y + 1.7 } } : { x: 1e4, z: 1e4 });
  });

/** Their part of the story: from the beacon's lighting until the paraffin is in hand. The pipe is in the left hand for as long. */
export const pipeHeld = (q: Quest) => q.lantern && q.beacon && !q.paraffin && !q.lamp;

export function resetStreet() {
  liveStreet.st = newStreet(useQuest.getState().q.freed);
  resetPipe();
  Object.assign(told, { blows: 0, freed: useQuest.getState().q.freed.length, showing: 0 });
  useStreet.setState(NOTHING);
  settle();
}

const sense = (q: Quest): StreetSense => {
  const s = senseNow();
  return { x: s.x, z: s.z, yaw: s.yaw, y: s.y, lantern: s.lantern, active: pipeHeld(q) && Math.abs(body.ground - 1.2) < 1.5, busy: s.busy || underRoof(s.x, s.z) };
};

/** One frame of the fight. */
export function tickStreet(dt: number, q: Quest, solid: readonly Collider[]) {
  const asked = input.attack;
  input.attack = null;
  const s = sense(q);
  // Another place wakes once nobody of the last one is to be seen.
  const here = groupAt(s);
  if (here !== null && here !== liveStreet.st.group && quiet(liveStreet.st)) liveStreet.st = newStreet(q.freed, here);
  const out = stepStreet(liveStreet.st, s, dt, harbourWalls);
  liveStreet.st = out.street;
  for (const e of out.events) {
    tell(e);
    if (e.kind !== 'freed') continue;
    told.freed++;
    told.showing = 3;
    useQuest.getState().free(e.id);
  }
  if (out.reached) hold(out.reached, solid);
  swing(dt, pipeHeld(q) && !s.busy ? asked : null);
  settle();

  told.showing = Math.max(0, told.showing - dt);
  const people = liveStreet.st.people;
  const down = people.filter((f) => f.doing === 'down');
  const hint: FightHint | null = !s.active ? null
    : liveStreet.st.over > 0 ? (liveStreet.st.over < 6 ? (told.freed >= PEOPLE.length ? 'ten' : 'more') : null)
    : told.showing > 0 ? 'freed'
    : down.length && told.freed < 3 ? 'kneels'
    : told.blows < 3 && people.some(open) ? 'pipe' : null;
  const next = { hint, light: Math.round(Math.max(0, ...down.map((f) => f.light)) * 25) / 25, ...streetMarks(liveStreet.st, s) };
  const now = useStreet.getState();
  if ((Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] !== now[k])) useStreet.setState(next);
}

/** It has the player in its arms, unless a dodge slips it. */
function hold(id: string, solid: readonly Collider[]) {
  const blow = useVitals.getState().strike(STREET.hold.damage);
  if (blow === 'dodged' || blow === 'ignored') return void (liveStreet.st = slipped(liveStreet.st, id));
  const by = liveStreet.st.people.find((f) => f.id === id)!;
  liveStreet.st = held(liveStreet.st, id);
  liveChoir.under = STREET.hold.under;
  liveChoir.flame = snuffed();
  if (pipe.melee.swing) {
    pipe.melee = newMelee();
    useSwing.setState((v) => ({ cut: v.cut + 1 }));
  }
  const d = Math.hypot(body.x - by.x, body.z - by.z) || 1;
  const k = STREET.hold.back / d;
  const p = moveWithCollision(body, { x: (body.x - by.x) * k, z: (body.z - by.z) * k }, PLAYER.radius, solid.filter((c) => blocksAt(c as Banded, body.ground + body.y)), BOUNDS);
  Object.assign(body, { x: p.x, z: p.z, vx: 0, vz: 0 });
  body.dash.left = 0;
  if (blow === 'killed') useQuest.getState().drown();
}

/** World 1's swing (core/combat/melee.ts), and whoever it meets first. */
function swing(dt: number, asked: typeof input.attack) {
  pipe.hitStop = Math.max(0, pipe.hitStop - dt);
  const step = stepMelee(pipe.melee, dt, asked, (cost) => useVitals.getState().spend(cost));
  pipe.melee = step.melee;
  if (step.started) {
    useSwing.setState((v) => ({ count: v.count + 1, kind: step.started! }));
    combatEvents.emit({ kind: 'swing', heavy: step.started === 'heavy' });
  }
  const kind = step.contact;
  if (!kind) return;
  const met = liveStreet.st.people
    .filter((f) => open(f) && Math.abs(f.y - body.ground) < 1 && inSwing(body, f, kind, STREET.radius) && !harbourWalls.between(body, f))
    .sort((a, b) => Math.hypot(a.x - body.x, a.z - body.z) - Math.hypot(b.x - body.x, b.z - body.z))[0];
  if (!met) return;
  liveStreet.st = struck(liveStreet.st, met.id, kind, body);
  told.blows++;
  pipe.melee = landBlow(pipe.melee);
  pipe.hitStop = MELEE.hitStop;
  kick.landed(kind);
  tell({ kind: 'blow', heavy: kind === 'heavy', id: met.id });
}
