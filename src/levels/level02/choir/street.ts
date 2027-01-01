/** The fight on the street, as rules: how they come, reach, are knocked down and set free. Pure; numbers are in street.config.ts. */
import type { SwingKind } from '../../../core/combat/melee';
import type { At, Walls } from './brain';
import type { Outfit } from './choir.config';
import { GROUPS, STREET } from './street.config';

export type Doing = 'away' | 'rising' | 'coming' | 'reaching' | 'spent' | 'reeling' | 'down' | 'getting' | 'sinking' | 'freed' | 'gone';

export interface Fighter extends At {
  id: string;
  outfit: Outfit;
  y: number;
  /** 0 faces +z. */
  yaw: number;
  doing: Doing;
  /** Seconds left of what it is doing. */
  left: number;
  blows: number;
  /** 0 to 1: how far the lantern has set it free. */
  light: number;
  /** The lantern is on it. */
  lit: boolean;
  /** Metres a second it is being thrown. */
  push: At;
  /** Metres walked, for its stride. */
  walked: number;
  /** Which way round the player it waits. */
  side: 1 | -1;
}

export interface Street {
  /** Which of GROUPS is awake. */
  group: number;
  people: Fighter[];
  /** Seconds until one may reach. */
  calm: number;
  /** Seconds since the last of them was freed. */
  over: number;
  /** Seconds the player has been away from their ground. */
  lost: number;
}

export interface StreetSense extends At {
  yaw: number;
  y: number;
  /** The lantern is in the hand and burning. */
  lantern: boolean;
  /** It is their part of the story. */
  active: boolean;
  /** Reading, on the map, or held. */
  busy: boolean;
}

export type StreetEvent = { kind: 'reaches' | 'freed' | 'gotUp'; id: string };

const RAD = Math.PI / 180;
const dist = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
type Zone = { x0: number; x1: number; z0: number; z1: number };
const within = (r: Zone, p: At) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1;
const toward = (from: At, to: At) => Math.atan2(to.x - from.x, to.z - from.z);
/** Degrees between the middle of the player's view and `p`. */
const off = (s: At & { yaw: number }, p: At) => {
  const d = dist(s, p) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (-Math.sin(s.yaw) * (p.x - s.x) - Math.cos(s.yaw) * (p.z - s.z)) / d))) / RAD;
};

/** `freed`: those who are free already, and never come again. */
export const newStreet = (freed: readonly string[] = [], group = 0): Street => ({
  group,
  people: GROUPS[group].people.map((p, i) => ({ id: p.id, outfit: p.outfit, x: 0, z: 12, y: 0, yaw: 0, doing: freed.includes(p.id) ? 'gone' : 'away', left: STREET.first + p.comes, blows: 0, light: 0, lit: false, push: { x: 0, z: 0 }, walked: 0, side: i % 2 ? -1 : 1 })),
  calm: 0,
  over: GROUPS[group].people.every((p) => freed.includes(p.id)) ? Infinity : 0,
  lost: 0,
});

/** Whose ground the player is on, or null. */
export function groupAt(p: At): number | null {
  const i = GROUPS.findIndex((g) => within(g.stir, p));
  return i < 0 ? null : i;
}

/** How many are still to be freed in each place. */
export const toFree = (freed: readonly string[]) => GROUPS.map((g) => ({ id: g.id, pin: g.pin, count: g.people.filter((p) => !freed.includes(p.id)).length }));

const isFree = (f: Fighter) => f.doing === 'freed' || f.doing === 'gone';

/** Solid, and in the fight. */
export const stands = (f: Fighter) => f.doing !== 'away' && f.doing !== 'sinking' && !isFree(f);
/** Nobody of theirs is to be seen: another place can wake. */
export const quiet = (st: Street) => st.people.every((f) => f.doing === 'away' || f.doing === 'gone');
/** The pipe can meet it. */
export const open = (f: Fighter) => f.doing === 'coming' || f.doing === 'reaching' || f.doing === 'spent' || f.doing === 'reeling';

/** Somewhere on the street it can come up: in the player's sight if it can be, clear of walls and of the others. */
function rises(s: StreetSense, all: Fighter[], zone: Zone, walls: Walls): At | null {
  let best: At | null = null;
  let least = Infinity;
  for (let i = 0; i < 24; i++) {
    const turn = (i / 24) * Math.PI * 2;
    for (const far of [7.5, 9.5]) {
      const p = { x: s.x + Math.sin(turn) * far, z: s.z + Math.cos(turn) * far };
      if (!within(zone, p) || walls.between(s, p) || all.some((o) => stands(o) && dist(o, p) < 3.5)) continue;
      // Pushed nowhere by anything solid: the place is clear.
      if (dist(walls.walk(p, { x: 0, z: 0 }), p) > 0.01) continue;
      // Just off the middle of the view, not all from one side.
      const bad = Math.abs(off(s, p) - 28) + Math.abs(far - 8) * 2;
      if (bad < least) [best, least] = [p, bad];
    }
  }
  return best;
}

/** One step. `reached`: whoever has the player within its arms; what comes of it is told back by `slipped` or `held`. */
export function stepStreet(was: Street, s: StreetSense, dt: number, walls: Walls): { street: Street; reached: string | null; events: StreetEvent[] } {
  const events: StreetEvent[] = [];
  let reached: string | null = null;
  const people = was.people.map((f) => ({ ...f }));
  let calm = Math.max(0, was.calm - dt);
  let over = was.over;
  const { zone, stir } = GROUPS[was.group];
  const near = s.active && within(stir, s);
  if (!s.active) return { street: newStreet(was.people.filter(isFree).map((f) => f.id), was.group), reached, events };
  if (s.busy) return { street: { ...was, people }, reached, events };
  const lost = near ? 0 : was.lost + dt;

  const enter = (f: Fighter, doing: Doing, left = 0) => Object.assign(f, { doing, left });
  // Nobody to follow any more: they go back under, and begin again when the player does.
  if (lost > STREET.lost) for (const f of people) if (stands(f)) enter(f, 'sinking', STREET.rise);
  let reaching = people.some((f) => f.doing === 'reaching');
  for (const f of people) {
    const d = dist(f, s);
    f.lit = s.lantern && stands(f) && d <= STREET.free.reach + 2 && off(s, f) <= 60 && !walls.between(s, f);
    f.left = Math.max(0, f.left - (f.doing === 'away' && !near ? 0 : dt));
    if (f.push.x || f.push.z) {
      const next = walls.walk(f, { x: f.push.x * dt, z: f.push.z * dt });
      if (within(zone, next)) Object.assign(f, next, { y: walls.ground(next) });
    }
    switch (f.doing) {
      case 'away': {
        if (f.left > 0 || !near) break;
        const at = rises(s, people, zone, walls);
        if (!at) break;
        Object.assign(f, at, { y: walls.ground(at), yaw: toward(at, s), blows: 0, light: 0 });
        enter(f, 'rising', STREET.rise);
        break;
      }
      case 'rising':
        if (f.left === 0) enter(f, 'coming');
        break;
      case 'getting':
        if (f.left === 0) enter(f, 'coming');
        break;
      case 'coming': {
        f.yaw = toward(f, s);
        if (!near) break;
        const mine = calm === 0 && !reaching && people.every((o) => o === f || o.doing !== 'coming' || dist(o, s) >= d - 1e-6);
        if (mine && d <= STREET.reach.from && Math.abs(f.y - s.y) < 1 && !walls.between(s, f)) {
          reaching = true;
          enter(f, 'reaching', STREET.reach.seconds);
          events.push({ kind: 'reaches', id: f.id });
          break;
        }
        come(f, people, s, dt, zone, walls, mine ? STREET.reach.from * 0.9 : STREET.wait);
        break;
      }
      case 'reaching': {
        // It turns with the player, but not fast: a step to the side in time is enough.
        const turn = Math.atan2(Math.sin(toward(f, s) - f.yaw), Math.cos(toward(f, s) - f.yaw));
        f.yaw += Math.max(-1.6 * dt, Math.min(1.6 * dt, turn));
        if (f.left < STREET.reach.seconds * 0.45 && d > 0.75) {
          const next = walls.walk(f, { x: Math.sin(f.yaw) * STREET.reach.lunge * dt, z: Math.cos(f.yaw) * STREET.reach.lunge * dt });
          if (within(zone, next)) Object.assign(f, next, { y: walls.ground(next) });
        }
        if (f.left > 0) break;
        const facing = Math.abs(Math.atan2(Math.sin(toward(f, s) - f.yaw), Math.cos(toward(f, s) - f.yaw))) / RAD;
        if (dist(f, s) <= STREET.reach.contact && facing <= STREET.reach.half && Math.abs(f.y - s.y) < 1 && !walls.between(s, f)) reached = f.id;
        enter(f, 'spent', STREET.spent);
        calm = STREET.pause;
        break;
      }
      case 'spent':
        if (f.left === 0) enter(f, 'coming');
        break;
      case 'reeling':
        if (f.left > 0) break;
        f.push = { x: 0, z: 0 };
        if (f.blows >= STREET.blows) enter(f, 'down', STREET.down);
        else enter(f, 'coming');
        break;
      case 'down': {
        const held = s.lantern && d <= STREET.free.reach && off(s, f) <= STREET.free.half + Math.atan2(0.3, d) / RAD && !walls.between(s, f);
        f.light = Math.max(0, f.light + (held ? dt / STREET.free.seconds : -dt * STREET.free.fades));
        // In the light it does not get up.
        if (held) f.left += dt;
        if (f.light >= 1 - 1e-9) {
          f.light = 1;
          enter(f, 'freed', STREET.rise + 0.8);
          events.push({ kind: 'freed', id: f.id });
        } else if (f.left === 0) {
          Object.assign(f, { blows: 0, light: 0 });
          enter(f, 'getting', STREET.up);
          events.push({ kind: 'gotUp', id: f.id });
        }
        break;
      }
      case 'sinking':
        if (f.left > 0) break;
        Object.assign(f, { blows: 0, light: 0, push: { x: 0, z: 0 } });
        enter(f, 'away', STREET.first + GROUPS[was.group].people.find((p) => p.id === f.id)!.comes);
        break;
      case 'freed':
        if (f.left === 0) enter(f, 'gone');
        break;
    }
  }
  if (people.every(isFree)) over += dt;
  return { street: { group: was.group, people, calm, over, lost }, reached, events };
}

/** Walks for the player, or to its place round them while another reaches. */
function come(f: Fighter, all: Fighter[], s: StreetSense, dt: number, zone: Zone, walls: Walls, near: number) {
  const d = dist(f, s);
  let way = { x: s.x - f.x, z: s.z - f.z };
  const l = Math.hypot(way.x, way.z) || 1;
  way = { x: way.x / l, z: way.z / l };
  let pace = STREET.speed * (f.lit ? STREET.lit : 1) * walls.pace(f);
  if (d < near - 0.25) {
    // Too near for its turn: a step back.
    way = { x: -way.x, z: -way.z };
    pace *= 0.35;
  } else if (d < near + 0.15) {
    // Round the player, slowly.
    way = { x: way.z * f.side, z: -way.x * f.side };
    pace *= 0.25;
  }
  const step = { x: way.x * pace * dt, z: way.z * pace * dt };
  let next = walls.walk(f, step);
  const crowded = (p: At) => all.some((o) => o !== f && stands(o) && dist(o, p) < STREET.apart && dist(o, p) < dist(o, f));
  if (crowded(next)) {
    // Round the one in the way.
    next = walls.walk(f, { x: way.z * f.side * pace * 0.7 * dt, z: -way.x * f.side * pace * 0.7 * dt });
    if (crowded(next)) {
      f.side = f.side === 1 ? -1 : 1;
      return;
    }
  }
  if (!within(zone, next)) return;
  f.walked += dist(f, next);
  Object.assign(f, { x: next.x, z: next.z, y: walls.ground(next) });
}

const change = (st: Street, id: string, to: (f: Fighter) => Partial<Fighter>): Street => ({ ...st, people: st.people.map((f) => (f.id === id ? { ...f, ...to(f) } : f)) });

/** A blow of the pipe from `from`: it is thrown back, and whatever it was doing is over. */
export const struck = (st: Street, id: string, kind: SwingKind, from: At): Street =>
  change(st, id, (f) => {
    const d = dist(from, f) || 1;
    const speed = STREET.knock[kind] / STREET.reel;
    return { doing: 'reeling', left: STREET.reel, blows: f.blows + STREET.blow[kind], push: { x: ((f.x - from.x) / d) * speed, z: ((f.z - from.z) / d) * speed } };
  });

/** A dodge slipped it: it stands open for longer. */
export const slipped = (st: Street, id: string): Street => change(st, id, () => ({ doing: 'spent', left: STREET.slipped }));

/** It held the player: none reaches again for a time. */
export const held = (st: Street, id: string): Street => ({ ...change(st, id, () => ({ doing: 'spent', left: STREET.slipped })), calm: STREET.calm });

/** Edges of the screen that warn of one coming from out of sight. */
export function streetMarks(st: Street, s: StreetSense) {
  const out = { left: false, right: false, behind: false };
  if (!s.active) return out;
  for (const f of st.people) {
    if ((f.doing !== 'coming' && f.doing !== 'reaching') || dist(f, s) > 6 || off(s, f) < 45) continue;
    if (off(s, f) > 135) out.behind = true;
    else if (Math.cos(s.yaw) * (f.x - s.x) - Math.sin(s.yaw) * (f.z - s.z) > 0) out.right = true;
    else out.left = true;
  }
  return out;
}
