/** An orderly's mind: an empty uniform that walks a round, sees, hears, chases, swings and searches. Pure. */
import type { Vec2 } from '../../core/collision';
import { yawTo } from '../../core/combat/bug';
import type { Noise } from './noise';
import { ORDERLY } from './ward.config';
import { dist, follow, turnTo, wrap, type Ground, type Walker } from './walker';

export type OrderlyState = 'patrol' | 'investigate' | 'chase' | 'windup' | 'strike' | 'recover' | 'stagger' | 'search' | 'dead';
export interface Orderly extends Walker {
  id: string;
  route: readonly Vec2[];
  leg: number;
  health: number;
  state: OrderlyState;
  t: number;
  /** Seconds the player has been in view: it takes a moment to be sure. */
  sure: number;
  /** Seconds since it last saw them. */
  lost: number;
  /** Where it thinks they are. */
  last: Vec2 | null;
  struck: boolean;
  attacks: number;
}
export type StaffEvent = 'noticed' | 'heard' | 'windup' | 'strike' | 'hurt' | 'died';
export interface Eyes { player: Vec2; clear: boolean; torch: boolean; crouched: boolean; noise: Noise | null }
export interface Blow { damage: number; attack: string }
export interface OrderlyStep { orderly: Orderly; events: StaffEvent[]; blow: Blow | null }

export const newOrderly = (id: string, route: readonly Vec2[]): Orderly => ({
  id, route, leg: route.length > 1 ? 1 : 0, x: route[0].x, z: route[0].z, yaw: route[1] ? yawTo(route[0], route[1]) : 0,
  path: [], goal: null, replan: 0, health: ORDERLY.health, state: 'patrol', t: 0, sure: 0, lost: 0, last: null, struck: false, attacks: 0,
});

export function sees(o: Vec2 & { yaw: number }, e: Eyes): boolean {
  if (!e.clear) return false;
  const d = dist(o, e.player);
  const range = e.torch ? ORDERLY.sight.lit : e.crouched ? ORDERLY.sight.crouched : ORDERLY.sight.dark;
  return d <= range && (d < 1 || Math.abs(wrap(yawTo(o, e.player) - o.yaw)) <= ORDERLY.sight.arc);
}

export function stepOrderly(from: Orderly, e: Eyes, dt: number, ground: Ground): OrderlyStep {
  let o: Orderly = { ...from, t: from.t + dt };
  const events: StaffEvent[] = [];
  let blow: Blow | null = null;
  const enter = (state: OrderlyState) => { o = { ...o, state, t: 0, path: [], goal: null }; };
  const go = (to: Vec2, speed: number, near?: number) => {
    const r = follow(o, to, speed, ORDERLY.turn, ORDERLY.radius, dt, ground, near);
    o = { ...o, ...r.walker };
    return r.arrived;
  };
  if (o.state === 'dead') return { orderly: o, events, blow };
  const seen = sees(o, e);
  const calm = o.state === 'patrol' || o.state === 'investigate' || o.state === 'search';
  o.sure = seen ? Math.min(1, o.sure + dt) : Math.max(0, o.sure - dt * 0.5);
  o.lost = seen ? 0 : o.lost + dt;
  if (seen) o.last = { x: e.player.x, z: e.player.z };
  if (calm && o.sure >= ORDERLY.notice) {
    enter('chase');
    events.push('noticed');
  } else if (calm && !seen && e.noise) {
    if (o.state !== 'investigate') events.push('heard');
    const moved = !o.last || dist(o.last, e.noise) > 1;
    o.last = { x: e.noise.x, z: e.noise.z };
    if (o.state !== 'investigate') enter('investigate');
    else if (moved) o.goal = null;
  }
  switch (o.state) {
    case 'patrol':
      if (go(o.route[o.leg], ORDERLY.walk)) {
        // `t` counts from when it got there: it stands a moment, then turns back.
        if (o.t > 1000) o.t = 0;
        o.sure = Math.max(0, o.sure);
        o = { ...o, state: 'search', t: ORDERLY.search - ORDERLY.pause, leg: (o.leg + 1) % o.route.length };
      }
      break;
    case 'investigate':
      if (!o.last || go(o.last, ORDERLY.walk * 1.5, 0.9)) enter('search');
      break;
    case 'search':
      o.yaw += Math.sin(o.t * 1.6) * 0.9 * dt;
      if (o.t >= ORDERLY.search) enter('patrol');
      break;
    case 'chase':
      if (e.noise && !seen) o.last = { x: e.noise.x, z: e.noise.z };
      if (seen && dist(o, e.player) <= ORDERLY.reach * 0.85) {
        enter('windup');
        events.push('windup');
      } else if (!o.last || (go(o.last, ORDERLY.run, 0.6) && !seen) || o.lost > ORDERLY.giveUp) enter('search');
      break;
    case 'windup':
      o.yaw = turnTo(o.yaw, yawTo(o, e.player), ORDERLY.turn * 0.3, dt);
      if (o.t >= ORDERLY.windup) {
        enter('strike');
        o = { ...o, struck: false, attacks: o.attacks + 1 };
      }
      break;
    case 'strike':
      if (!o.struck) {
        o.struck = true;
        events.push('strike');
        // In reach, in front, and with nothing between: never through a wall.
        const facing = Math.abs(wrap(yawTo(o, e.player) - o.yaw)) < 0.9;
        if (e.clear && facing && dist(o, e.player) <= ORDERLY.reach) blow = { damage: ORDERLY.damage, attack: `${o.id}:${o.attacks}` };
      }
      if (o.t >= ORDERLY.strike) enter('recover');
      break;
    case 'recover':
      if (o.t >= ORDERLY.recover) enter('chase');
      break;
    case 'stagger':
      if (o.t >= ORDERLY.stagger) enter('chase');
      break;
  }
  return { orderly: o, events, blow };
}

export function hurtOrderly(o: Orderly, damage: number, from: Vec2): { orderly: Orderly; events: StaffEvent[] } {
  if (o.state === 'dead' || damage <= 0) return { orderly: o, events: [] };
  const health = Math.max(0, o.health - damage);
  const last = { x: from.x, z: from.z };
  const base = { ...o, health, last, lost: 0, path: [], goal: null, t: 0 };
  if (health === 0) return { orderly: { ...base, state: 'dead' }, events: ['hurt', 'died'] };
  return { orderly: { ...base, state: 'stagger' }, events: ['hurt'] };
}
