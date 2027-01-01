/**
 * The Matron. She is blind: her whole knowledge of the player is `noise` and touch. In the wards she cannot be killed. In
 * the theatre she can be hurt only while `open` (a lamp has caught her, or she has run into a wall). Pure.
 */
import type { Vec2 } from '../../core/collision';
import { yawTo } from '../../core/combat/bug';
import type { Noise } from './noise';
import type { Blow } from './orderly';
import { LESSON, MATRON, SCARES } from './ward.config';
import { ahead, dist, follow, turnTo, wrap, type Ground, type Walker } from './walker';

export type MatronState = 'patrol' | 'hunt' | 'listen' | 'windup' | 'strike' | 'recover' | 'stagger' | 'scream' | 'aim' | 'charge' | 'open' | 'break' | 'flinch' | 'flee' | 'stand' | 'approach' | 'lean' | 'dead';
export interface Matron extends Walker {
  boss: boolean;
  phase: 1 | 2 | 3;
  health: number;
  state: MatronState;
  t: number;
  /** Seconds left in which brushing against her is forgiven, as she goes. Noise never is. */
  spare: number;
  /** Seconds the present opening, or standing still, lasts. */
  openFor: number;
  heardAt: Vec2 | null;
  /** Seconds since she last heard anything. */
  quiet: number;
  route: readonly Vec2[];
  leg: number;
  struck: boolean;
  attacks: number;
  /** Seconds until the next scream. */
  scream: number;
  /** The ring crossing the floor, by its radius, from where she stood. */
  ring: (Vec2 & { r: number; hit: boolean }) | null;
}
export type MatronEvent = 'heard' | 'windup' | 'strike' | 'scream' | 'aim' | 'charge' | 'crash' | 'open' | 'flinch' | 'hurt' | 'glance' | 'phase' | 'died';
export interface MatronSenses { player: Vec2; clear: boolean; noise: Noise | null }

export const newMatron = (at: Vec2, route: readonly Vec2[], boss: boolean): Matron => ({
  x: at.x, z: at.z, yaw: Math.PI, path: [], goal: null, replan: 0, boss, phase: 1, health: MATRON.health, state: boss ? 'listen' : 'patrol', t: 0, openFor: 0, spare: 0,
  heardAt: null, quiet: 99, route, leg: 0, struck: false, attacks: 0, scream: MATRON.scream.every / 2, ring: null,
});
/** Health at which each phase ends: 600, 300, 0. */
export const floorOf = (phase: 1 | 2 | 3) => (MATRON.health * (MATRON.phases - phase)) / MATRON.phases;

export function stepMatron(from: Matron, s: MatronSenses, dt: number, ground: Ground): { matron: Matron; events: MatronEvent[]; blow: Blow | null } {
  let m: Matron = { ...from, t: from.t + dt, quiet: from.quiet + dt, spare: Math.max(0, from.spare - dt) };
  const events: MatronEvent[] = [];
  let blow: Blow | null = null;
  const enter = (state: MatronState) => { m = { ...m, state, t: 0, path: [], goal: null }; };
  const go = (to: Vec2, speed: number, near?: number) => {
    const r = follow(m, to, speed, MATRON.turn, MATRON.radius, dt, ground, near);
    m = { ...m, ...r.walker };
    return r.arrived;
  };
  if (m.state === 'dead') return { matron: m, events, blow };

  // The ring goes on whatever she does next. A pillar or wall between stops it; so does a dodge, judged by the caller.
  if (m.ring) {
    const r = m.ring.r + MATRON.scream.speed * dt;
    const d = dist(m.ring, s.player);
    let hit = m.ring.hit;
    if (!hit && d <= r && d >= m.ring.r - MATRON.scream.width) {
      hit = true;
      if (s.clear) blow = { damage: MATRON.scream.damage, attack: `matron-ring:${m.attacks}` };
    }
    m.ring = r > MATRON.scream.range ? null : { ...m.ring, r, hit };
  }

  const near = dist(m, s.player);
  const close = m.state === 'approach' || m.state === 'lean';
  const free = m.state === 'patrol' || m.state === 'hunt' || m.state === 'listen' || close;
  const wild = m.boss && m.phase === 3;
  if (free && !wild) {
    if (s.noise) {
      if (m.state !== 'hunt') events.push('heard');
      m.heardAt = { x: s.noise.x, z: s.noise.z };
      m.quiet = 0;
      if (m.state !== 'hunt') enter('hunt');
    }
    // Touching her, or being within reach of where she is while still making noise.
    if (s.clear && ((near <= MATRON.touch && !close && m.spare <= 0) || (near <= MATRON.reach * 0.85 && m.quiet < 0.6))) {
      enter('windup');
      events.push('windup');
    } else if (m.boss && m.phase === 2) {
      m.scream -= dt;
      if (m.scream <= 0) {
        enter('scream');
        m.scream = MATRON.scream.every;
        events.push('scream');
      }
    }
  } else if (free && wild) {
    enter('aim');
    events.push('aim');
  }

  switch (m.state) {
    case 'patrol':
      if (go(m.route[m.leg], MATRON.walk)) {
        const leg = (m.leg + 1) % m.route.length;
        enter('listen');
        m.leg = leg;
      }
      break;
    case 'hunt':
      if (!m.heardAt || m.quiet > MATRON.memory || go(m.heardAt, MATRON.hunt, 0.6)) enter('listen');
      break;
    case 'listen':
      m.yaw += Math.sin(m.t * 1.3) * 0.7 * dt;
      if (m.t >= MATRON.search) enter('patrol');
      break;
    case 'windup':
      m.yaw = turnTo(m.yaw, yawTo(m, s.player), MATRON.turn * 0.35, dt);
      if (m.t >= MATRON.windup) {
        enter('strike');
        m = { ...m, struck: false, attacks: m.attacks + 1 };
      }
      break;
    case 'strike':
      if (!m.struck) {
        m.struck = true;
        events.push('strike');
        if (s.clear && near <= MATRON.reach && Math.abs(wrap(yawTo(m, s.player) - m.yaw)) < 1) blow = { damage: MATRON.damage, attack: `matron:${m.attacks}` };
      }
      if (m.t >= MATRON.strike) enter('recover');
      break;
    case 'recover':
      if (m.t >= MATRON.recover) enter('listen');
      break;
    case 'stagger':
      if (m.t >= 1) enter(m.heardAt ? 'hunt' : 'listen');
      break;
    case 'scream':
      if (m.t >= MATRON.scream.windup) {
        m.attacks += 1;
        m.ring = { x: m.x, z: m.z, r: 0, hit: false };
        enter('recover');
      }
      break;
    case 'aim':
      // She stops turning a third of a second before she goes: that is the moment to step aside.
      if (m.t < MATRON.charge.aim - 0.35) m.yaw = turnTo(m.yaw, yawTo(m, s.player), 5, dt);
      if (m.t >= MATRON.charge.aim) {
        enter('charge');
        m = { ...m, struck: false, attacks: m.attacks + 1 };
        events.push('charge');
      }
      break;
    case 'charge': {
      const f = ahead(m.yaw);
      const d = MATRON.wild * dt;
      const at = ground.move(m, { x: f.x * d, z: f.z * d }, MATRON.radius);
      const went = dist(at, m);
      m = { ...m, x: at.x, z: at.z };
      if (!m.struck && s.clear && dist(m, s.player) <= MATRON.radius + 0.7) {
        m.struck = true;
        blow = { damage: MATRON.charge.damage, attack: `matron:${m.attacks}` };
      }
      if (d > 0 && went < d * 0.5) {
        enter('open');
        m.openFor = MATRON.crashed;
        events.push('crash', 'open');
      } else if (m.t >= MATRON.charge.seconds) enter('recover');
      break;
    }
    case 'open':
      if (m.t >= m.openFor) enter('listen');
      break;
    case 'break':
      if (m.t >= MATRON.phaseBreak) enter('listen');
      break;
    case 'flinch':
      if (m.t >= LESSON.flinch) enter('flee');
      break;
    case 'stand':
      m.yaw = turnTo(m.yaw, yawTo(m, s.player), 1.2, dt);
      if (m.t >= m.openFor) {
        enter('patrol');
        m.spare = SCARES.lean.spare;
      }
      break;
    case 'approach':
      if (!m.heardAt || m.t > 14) enter('patrol');
      else if (dist(m, m.heardAt) <= SCARES.lean.stop || go(m.heardAt, SCARES.lean.walk, SCARES.lean.stop)) enter('lean');
      break;
    case 'lean':
      if (m.heardAt) m.yaw = turnTo(m.yaw, yawTo(m, m.heardAt), 2, dt);
      if (m.t >= SCARES.lean.seconds) {
        // She goes the way that does not lead over him.
        const him = m.heardAt ?? s.player;
        const away = m.route.map((p) => ((p.x - m.x) * (m.x - him.x) + (p.z - m.z) * (m.z - him.z)) / (dist(p, m) || 1));
        m.leg = away.indexOf(Math.max(...away));
        enter('patrol');
        m.spare = SCARES.lean.spare;
      }
      break;
    case 'flee':
      if (go(LESSON.away, MATRON.hunt) || m.t > 12) enter('listen');
      break;
  }
  return { matron: m, events, blow };
}

/** A theatre lamp has come on over her. Only a boss she can be hurt as, and not while she is already open or changing. */
export function lightMatron(m: Matron): { matron: Matron; events: MatronEvent[] } {
  if (!m.boss || m.phase === 3 || m.state === 'open' || m.state === 'break' || m.state === 'dead') return { matron: m, events: [] };
  return { matron: { ...m, state: 'open', t: 0, openFor: MATRON.stunned, path: [], goal: null }, events: ['open'] };
}

/** The five lights, all at once: whatever she is doing, in any phase, she reels from it and can be hurt. */
export const reelMatron = (m: Matron): Matron =>
  m.state === 'dead' || m.state === 'break' || m.state === 'open' ? { ...m, ring: null } : { ...m, state: 'open', t: 0, openFor: MATRON.stunned, ring: null, path: [], goal: null };

/** The same light in the wards: it cannot kill her there, but she cowers from it and then goes, whatever she hears. */
export const scareMatron = (m: Matron): Matron => ({ ...m, state: 'flinch', t: 0, openFor: LESSON.flinch, heardAt: null, path: [], goal: null });

/** A blow or a bullet. One phase's health cannot spill into the next, so no weapon skips a phase. */
export function hurtMatron(m: Matron, damage: number, heavy: boolean, from: Vec2): { matron: Matron; events: MatronEvent[] } {
  if (m.state === 'dead' || m.state === 'break' || damage <= 0) return { matron: m, events: [] };
  // Cowering from the lamp in the wards she feels a blow, as she will in the theatre; it takes nothing from her yet.
  if (m.state === 'flinch') return { matron: m, events: ['hurt'] };
  if (!m.boss || m.state !== 'open') {
    const told = { ...m, heardAt: { x: from.x, z: from.z }, quiet: 0 };
    const stops = heavy && !m.boss && (m.state === 'patrol' || m.state === 'hunt' || m.state === 'listen');
    if (m.state === 'stand' || m.state === 'approach' || m.state === 'lean') return { matron: { ...told, state: 'hunt', t: 0, path: [], goal: null }, events: ['glance'] };
    return { matron: stops ? { ...told, state: 'stagger', t: 0, path: [], goal: null } : told, events: ['glance'] };
  }
  const floor = floorOf(m.phase);
  const health = Math.max(floor, m.health - damage);
  if (health > floor) return { matron: { ...m, health }, events: ['hurt'] };
  if (m.phase === 3) return { matron: { ...m, health: 0, state: 'dead', t: 0, ring: null }, events: ['hurt', 'died'] };
  return { matron: { ...m, health, phase: (m.phase + 1) as 2 | 3, state: 'break', t: 0, scream: 3, path: [], goal: null }, events: ['hurt', 'phase'] };
}
