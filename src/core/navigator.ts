/**
 * What an enemy asks for a route. It uses the grid, and falls back to a graph of
 * hand-placed waypoints when the grid finds nothing or is too slow on this device.
 */
import type { Bounds, Collider, Vec2 } from './collision';
import { buildNavGrid, findPath, isClear, smoothPath, type NavGrid } from './navgrid';

/** Average grid query, in ms, above which the grid is given up on. */
export const QUERY_BUDGET_MS = 8;
export const BUILD_BUDGET_MS = 500;
const SAMPLE = 8;

export type NavMode = 'grid' | 'waypoints';

export interface NavigatorOptions {
  bounds: Bounds;
  radius: number;
  waypoints: readonly Vec2[];
  colliders: readonly Collider[];
  /** Milliseconds. Injected so the fallback can be tested. */
  now?: () => number;
}

export interface Navigator {
  readonly mode: NavMode;
  readonly stats: { buildMs: number; queries: number; worstMs: number };
  /** Call when something starts or stops blocking the way. */
  setColliders(colliders: readonly Collider[]): void;
  clear(a: Vec2, b: Vec2): boolean;
  path(from: Vec2, to: Vec2): Vec2[] | null;
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Shortest route through the waypoints that can see each other. */
export function waypointPath(
  from: Vec2,
  to: Vec2,
  waypoints: readonly Vec2[],
  clear: (a: Vec2, b: Vec2) => boolean,
): Vec2[] | null {
  if (clear(from, to)) return [to];
  const nodes = [from, ...waypoints, to];
  const goal = nodes.length - 1;
  const best = nodes.map(() => Infinity);
  const parent = nodes.map(() => -1);
  const done = nodes.map(() => false);
  best[0] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && best[i] < Infinity && (at < 0 || best[i] < best[at])) at = i;
    if (at < 0) return null;
    if (at === goal) break;
    done[at] = true;
    for (let i = 1; i < nodes.length; i++) {
      if (done[i]) continue;
      const cost = best[at] + distance(nodes[at], nodes[i]);
      if (cost < best[i] && clear(nodes[at], nodes[i])) [best[i], parent[i]] = [cost, at];
    }
  }
  const route: Vec2[] = [];
  for (let i = goal; i >= 0; i = parent[i]) route.push(nodes[i]);
  return smoothPath(route.reverse(), clear).slice(1);
}

export function createNavigator({ bounds, radius, waypoints, colliders, now = () => performance.now() }: NavigatorOptions): Navigator {
  let mode: NavMode = 'grid';
  let grid: NavGrid;
  let current = colliders;
  const recent: number[] = [];
  const stats = { buildMs: 0, queries: 0, worstMs: 0 };

  const build = () => {
    const start = now();
    grid = buildNavGrid(current, bounds, radius);
    stats.buildMs = now() - start;
    if (stats.buildMs > BUILD_BUDGET_MS) mode = 'waypoints';
  };
  build();

  const clear = (a: Vec2, b: Vec2) => isClear(a, b, radius, current, bounds);

  return {
    get mode() {
      return mode;
    },
    stats,
    setColliders(next) {
      current = next;
      if (mode === 'grid') build();
    },
    clear,
    path(from, to) {
      if (mode === 'grid') {
        const start = now();
        const route = findPath(grid, from, to);
        const took = now() - start;
        stats.queries++;
        stats.worstMs = Math.max(stats.worstMs, took);
        recent.push(took);
        if (recent.length > SAMPLE) recent.shift();
        if (recent.length === SAMPLE && recent.reduce((a, b) => a + b) / SAMPLE > QUERY_BUDGET_MS) mode = 'waypoints';
        if (route) return route;
      }
      return waypointPath(from, to, waypoints, clear);
    },
  };
}
