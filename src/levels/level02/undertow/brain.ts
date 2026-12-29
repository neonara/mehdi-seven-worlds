/**
 * What the Undertow does, as rules: it hunts in the dark, strong light holds it, and a lamp can be taken from it while it is
 * held. Pure: no React, three or stores. Numbers are in undertow.config.ts.
 */
import { PYLONS, TOWER } from '../harbour.config';
import { BEAM, CLOSING, inBeam, UNDERTOW as U, YARD } from './undertow.config';

export interface At {
  x: number;
  z: number;
}

export interface Attack extends At {
  kind: 'sweep' | 'grasp' | 'wave';
  /** Seconds until it lands, or the wave sets out. `x`, `z` is where the hands come up. */
  left: number;
}

export interface Fight extends At {
  /**
   * waiting: the player has not come out to it yet. rising, up, held (in the light), sinking, below. drawn: its last
   * lamp is gone, and the closing scene plays (closing.ts). over: it is gone.
   */
  state: 'waiting' | 'rising' | 'up' | 'held' | 'sinking' | 'below' | 'drawn' | 'over';
  /** Seconds left of the state, where it has an end. */
  left: number;
  /** 0 faces +z. */
  yaw: number;
  attack: Attack | null;
  /** Seconds until it may attack. */
  next: number;
  /** Seconds it has been getting nowhere. */
  stuck: number;
  walking: boolean;
  /** Lamps taken from it. */
  taken: number;
  /** How long it stays below next time. */
  rest: number;
  /** Which way the great lamp's strip points: x is cos, z is sin. */
  beam: number;
  /** The posts with a lamp burning on them, and which of them holds it now. */
  posts: readonly boolean[];
  by: number | null;
  /** The wave on its way out, `r` metres from where it set out. */
  wave: (At & { r: number }) | null;
  /** The last blow it dealt, for the drawing: which, where, and seconds since. */
  last: (At & { kind: Attack['kind']; since: number }) | null;
}

export interface Sense extends At {
  /** Height of the feet over the ground. */
  air: number;
  /** The great lamp burns. */
  lamp: boolean;
  /** Inside the tower or another building. */
  roof: boolean;
  /** Looking at the map: the fight waits. */
  busy: boolean;
}

/** Walks from a point by a step, stopping at what is solid. */
export type Walk = (from: At, step: At) => At;

const dist = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const inYard = (p: At) => p.x > YARD.x0 && p.x < YARD.x1 && p.z > YARD.z0 && p.z < YARD.z1;
const face = (from: At, to: At) => Math.atan2(to.x - from.x, to.z - from.z);

/** Which part a fight with this many lamps taken is in: 0, 1 or 2. */
export const partOf = (taken: number) => Math.min(U.lamps / U.perPart - 1, Math.floor(taken / U.perPart));
const NO_POSTS: readonly boolean[] = PYLONS.map(() => false);

export const newFight = (taken = 0): Fight => ({
  ...U.from, rest: U.below, beam: BEAM.angle, posts: NO_POSTS, by: null, wave: null,
  state: taken >= U.lamps ? 'over' : 'waiting', left: 0, yaw: 0, attack: null, next: 0, stuck: 0, walking: false, taken, last: null,
});

/** The fight is on: the doors are shut. */
export const isOn = (f: Fight) => f.state !== 'waiting' && f.state !== 'over';

/** What strong light falls on a place: the great lamp's, a post's (which one), or none. */
export function lightOn(f: Fight, p: At, margin = 0): 'beam' | number | null {
  if (partOf(f.taken) < 2) return inBeam(p.x, p.z, margin, f.beam) ? 'beam' : null;
  const i = PYLONS.findIndex((o, k) => f.posts[k] && dist(o, p) < U.post.light + margin);
  return i < 0 ? null : i;
}
const spent = (f: Fight) => (f.by === null ? f.posts : f.posts.map((on, i) => on && i !== f.by));

/** The tower breaks the wave for whoever stands behind it. */
function sheltered(from: At, s: At) {
  const [dx, dz] = [s.x - from.x, s.z - from.z];
  const k = Math.min(1, Math.max(0, ((TOWER.x - from.x) * dx + (TOWER.z - from.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(from.x + dx * k - TOWER.x, from.z + dz * k - TOWER.z) < TOWER.radius;
}

/** Somewhere dark to come up, clear of walls, neither on top of the player nor out of their sight. */
function place(f: Fight, s: Sense, walk: Walk, rnd: () => number): At {
  for (let i = 0; i < 80; i++) {
    const a = rnd() * Math.PI * 2;
    const d = U.clear.min + rnd() * (U.clear.max - U.clear.min);
    const p = { x: s.x + Math.sin(a) * d, z: s.z + Math.cos(a) * d };
    if (inYard(p) && lightOn(f, p, U.radius) === null && dist(walk(p, { x: 0, z: 0 }), p) < 0.01) return p;
  }
  return U.from;
}

export interface Stepped {
  f: Fight;
  /** A blow that landed on the player: whether it counts (a dodge may slip it) is settled by their own rules. */
  hurt: number;
}

export function stepFight(was: Fight, s: Sense, dt: number, walk: Walk, rnd: () => number = Math.random): Stepped {
  if (was.state === 'over' || s.busy) return { f: was, hurt: 0 };
  const next = stepIt(was, s, dt, walk, rnd);
  const { f } = next;
  if (partOf(f.taken) === 1 && s.lamp) f.beam = (f.beam + (Math.PI * 2 * dt) / BEAM.turn) % (Math.PI * 2);
  // Once it has set out, the wave goes on by itself.
  if (was.wave && f.wave) {
    const r = was.wave.r + U.wave.speed * dt;
    const d = dist(s, was.wave);
    f.wave = r > U.wave.far || f.state === 'over' ? null : { ...was.wave, r };
    if (d > was.wave.r && d <= r && s.air < U.jump && !s.roof && inYard(s) && !sheltered(was.wave, s)) next.hurt += U.wave.hurt;
  }
  return next;
}

function stepIt(was: Fight, s: Sense, dt: number, walk: Walk, rnd: () => number): Stepped {
  const part = partOf(was.taken);
  const f: Fight = { ...was, walking: false, attack: was.attack && { ...was.attack }, last: was.last && { ...was.last, since: was.last.since + dt } };
  // Whoever leaves the yard, or gets under a roof, is left alone.
  const there = !s.roof && inYard(s);
  const down = (): Stepped => ({ f: { ...f, state: 'sinking', left: U.sink, attack: null, posts: spent(f), by: null }, hurt: 0 });
  if (f.state === 'waiting') {
    if (!s.lamp || !there) return { f, hurt: 0 };
    return { f: { ...f, ...U.from, yaw: face(U.from, s), state: 'rising', left: U.rise }, hurt: 0 };
  }
  if (f.state !== 'up') {
    f.left = Math.max(0, f.left - dt);
    if (f.left > 0) return { f, hurt: 0 };
    if (f.state === 'drawn') return { f: { ...f, state: 'over' }, hurt: 0 };
    if (f.state === 'rising') return { f: { ...f, state: 'up', next: U.first, stuck: 0 }, hurt: 0 };
    if (f.state === 'held') return down();
    if (f.state === 'sinking') return { f: { ...f, state: 'below', left: f.rest, rest: U.below }, hurt: 0 };
    if (!there) return { f, hurt: 0 };
    const p = place(f, s, walk, rnd);
    return { f: { ...f, ...p, yaw: face(p, s), state: 'rising', left: U.rise }, hurt: 0 };
  }

  if (!there) return down();
  const light = lightOn(f, f);
  if (light !== null) return { f: { ...f, state: 'held', left: U.held[part], attack: null, by: light === 'beam' ? null : light }, hurt: 0 };
  const d = dist(f, s);
  if (f.attack) {
    f.attack.left -= dt;
    if (f.attack.left > 0) return { f, hurt: 0 };
    const { kind, x, z } = f.attack;
    if (kind === 'wave') return { f: { ...f, attack: null, next: U.gap[part], last: { kind, x, z, since: 0 }, wave: { x: f.x, z: f.z, r: 0.5 } }, hurt: 0 };
    const lands =
      kind === 'sweep' ? d < U.sweep.reach && s.air < U.jump && Math.abs(wrap(face(f, s) - f.yaw)) < Math.PI / 2 : dist(s, { x, z }) < U.grasp.reach;
    return { f: { ...f, attack: null, next: U.gap[part], last: { kind, x, z, since: 0 } }, hurt: lands ? U[kind].hurt : 0 };
  }
  f.next -= dt;
  f.yaw = face(f, s);
  if (f.next <= 0 && d < U.grasp.far) {
    // Near enough that the chain will still reach someone who does nothing.
    const kind = part > 0 && !f.wave && rnd() < U.wave.share ? 'wave' : d < U.sweep.reach - 0.6 ? 'sweep' : 'grasp';
    return { f: { ...f, attack: { kind, left: U[kind].tell, x: s.x, z: s.z } }, hurt: 0 };
  }
  if (d > U.near) {
    const step = Math.min(U.speed[part] * dt, d - U.near);
    const p = walk(f, { x: ((s.x - f.x) / d) * step, z: ((s.z - f.z) / d) * step });
    // Round the tower it slides; caught in a corner it gives up and goes under.
    const closer = d - dist(p, s);
    f.stuck = closer < step * 0.15 ? f.stuck + dt : 0;
    if (f.stuck > U.stuck) return down();
    f.walking = dist(p, f) > 1e-4;
    Object.assign(f, inYard(p) ? { x: p.x, z: p.z } : {});
  }
  return { f, hurt: 0 };
}

/** Whether a lamp can be taken from where the player stands, looking at it. */
export const canTake = (f: Fight, s: At & { yaw: number }) => f.state === 'held' && within(f, s, U.reach);

/** In reach of the player, and in front of them. */
function within(p: At, s: At & { yaw: number }, reach: number) {
  const d = dist(p, s);
  return d <= reach && (d < 0.4 || (-Math.sin(s.yaw) * (p.x - s.x) - Math.cos(s.yaw) * (p.z - s.z)) / d > Math.cos((55 * Math.PI) / 180));
}

/** The dark post a lamp can be set on from where the player stands, looking at it, or null. */
export function postFor(f: Fight, s: At & { yaw: number }): number | null {
  if (!isOn(f) || f.taken >= U.lamps || partOf(f.taken) < 2) return null;
  const i = PYLONS.findIndex((o, k) => !f.posts[k] && within(o, s, U.post.reach));
  return i < 0 ? null : i;
}
export const lampSet = (f: Fight, post: number): Fight => ({ ...f, posts: f.posts.map((on, i) => on || i === post) });

/** A lamp is taken back: it goes under at once, and the post that held it goes out. After the last it does not:
 * the Choir come for it. */
export function lampTaken(f: Fight): Fight {
  if (f.state !== 'held') return f;
  const taken = f.taken + 1;
  if (taken >= U.lamps) return { ...f, taken, state: 'drawn', left: CLOSING.total, attack: null, wave: null, posts: spent(f), by: null };
  return { ...f, taken, state: 'sinking', left: U.sink, attack: null, posts: spent(f), by: null, rest: taken % U.perPart ? U.below : U.between };
}

/** Which line of help fits the fight now (the words are in quest/text.ts), or null when it is not on. */
export type Hint = 'strip' | 'beam' | 'set' | 'post' | 'held';
export function hintFor(f: Fight): Hint | null {
  if (!isOn(f) || f.taken >= U.lamps) return null;
  if (f.state === 'held') return 'held';
  const part = partOf(f.taken);
  return part === 0 ? 'strip' : part === 1 ? 'beam' : f.posts.some(Boolean) ? 'post' : 'set';
}

export interface Marks {
  left: boolean;
  right: boolean;
  behind: boolean;
}

/** Which edge of the screen warns of an attack that is coming from out of sight. */
export function marks(f: Fight, s: At & { yaw: number }): Marks {
  const out = { left: false, right: false, behind: false };
  if (!f.attack) return out;
  const d = dist(f, s) || 1;
  const ahead = (-Math.sin(s.yaw) * (f.x - s.x) - Math.cos(s.yaw) * (f.z - s.z)) / d;
  if (ahead > Math.cos((50 * Math.PI) / 180)) return out;
  if (ahead < Math.cos((135 * Math.PI) / 180)) out.behind = true;
  else if (Math.cos(s.yaw) * (f.x - s.x) - Math.sin(s.yaw) * (f.z - s.z) > 0) out.right = true;
  else out.left = true;
  return out;
}
