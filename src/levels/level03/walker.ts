/** Turning, walking and following a route: what the orderlies and the Matron share. Pure; routes come from the caller. */
import type { Vec2 } from '../../core/collision';
import { yawTo, type Mover } from '../../core/combat/bug';

const TAU = Math.PI * 2;
export const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
export const ahead = (yaw: number): Vec2 => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const turnTo = (yaw: number, want: number, rate: number, dt: number) => yaw + Math.max(-rate * dt, Math.min(rate * dt, wrap(want - yaw)));

export interface Walker extends Vec2 {
  yaw: number;
  path: readonly Vec2[];
  /** Where `path` leads, so a new route is asked for only when the goal moves. */
  goal: Vec2 | null;
  /** Seconds until a new route may be asked for. */
  replan: number;
}

export interface Ground { move: Mover; path: (from: Vec2, to: Vec2) => Vec2[] | null }

/** Goes toward `to` by the route. `arrived` once within `near`, or when there is no way there. */
export function follow(w: Walker, to: Vec2, speed: number, turn: number, radius: number, dt: number, ground: Ground, near = 0.5): { walker: Walker; arrived: boolean } {
  if (dist(w, to) <= near) return { walker: { ...w, path: [], goal: null }, arrived: true };
  let { path, goal, replan } = w;
  replan = Math.max(0, replan - dt);
  if (!goal || (replan === 0 && dist(goal, to) > 0.4)) {
    path = ground.path(w, to) ?? [];
    goal = { x: to.x, z: to.z };
    replan = 0.3;
    if (!path.length) return { walker: { ...w, path, goal: null, replan }, arrived: true };
  }
  while (path.length > 1 && dist(w, path[0]) < 0.35) path = path.slice(1);
  if (!path.length || (path.length === 1 && dist(w, path[0]) < 0.2)) return { walker: { ...w, path: [], goal: null, replan }, arrived: true };
  const want = yawTo(w, path[0]);
  const yaw = turnTo(w.yaw, want, turn, dt);
  // It slows to turn, so it never skates sideways or orbits a corner.
  const pace = speed * Math.max(0.15, Math.cos(wrap(want - yaw)));
  const d = Math.min(pace * dt, dist(w, path[0]));
  const dir = { x: (path[0].x - w.x) / (dist(w, path[0]) || 1), z: (path[0].z - w.z) / (dist(w, path[0]) || 1) };
  const at = ground.move(w, { x: dir.x * d, z: dir.z * d }, radius);
  // Something in the way it did not know about: ask again.
  if (dist(at, w) < d * 0.2 && replan === 0) goal = null;
  return { walker: { x: at.x, z: at.z, yaw, path, goal, replan }, arrived: false };
}
