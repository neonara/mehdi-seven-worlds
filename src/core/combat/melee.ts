/** One swing of a hand weapon: when it lands, what it can reach. Pure. */
import { MELEE } from './config';

export type SwingKind = 'light' | 'heavy';

export interface Melee {
  swing: { kind: SwingKind; time: number; landed: boolean } | null;
  /** The next one, asked for before this one had finished. */
  queued: SwingKind | null;
}

export const newMelee = (): Melee => ({ swing: null, queued: null });

export interface MeleeStep {
  melee: Melee;
  /** A swing that begins now. */
  started: SwingKind | null;
  /** A swing that reaches its mark now. */
  contact: SwingKind | null;
}

/**
 * Advances by `dt`. `asked` is a press since the last step; `pay` takes the
 * effort and says whether there was enough.
 */
export function stepMelee(melee: Melee, dt: number, asked: SwingKind | null, pay: (cost: number) => boolean): MeleeStep {
  let { swing, queued } = melee;
  let started: SwingKind | null = null;
  let contact: SwingKind | null = null;
  if (swing) {
    swing = { ...swing, time: swing.time + dt };
    const { seconds, contact: mark } = MELEE[swing.kind];
    if (!swing.landed && swing.time >= mark) {
      swing.landed = true;
      contact = swing.kind;
    }
    if (asked && seconds - swing.time <= MELEE.buffer) queued = asked;
    if (swing.time >= seconds) swing = null;
  }
  const next = swing ? null : (queued ?? asked);
  if (next) {
    queued = null;
    if (pay(MELEE[next].stamina)) {
      swing = { kind: next, time: 0, landed: false };
      started = next;
    }
  }
  return { melee: { swing, queued }, started, contact };
}

/** Whether `at` is close enough, and near enough to straight ahead. `yaw` 0 faces -Z. */
export function inSwing(from: { x: number; z: number; yaw: number }, at: { x: number; z: number }, kind: SwingKind) {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const distance = Math.hypot(dx, dz);
  const facing = (-Math.sin(from.yaw) * dx - Math.cos(from.yaw) * dz) / (distance || 1);
  return distance <= MELEE[kind].range && Math.acos(Math.max(-1, Math.min(1, facing))) <= MELEE[kind].halfAngle;
}
