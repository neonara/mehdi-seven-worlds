/**
 * The seven events approved for the first build. Each says when it may start
 * (`eligible`), what it chooses (`begin`) and what it does while it runs
 * (`update`). The numbers that tune them are at the top, in one place.
 */
import { BUILDINGS, LAMPS } from '../level01.config';
import { EMERGENCY_POSTS } from '../props';
import { toWorld } from '../structures';
import { angleOff } from './fairness';
import { between } from './rng';
import { CHURCH_DOOR_OUTSIDE } from './zones';
import type { Active, Ctx, DirectorState, EventDef, EventId, Params, Phase } from './types';

export const TUNE = {
  stutter: { reach: 7, facing: 60 },
  knock: { reach: 4, facing: 70, after: 30 },
  room: { stay: 20, away: 60, farAway: 12, behind: 100 },
  behind: { tension: 25, walking: 3, trail: 5, stride: 1.7, run: 2.3, delay: 0.3, late: 0.45, resume: 8, longest: 25, turned: 40 },
  window: { near: 10, far: 35, facing: 35, after: 60 },
  torch: { dark: 4, after: 90 },
  mist: { reach: 14, after: 120, tension: 30 },
};

const HOUSE_C = BUILDINGS.find((b) => b.id === 'house-c')!;
/** The middle of House C's lit-window wall, on the street side. */
export const HOUSE_C_FRONT = toWorld(HOUSE_C, 0, HOUSE_C.depth / 2);

const ALL: readonly Phase[] = [0, 1, 2, 3, 4];
const OPENING: readonly Phase[] = [1, 2, 3];

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** The emergency lamp the player is close to and looking at, which has not stuttered yet. */
export function lampToStutter(c: Ctx, force = false): number | null {
  const { reach, facing } = TUNE.stutter;
  let best: number | null = null;
  let bestAt = Infinity;
  for (const i of EMERGENCY_POSTS) {
    if (c.s.lampsUsed.includes(i)) continue;
    const [x, z] = LAMPS[i];
    const d = dist(c.snap, { x, z });
    if (!force && (d > reach || angleOff(c.snap, { x, z }) > facing)) continue;
    if (d < bestAt) [best, bestAt] = [i, d];
  }
  return best;
}

/** Whether the player is on House C's street side, with the lit windows in front of them. */
export function seesHouseCWindows(c: Ctx): boolean {
  const { near, far, facing } = TUNE.window;
  const d = dist(c.snap, HOUSE_C_FRONT);
  if (d < near || d > far) return false;
  // Local to the house: z is out from the front wall.
  const dx = c.snap.x - HOUSE_C.x;
  const dz = c.snap.z - HOUSE_C.z;
  const out = dx * Math.sin(HOUSE_C.rotation) + dz * Math.cos(HOUSE_C.rotation);
  return out > HOUSE_C.depth / 2 && angleOff(c.snap, HOUSE_C_FRONT) <= facing;
}

type House = 'house-a' | 'house-b';
const HOUSES: readonly House[] = ['house-a', 'house-b'];

/** A change not yet made, in a house the player has been in and left, and is now well away from. */
export function roomToChange(c: Ctx, force = false): { house: House; kind: 'chair' | 'radio' } | null {
  const r = TUNE.room;
  const options: { house: House; kind: 'chair' | 'radio' }[] = [];
  for (const house of HOUSES) {
    const watch = c.s.rooms[house];
    if (house === c.s.lastChangeHouse && !force) continue;
    const kinds: ('chair' | 'radio')[] = house === 'house-a' ? ['chair', 'radio'] : ['chair'];
    const kind = kinds.find((k) => !c.s.changes.some((ch) => ch.house === house && ch.kind === k));
    if (!kind) continue;
    if (!force) {
      if (c.snap.indoors || watch.leftAt === null || watch.inside < r.stay || c.now - watch.leftAt < r.away) continue;
      const b = BUILDINGS.find((x) => x.id === house)!;
      // Out of sight: far off, or facing away.
      if (dist(c.snap, b) < r.farAway && angleOff(c.snap, b) < r.behind) continue;
    }
    options.push({ house, kind });
  }
  return options[0] ?? null;
}

/** A point `metres` back along the path the player walked. */
export function trailBack(s: DirectorState, metres: number, from: { x: number; z: number }) {
  let left = metres;
  let at = from;
  for (let i = s.trail.length - 1; i >= 0; i--) {
    const p = s.trail[i];
    const d = dist(at, p);
    if (d >= left) {
      const k = d === 0 ? 0 : left / d;
      return { x: at.x + (p.x - at.x) * k, z: at.z + (p.z - at.z) * k };
    }
    left -= d;
    at = p;
  }
  return at;
}

const end = (c: Ctx, a: Active) => {
  a.duration = Math.min(a.duration, c.now - a.start);
};

export const EVENTS: readonly EventDef[] = [
  {
    id: 'lamp-stutter',
    name: 'The Lamp Stutters',
    category: 'A',
    intensity: 1,
    channels: ['light'],
    phases: ALL,
    max: 2,
    cooldown: 60,
    rate: 0.06,
    duration: 2.8,
    eligible: (c) => lampToStutter(c) !== null,
    begin: (c, force) => {
      const lamp = lampToStutter(c, force);
      if (lamp === null) return null;
      c.s.lampsUsed.push(lamp);
      return { lamp };
    },
  },
  {
    id: 'church-knock',
    name: 'The Church Knocks',
    category: 'A',
    intensity: 1,
    channels: ['door'],
    phases: OPENING,
    max: 1,
    cooldown: 0,
    rate: 0.35,
    duration: 4.6,
    eligible: (c) =>
      !c.snap.story.churchOpen &&
      !c.snap.story.hasKey &&
      c.now >= TUNE.knock.after &&
      dist(c.snap, CHURCH_DOOR_OUTSIDE) < TUNE.knock.reach &&
      angleOff(c.snap, CHURCH_DOOR_OUTSIDE) <= TUNE.knock.facing,
    begin: () => ({}),
  },
  {
    id: 'room-remembers',
    name: 'The Room Remembers You',
    category: 'A',
    intensity: 1,
    channels: ['prop'],
    phases: ALL,
    max: 2,
    cooldown: 0,
    rate: 0.1,
    duration: 0.05,
    eligible: (c) => roomToChange(c) !== null,
    begin: (c, force) => {
      const change = roomToChange(c, force);
      if (!change) return null;
      c.s.changes.push(change);
      c.s.lastChangeHouse = change.house;
      c.s.rooms[change.house] = { inside: 0, leftAt: null };
      return { house: change.house, kind: change.kind };
    },
  },
  {
    id: 'footsteps-behind',
    name: 'Footsteps Behind You',
    category: 'B',
    intensity: 2,
    channels: ['sound'],
    phases: OPENING,
    max: 2,
    cooldown: 150,
    rate: 0.04,
    duration: TUNE.behind.longest,
    eligible: (c) =>
      !c.snap.indoors &&
      c.s.tension >= TUNE.behind.tension &&
      c.s.uneasy >= 1 &&
      c.s.walked >= TUNE.behind.walking &&
      c.snap.speed > 0.8,
    begin: () => ({}),
    update: (c, a, dt) => {
      const b = TUNE.behind;
      const f = (a.follow ??= { walked: 0, moving: true, stoppedAt: 0, lateStep: false });
      const behind = trailBack(c.s, b.trail, c.snap);
      const stride = c.snap.speed > 4.2 ? b.run : b.stride;
      const running = c.snap.speed > 4.2;
      if (c.snap.indoors) return end(c, a);
      // Not enough path walked yet to be behind him: wait.
      if (dist(c.snap, behind) < 2) return;
      if (angleOff(c.snap, behind) < b.turned) return end(c, a);
      if (c.snap.speed > 0.6) {
        if (!f.moving) {
          // He started again after standing still: one last step, then it is over.
          c.s.steps.push({ ...behind, delay: b.late, running });
          return end(c, a);
        }
        f.walked += c.snap.speed * dt;
        while (f.walked >= stride) {
          f.walked -= stride;
          c.s.steps.push({ ...behind, delay: b.delay, running });
        }
      } else if (f.moving && c.snap.speed < 0.4) {
        f.moving = false;
        f.stoppedAt = c.now;
        // It stops half a step late.
        c.s.steps.push({ ...behind, delay: b.late, running: false });
      } else if (!f.moving && c.now - f.stoppedAt > b.resume) {
        end(c, a);
      }
    },
  },
  {
    id: 'lit-window',
    name: 'The Lit Window',
    category: 'A',
    intensity: 1,
    channels: ['window'],
    phases: OPENING,
    max: 1,
    cooldown: 0,
    rate: 0.08,
    duration: 5.4,
    eligible: (c) => !c.snap.story.generatorOn && c.now >= TUNE.window.after && seesHouseCWindows(c),
    begin: () => ({}),
  },
  {
    id: 'torch-stutter',
    name: 'The Torch Stutters',
    category: 'E',
    intensity: 2,
    channels: ['torch'],
    phases: [2, 3],
    max: 2,
    cooldown: 120,
    rate: 0.15,
    duration: 8.8,
    eligible: (c) => c.snap.story.flashlightOn && c.s.darkTorch >= TUNE.torch.dark && c.snap.left > TUNE.torch.after && c.snap.hostileDistance > 15,
    begin: () => ({}),
  },
  {
    id: 'mist-comes-in',
    name: 'The Mist Comes In',
    category: 'E',
    intensity: 1,
    channels: ['fog'],
    phases: OPENING,
    max: 1,
    cooldown: 0,
    rate: 0.1,
    duration: 30,
    eligible: (c) =>
      c.snap.zone === 'fountain' && c.now >= TUNE.mist.after && c.s.tension >= TUNE.mist.tension,
    begin: (c) => ({ at: between(c.s, 0, 1) }),
  },
];

export const EVENT_IDS = EVENTS.map((e) => e.id) as readonly EventId[];
export const eventById = (id: EventId) => EVENTS.find((e) => e.id === id)!;
export type { Params };
