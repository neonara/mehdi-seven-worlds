/**
 * Sparks thrown where the pipe meets the Watcher: a short burst that flies out, falls and is gone
 * in under half a second. Pure: the component only draws what is here. Used for blows only; there
 * are no ambient particles in the village.
 */
import { SPARKS } from '../../core/combat/config';

export type SparkKind = keyof typeof SPARKS.count;

export interface Sparks {
  /** x, y, z per spark. */
  pos: Float32Array;
  vel: Float32Array;
  /** Seconds left, and the life it started with. */
  left: Float32Array;
  life: Float32Array;
  /** What each is made of (index into the colours in ImpactSparks.tsx): 0 is the warm spark of metal. */
  tint: Uint8Array;
  /** Where the next one goes. */
  next: number;
  live: number;
}

export function newSparks(size: number = SPARKS.pool): Sparks {
  return {
    pos: new Float32Array(size * 3),
    vel: new Float32Array(size * 3),
    left: new Float32Array(size),
    life: new Float32Array(size),
    tint: new Uint8Array(size),
    next: 0,
    live: 0,
  };
}

/**
 * Throws a burst from `at`, mostly back towards the player (`toward` is a unit vector on the floor
 * plane) in a cone, so it reads from the player's eye. `still` thins it for people who ask for less motion.
 */
export function burst(
  s: Sparks,
  kind: SparkKind,
  at: { x: number; y: number; z: number },
  toward: { x: number; z: number },
  still = false,
  random: () => number = Math.random,
  tint = 0,
) {
  const size = s.left.length;
  const count = Math.max(1, Math.round(SPARKS.count[kind] * (still ? SPARKS.stillShare : 1)));
  const heat = kind === 'finish' || kind === 'break' ? 1.25 : kind === 'heavy' ? 1.1 : 1;
  for (let n = 0; n < count; n++) {
    const i = s.next;
    s.next = (s.next + 1) % size;
    // A cone around the way back to the player, widened sideways and up.
    const spread = (random() - 0.5) * 2.2;
    const side = Math.atan2(toward.x, toward.z) + spread;
    const out = (SPARKS.speed.min + random() * (SPARKS.speed.max - SPARKS.speed.min)) * heat;
    const lift = (random() * 0.9 - 0.1) * out;
    s.pos.set([at.x, at.y, at.z], i * 3);
    s.vel.set([Math.sin(side) * out * 0.8, lift + 1, Math.cos(side) * out * 0.8], i * 3);
    const life = SPARKS.life.min + random() * (SPARKS.life.max - SPARKS.life.min);
    s.left[i] = life;
    s.life[i] = life;
    s.tint[i] = tint;
  }
  s.live = countLive(s);
}

/** Moves every live spark on by `dt` seconds. Returns how many are still alive. */
export function stepSparks(s: Sparks, dt: number) {
  let live = 0;
  for (let i = 0; i < s.left.length; i++) {
    if (s.left[i] <= 0) continue;
    s.left[i] -= dt;
    if (s.left[i] <= 0) {
      s.left[i] = 0;
      continue;
    }
    live++;
    s.vel[i * 3 + 1] -= SPARKS.gravity * dt;
    s.pos[i * 3] += s.vel[i * 3] * dt;
    s.pos[i * 3 + 1] = Math.max(0, s.pos[i * 3 + 1] + s.vel[i * 3 + 1] * dt);
    s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
  }
  s.live = live;
  return live;
}

/** 1 when new, 0 when gone: how bright a spark still is. */
export function glow(s: Sparks, i: number) {
  return s.life[i] > 0 ? Math.max(0, s.left[i] / s.life[i]) : 0;
}

function countLive(s: Sparks) {
  let n = 0;
  for (let i = 0; i < s.left.length; i++) if (s.left[i] > 0) n++;
  return n;
}
