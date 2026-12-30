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
  /**
   * A swing that is at its mark, or within `MELEE.window` after it, and has not yet landed. The caller says
   * whether it met something (`landBlow`); if not, it is asked again next frame until the window closes. Every
   * swing is asked about at least once, even when one slow frame passes over the whole window.
   */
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
    const before = swing.time;
    swing = { ...swing, time: before + dt };
    const { seconds, contact: mark } = MELEE[swing.kind];
    if (!swing.landed && swing.time >= mark) {
      // The frame that reaches the mark always counts, however long it was: a slow one may jump the whole window.
      if (before < mark || swing.time <= mark + MELEE.window + 1e-9) contact = swing.kind;
      else swing.landed = true;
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

/** The swing in hand has met something: it is not asked about again. */
export function landBlow(melee: Melee): Melee {
  return melee.swing ? { ...melee, swing: { ...melee.swing, landed: true } } : melee;
}

/**
 * Whether any of a body of `radius` round `at` is close enough, and near enough to
 * straight ahead. `yaw` 0 faces -Z.
 */
export function inSwing(
  from: { x: number; z: number; yaw: number },
  at: { x: number; z: number },
  kind: SwingKind,
  radius = 0,
) {
  const dx = at.x - from.x;
  const dz = at.z - from.z;
  const distance = Math.hypot(dx, dz);
  // Standing inside it: it is in the way whichever way the swing goes.
  if (radius > 0 && distance <= radius) return true;
  const facing = (-Math.sin(from.yaw) * dx - Math.cos(from.yaw) * dz) / (distance || 1);
  // Its near edge, and how far to either side of its centre it spreads as seen from here.
  const spread = radius > 0 ? Math.asin(Math.min(1, radius / distance)) : 0;
  return (
    distance - radius <= MELEE[kind].range &&
    Math.acos(Math.max(-1, Math.min(1, facing))) <= MELEE[kind].halfAngle + spread
  );
}
