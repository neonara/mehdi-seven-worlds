/**
 * The event director: a small pure engine that decides when the village does
 * something. It is told about the game once a frame (a Snapshot) and keeps its
 * own state. It draws every chance from a seeded generator, so a run can be
 * replayed and saved. It never touches the scene: the renderer reads `effectsAt`.
 */
import { EVENTS, eventById } from './events';
import { mayStartAnything } from './fairness';
import { draw, newSeed } from './rng';
import { afterEvent, stepTension } from './tension';
import type { Active, Ctx, DirectorState, EventDef, EventId, Phase, Snapshot } from './types';

export const DIRECTOR = {
  /** Seconds between decisions. */
  tick: 0.5,
  /** Strongest intensity allowed in each phase. */
  ceiling: { 0: 1, 1: 2, 2: 3, 3: 4, 4: 3, 5: 0 } as Record<Phase, number>,
  /** Seconds of quiet after an event of each intensity. */
  gap: { 1: 12, 2: 20, 3: 30, 4: 45 } as Record<number, number>,
  /** What each time an event has already happened does to its chance. */
  repeat: 0.25,
  /** The same family may not come this many times running. */
  streak: 3,
  /** Metres of walking between points of the trail, and how many are kept. */
  trailStep: 0.5,
  trailKeep: 48,
  /** How many past events' families are remembered, for the streak rule. */
  recentKept: 3,
};

export function newDirector(seed: number = newSeed()): DirectorState {
  return {
    seed,
    rng: seed >>> 0 || 1,
    now: 0,
    decideAt: 0,
    tension: 0,
    uneasy: 0,
    counts: {},
    last: {},
    recent: [],
    lastEnd: null,
    active: [],
    lampsUsed: [],
    changes: [],
    lastChangeHouse: null,
    rooms: { 'house-a': { inside: 0, leftAt: null }, 'house-b': { inside: 0, leftAt: null } },
    walked: 0,
    stillFor: 0,
    darkTorch: 0,
    trail: [],
    trailFrom: null,
    steps: [],
  };
}

/** Where the story has got to, for deciding what may happen. */
export function phaseOf(story: Snapshot['story'], left: number): Phase {
  if (story.complete || story.bellRung) return 5;
  if (story.churchOpen) return 4;
  if (story.generatorOn) return 3;
  if (story.components >= 2 || left <= 360) return 2;
  return story.hasFlashlight ? 1 : 0;
}

/** Watches the player: how long they have walked, been in a room, kept the torch lit in the dark. */
function observe(s: DirectorState, snap: Snapshot, dt: number) {
  s.tension = stepTension(s.tension, { indoors: snap.indoors, moving: snap.speed > 0.6, lampDistance: snap.lampDistance }, dt);

  if (!snap.indoors && snap.speed > 0.8) {
    s.walked += dt;
    s.stillFor = 0;
  } else {
    s.stillFor += dt;
    if (s.stillFor > 1.5 || snap.indoors) s.walked = 0;
  }

  const dark = snap.zone === 'dark-lane' || snap.zone === 'house-b';
  s.darkTorch = snap.story.flashlightOn && dark ? s.darkTorch + dt : Math.max(0, s.darkTorch - dt * 2);

  for (const house of ['house-a', 'house-b'] as const) {
    const room = s.rooms[house];
    if (snap.zone === house) {
      room.inside += dt;
      room.leftAt = null;
    } else if (room.inside > 0 && room.leftAt === null) {
      room.leftAt = snap.played;
    }
  }

  // The path walked, one point every half metre.
  const from = s.trailFrom;
  if (!from || Math.hypot(snap.x - from.x, snap.z - from.z) > 4) {
    // A jump, such as a respawn: the old path means nothing.
    s.trail.length = 0;
    s.trailFrom = { x: snap.x, z: snap.z };
  } else if (Math.hypot(snap.x - from.x, snap.z - from.z) >= DIRECTOR.trailStep) {
    s.trail.push({ x: from.x, z: from.z });
    if (s.trail.length > DIRECTOR.trailKeep) s.trail.shift();
    s.trailFrom = { x: snap.x, z: snap.z };
  }
}

function finish(s: DirectorState, a: Active, def: EventDef) {
  s.lastEnd = { at: s.now, intensity: def.intensity };
  s.tension = afterEvent(s.tension, def.intensity);
  // The room that was quietly changed is not something the player lived through.
  if (def.id !== 'room-remembers') s.uneasy += 1;
  s.active = s.active.filter((x) => x !== a);
}

export function start(s: DirectorState, snap: Snapshot, def: EventDef, force = false): Active | null {
  const c: Ctx = { s, snap, now: s.now };
  const params = def.begin(c, force);
  if (!params) return null;
  const a: Active = { id: def.id, start: s.now, duration: def.duration, params };
  s.active.push(a);
  s.counts[def.id] = (s.counts[def.id] ?? 0) + 1;
  s.last[def.id] = s.now;
  s.recent.push(def.category);
  if (s.recent.length > DIRECTOR.recentKept) s.recent.shift();
  return a;
}

/** The events that could start right now. */
export function candidates(s: DirectorState, snap: Snapshot): EventDef[] {
  const phase = phaseOf(snap.story, snap.left);
  const busy = new Set(s.active.flatMap((a) => eventById(a.id).channels));
  const c: Ctx = { s, snap, now: s.now };
  return EVENTS.filter((e) => {
    if (!e.phases.includes(phase) || e.intensity > DIRECTOR.ceiling[phase]) return false;
    if ((s.counts[e.id] ?? 0) >= e.max) return false;
    if (e.cooldown && s.now - (s.last[e.id] ?? -Infinity) < e.cooldown) return false;
    if (e.channels.some((ch) => busy.has(ch))) return false;
    const streak = s.recent.length >= DIRECTOR.streak && s.recent.every((cat) => cat === e.category);
    if (streak) return false;
    return e.eligible(c);
  });
}

export const weight = (s: DirectorState, e: EventDef) => e.rate * Math.pow(DIRECTOR.repeat, s.counts[e.id] ?? 0);

/** Whether the quiet after the last event is over. */
export function quietOver(s: DirectorState): boolean {
  return !s.lastEnd || s.now - s.lastEnd.at >= DIRECTOR.gap[s.lastEnd.intensity];
}

export interface StepResult {
  started: EventId[];
  ended: EventId[];
}

const NONE: StepResult = { started: [], ended: [] };

/** Advances the director by one frame. Returns what started and ended, for logging and tests. */
export function step(s: DirectorState, snap: Snapshot, dt: number): StepResult {
  if (snap.blocked) return NONE;
  s.now = snap.played;
  const result: StepResult = { started: [], ended: [] };
  observe(s, snap, dt);

  const c: Ctx = { s, snap, now: s.now };
  // Footfalls nobody collected (no sound, or a muted game) do not pile up.
  if (s.steps.length > 8) s.steps.splice(0, s.steps.length - 8);
  for (const a of [...s.active]) {
    const def = eventById(a.id);
    def.update?.(c, a, dt);
    if (s.now >= a.start + a.duration) {
      finish(s, a, def);
      result.ended.push(a.id);
    }
  }

  if (s.now < s.decideAt) return result;
  s.decideAt = s.now + DIRECTOR.tick;
  if (s.active.length || !mayStartAnything(snap.played, snap.left) || !quietOver(s)) return result;

  const list = candidates(s, snap);
  if (!list.length) return result;
  const total = list.reduce((sum, e) => sum + weight(s, e), 0);
  // One chance for "something", one to pick what.
  if (draw(s) >= 1 - Math.exp(-total * DIRECTOR.tick)) return result;
  let r = draw(s) * total;
  const chosen = list.find((e) => (r -= weight(s, e)) < 0) ?? list[list.length - 1];
  const a = start(s, snap, chosen);
  if (a) result.started.push(chosen.id);
  return result;
}

/** Takes the footfalls the director has queued, leaving none. */
export function takeSteps(s: DirectorState) {
  const out = s.steps;
  s.steps = [];
  return out;
}

