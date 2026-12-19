/**
 * A bug's mind: when it notices, chases, warns, strikes and recovers, and how much each hit costs it. Pure: it does
 * not move anything itself (the caller passes in how to move), play anything or know about the player's health.
 */
import { BUGS } from './config';

export type BugKind = keyof typeof BUGS;
export type BugState = 'idle' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'dead';

export interface Bug {
  kind: BugKind;
  id: string;
  x: number;
  z: number;
  /** Radians, three.js yaw: 0 faces -Z. */
  yaw: number;
  health: number;
  state: BugState;
  /** Seconds in the current state. */
  t: number;
  /** The strike of this attack has already been judged. */
  struck: boolean;
  /** Counts attacks, so a dodge of each scores once. */
  attacks: number;
}

export type BugEvent = 'noticed' | 'windup' | 'strike' | 'hurt' | 'died';

export const newBug = (kind: BugKind, id: string, x: number, z: number, yaw = 0): Bug => ({
  kind,
  id,
  x,
  z,
  yaw,
  health: BUGS[kind].health,
  state: 'idle',
  t: 0,
  struck: false,
  attacks: 0,
});

const TAU = Math.PI * 2;
const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
/** The yaw that faces from `a` to `b`. */
export const yawTo = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.atan2(-(b.x - a.x), -(b.z - a.z));

function turnTowards(yaw: number, want: number, rate: number, dt: number) {
  const d = wrap(want - yaw);
  return yaw + Math.max(-rate * dt, Math.min(rate * dt, d));
}

export interface Senses {
  player: { x: number; z: number };
  /** A clear line to the player (no wall between). */
  sees: boolean;
}

export interface BugStep {
  bug: Bug;
  events: BugEvent[];
  /** Set during the strike frame: the blow to land, if the player is in reach. */
  blow: { damage: number; attack: string } | null;
}

/** Moves it: from where it is by this much, returning where it ends up (the caller keeps it out of walls). */
export type Mover = (from: { x: number; z: number }, delta: { x: number; z: number }, radius: number) => { x: number; z: number };

const forward = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

export function stepBug(bug: Bug, senses: Senses, dt: number, move: Mover): BugStep {
  const spec = BUGS[bug.kind];
  const events: BugEvent[] = [];
  let { x, z, yaw, state, t, struck, attacks } = bug;
  t += dt;
  const dx = senses.player.x - x;
  const dz = senses.player.z - z;
  const distance = Math.hypot(dx, dz);
  const toPlayer = yawTo({ x, z }, senses.player);
  let blow: BugStep['blow'] = null;

  const enter = (next: BugState) => {
    state = next;
    t = 0;
  };
  const walk = (speed: number, heading: number) => {
    const f = forward(heading);
    const at = move({ x, z }, { x: f.x * speed * dt, z: f.z * speed * dt }, spec.radius);
    x = at.x;
    z = at.z;
  };

  switch (state) {
    case 'idle':
      if (senses.sees && distance <= spec.sight) {
        events.push('noticed');
        enter('chase');
      }
      break;
    case 'chase':
      yaw = turnTowards(yaw, toPlayer, spec.turn, dt);
      if (distance <= spec.reach * 0.85) {
        enter('windup');
        events.push('windup');
      } else walk(spec.speed, yaw);
      break;
    case 'windup':
      // It keeps half an eye on you, but is committed: a short step aside beats it.
      yaw = turnTowards(yaw, toPlayer, spec.turn * 0.25, dt);
      if (t >= spec.windup) {
        enter('strike');
        struck = false;
        attacks += 1;
      }
      break;
    case 'strike':
      if (!struck) {
        struck = true;
        events.push('strike');
        if (distance <= spec.reach + 0.25) blow = { damage: spec.damage, attack: `${bug.id}:${attacks}` };
      }
      walk(spec.lunge * (1 - t / spec.strike), yaw);
      if (t >= spec.strike) enter('recover');
      break;
    case 'recover':
      if (t >= spec.recover) enter(senses.sees || distance < spec.sight ? 'chase' : 'idle');
      break;
    case 'hurt':
      if (t >= spec.stagger) enter('chase');
      break;
    case 'dead':
      break;
  }
  return { bug: { ...bug, x, z, yaw, state, t, struck, attacks }, events, blow };
}

/** Where a hit lands, for armour: from the front arc, on the exposed belly, or on the side and back. */
export function partHit(bug: Bug, from: { x: number; z: number }): 'belly' | 'front' | 'side' {
  const armour = BUGS[bug.kind].armour;
  if (!armour) return 'side';
  if (bug.state === 'windup' || bug.state === 'recover') return 'belly';
  const off = Math.abs(wrap(yawTo(bug, from) - bug.yaw));
  return off <= armour.arc ? 'front' : 'side';
}

export interface Damage {
  bug: Bug;
  /** Health it actually lost. */
  taken: number;
  part: 'belly' | 'front' | 'side';
  events: BugEvent[];
}

/** A hit of `damage` from `from`. A dead bug takes nothing: nothing can be killed twice. */
export function damageBug(bug: Bug, damage: number, from: { x: number; z: number }): Damage {
  const part = partHit(bug, from);
  if (bug.state === 'dead' || damage <= 0) return { bug, taken: 0, part, events: [] };
  const armour = BUGS[bug.kind].armour;
  const scale = !armour ? 1 : part === 'belly' ? armour.exposed : part === 'front' ? armour.front : 1;
  const taken = Math.min(bug.health, damage * scale);
  const health = bug.health - taken;
  if (health <= 0) return { bug: { ...bug, health: 0, state: 'dead', t: 0 }, taken, part, events: ['hurt', 'died'] };
  const spec = BUGS[bug.kind];
  // A hit wakes it. A crawler is stopped by one (unless it is mid-strike); a large one only flinches.
  const stagger = spec.stagger > 0 && bug.state !== 'strike' && bug.state !== 'windup';
  const next: BugState = stagger ? 'hurt' : bug.state === 'idle' ? 'chase' : bug.state;
  return { bug: { ...bug, health, state: next, t: next === bug.state ? bug.t : 0 }, taken, part, events: ['hurt'] };
}
