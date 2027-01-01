/** The crossing as geometry and time: pure, no React or three. Numbers are in boat.config.ts. */
import { BOAT, COURSE } from './boat.config';

export interface Pose {
  x: number;
  z: number;
  /** The way the bow points: 0 is -Z, as for the player. */
  yaw: number;
}

const STEPS = 24;
/** The course as a smooth line through its points, with the distance run at each. */
const LINE = (() => {
  const p = [COURSE[0], ...COURSE, COURSE[COURSE.length - 1]];
  const out: { x: number; z: number; run: number }[] = [];
  const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < COURSE.length - 1; i++)
    for (let k = i ? 1 : 0; k <= STEPS; k++) {
      const [a, b, c, d] = p.slice(i, i + 4);
      const at = { x: curve(a.x, b.x, c.x, d.x, k / STEPS), z: curve(a.z, b.z, c.z, d.z, k / STEPS) };
      const last = out[out.length - 1];
      out.push({ ...at, run: last ? last.run + Math.hypot(at.x - last.x, at.z - last.z) : 0 });
    }
  return out;
})();
export const DISTANCE = LINE[LINE.length - 1].run;

const pointAt = (run: number) => {
  const d = Math.max(0, Math.min(DISTANCE, run));
  const i = Math.max(1, LINE.findIndex((p) => p.run >= d));
  const [a, b] = [LINE[i - 1], LINE[i]];
  const k = (d - a.run) / (b.run - a.run || 1);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
};

/** `run` metres along. The bow points along a boat's half length of the way, so it swings and never twitches. */
export function poseAt(run: number): Pose {
  const d = Math.max(0, Math.min(DISTANCE, run));
  const [back, on] = [pointAt(d - 2), pointAt(d + 2)];
  return { ...pointAt(d), yaw: Math.atan2(-(on.x - back.x), -(on.z - back.z)) };
}

/** Metres run after `t` seconds: it gathers way, holds it, and loses it again. */
export function runAt(t: number): number {
  const u = Math.max(0, Math.min(1, t / BOAT.cross));
  const e = BOAT.ease;
  const top = 1 / (1 - e);
  const part = u < e ? (top * u * u) / (2 * e) : u > 1 - e ? 1 - (top * (1 - u) ** 2) / (2 * e) : top * (u - e / 2);
  return DISTANCE * part;
}

/** A point of the boat (`x` to starboard, `z` toward the stern) in the world. */
export const aboard = (p: Pose, x: number, z: number) => ({ x: p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw), z: p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw) });
