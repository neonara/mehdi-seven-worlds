/** What the Watcher's pathfinding and thinking cost on whatever device runs this. */
import type { Vec2 } from '../../../core/collision';
import { buildNavGrid, cellCentre, findPath, nearestOpen, searchCells } from '../../../core/navgrid';
import { BUILD_BUDGET_MS, createNavigator, QUERY_BUDGET_MS } from '../../../core/navigator';
import { collidersFor, wallsFor } from '../level01.colliders';
import { BOUNDS, SPAWN } from '../level01.config';
import { createWatcher, updateWatcher } from './brain';
import { COVER, WAYPOINTS } from './posts';
import { WATCHER } from './watcher.config';

const TRIPS = 200;
const FRAMES = 1800;

export function benchmark(now: () => number = () => performance.now()) {
  const doors = { churchOpen: true, escaped: false };
  const colliders = collidersFor(doors);

  let start = now();
  const grid = buildNavGrid(colliders, BOUNDS, WATCHER.radius);
  const buildMs = now() - start;

  const origin = nearestOpen(grid, SPAWN);
  const places: Vec2[] = [];
  for (let i = 0; i < grid.open.length; i += 37) {
    if (grid.open[i] && searchCells(grid, origin, i)) places.push(cellCentre(grid, i));
  }
  let seed = 7;
  const pick = () => places[(seed = (seed * 48271) % 2147483647) % places.length];
  const times = Array.from({ length: TRIPS }, () => {
    const [a, b] = [pick(), pick()];
    const at = now();
    findPath(grid, a, b);
    return now() - at;
  });

  // Half a minute of hunting a player who circles the village.
  const world = {
    navigator: createNavigator({ bounds: BOUNDS, radius: WATCHER.radius, waypoints: WAYPOINTS, colliders, now }),
    colliders,
    bounds: BOUNDS,
    lines: { walls: wallsFor(doors), cover: COVER },
    hiding: [],
  };
  const watcher = createWatcher();
  start = now();
  for (let f = 0; f < FRAMES; f++) {
    const angle = f / 600;
    const player = {
      x: Math.cos(angle) * 14,
      z: Math.sin(angle) * 14,
      yaw: angle,
      crouching: false,
      sprinting: false,
      flashlightOn: true,
      flare: false,
      hiddenIn: null,
    };
    const noises = f % 30 === 0 ? [{ x: player.x, z: player.z, radius: 6 }] : [];
    updateWatcher(watcher, { player, stage: 'hunting', noises }, world, 1 / 60);
  }
  const frameMs = (now() - start) / FRAMES;

  const sorted = [...times].sort((a, b) => a - b);
  const averageMs = times.reduce((a, b) => a + b) / TRIPS;
  return {
    buildMs,
    averageMs,
    p99Ms: sorted[Math.floor(TRIPS * 0.99)],
    worstMs: sorted[TRIPS - 1],
    frameMs,
    withinBudget: buildMs <= BUILD_BUDGET_MS && averageMs <= QUERY_BUDGET_MS,
  };
}
