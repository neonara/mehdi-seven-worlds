import { describe, expect, it } from 'vitest';
import type { Bounds, Collider, Vec2 } from '../../src/core/collision';
import { buildNavGrid, cellCentre, findPath, isClear, nearestOpen, searchCells } from '../../src/core/navgrid';
import { createNavigator, waypointPath } from '../../src/core/navigator';
import { collidersFor } from '../../src/levels/level01/level01.colliders';
import { BOUNDS, BUILDINGS, SPAWN } from '../../src/levels/level01/level01.config';
import { CHURCH_DOOR, toWorld } from '../../src/levels/level01/structures';
import { EDGES, FAREWELL, GLIMPSES, PATROL, WAYPOINTS } from '../../src/levels/level01/watcher/posts';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const R = WATCHER.radius;
const FIELD: Bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
const wall: Collider = { kind: 'box', x: 0, z: 0, width: 8, depth: 0.4, rotation: 0 };

const open = collidersFor({ churchOpen: true });
const shut = collidersFor({ churchOpen: false });
const grid = buildNavGrid(open, BOUNDS, R);
const shutGrid = buildNavGrid(shut, BOUNDS, R);

const church = BUILDINGS.find((b) => b.id === 'church')!;
const inChurch = toWorld(church, 0, 4);
const outsideChurch = toWorld(church, CHURCH_DOOR.x, church.depth / 2 + 3);

/** Every leg of a route must be walkable by a body of the Watcher's size. */
function expectWalkable(from: Vec2, route: Vec2[] | null, colliders: readonly Collider[], bounds = BOUNDS) {
  expect(route).not.toBeNull();
  let at = from;
  for (const next of route!) {
    expect(isClear(at, next, R, colliders, bounds)).toBe(true);
    at = next;
  }
}

const length = (from: Vec2, route: Vec2[]) =>
  route.reduce(
    ([total, at], p) => [total + Math.hypot(p.x - at.x, p.z - at.z), p] as [number, Vec2],
    [0, from] as [number, Vec2],
  )[0];

describe('clearance', () => {
  it('counts the body radius, not just the centre line', () => {
    const past = (z: number) => isClear({ x: -6, z }, { x: 6, z }, R, [wall], FIELD);
    expect(past(0.2 + R + 0.01)).toBe(true);
    expect(past(0.2 + R - 0.01)).toBe(false);
  });

  it('handles rotated boxes and circles', () => {
    const turned: Collider = { ...wall, rotation: Math.PI / 2 };
    expect(isClear({ x: -3, z: 0 }, { x: 3, z: 0 }, R, [turned], FIELD)).toBe(false);
    expect(isClear({ x: -3, z: 5 }, { x: 3, z: 5 }, R, [turned], FIELD)).toBe(true);
    const post: Collider = { kind: 'circle', x: 0, z: 0, radius: 0.5 };
    const edge = 0.5 + R;
    expect(isClear({ x: -3, z: edge - 0.01 }, { x: 3, z: edge - 0.01 }, R, [post], FIELD)).toBe(false);
    expect(isClear({ x: -3, z: edge + 0.01 }, { x: 3, z: edge + 0.01 }, R, [post], FIELD)).toBe(true);
  });
});

describe('grid paths', () => {
  const field = buildNavGrid([wall], FIELD, R);

  it('goes round a wall without cutting its corner', () => {
    const [from, to] = [{ x: 0, z: -3 }, { x: 0, z: 3 }];
    const route = findPath(field, from, to);
    expectWalkable(from, route, [wall], FIELD);
    expect(route![route!.length - 1]).toEqual(to);
    // Round one end: little more than the straight detour.
    expect(length(from, route!)).toBeLessThan(12);
    expect(route!.length).toBeLessThanOrEqual(4);
  });

  it('goes straight when nothing is in the way', () => {
    expect(findPath(field, { x: -5, z: 3 }, { x: 5, z: 3 })).toEqual([{ x: 5, z: 3 }]);
  });

  it('never snaps a start through a wall', () => {
    const i = nearestOpen(field, { x: 0, z: 0.45 });
    expect(cellCentre(field, i).z).toBeGreaterThan(0);
  });
});

describe('the village', () => {
  const inside = BUILDINGS.filter((b) => b.enterable).map((b) => ({
    id: b.id,
    at: toWorld(b, b.id === 'church' ? CHURCH_DOOR.x : 0, b.depth / 2 - 1.8),
  }));

  it.each(inside)('reaches inside $id from the spawn', ({ at }) => {
    const route = findPath(grid, SPAWN, at);
    expectWalkable(SPAWN, route, open);
    expect(route![route!.length - 1]).toEqual(at);
  });

  it('keeps every post clear and connected', () => {
    const posts = [...PATROL, ...EDGES, ...FAREWELL, ...WAYPOINTS, ...GLIMPSES];
    for (const p of posts) {
      expect({ p, clear: isClear(p, p, R, open, BOUNDS) }).toEqual({ p, clear: true });
      expectWalkable(PATROL[0], findPath(grid, PATROL[0], p), open);
    }
  });

  it('cannot get into the church while the door is shut', () => {
    expect(findPath(shutGrid, outsideChurch, inChurch)).toBeNull();
    expectWalkable(outsideChurch, findPath(grid, outsideChurch, inChurch), open);
  });

  it('keeps every leg clear over many random trips', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const start = nearestOpen(grid, SPAWN);
    const reachable: Vec2[] = [];
    for (let i = 0; i < grid.open.length; i += 7) {
      if (grid.open[i] && searchCells(grid, start, i)) reachable.push(cellCentre(grid, i));
    }
    for (let k = 0; k < 150; k++) {
      const a = reachable[Math.floor(random() * reachable.length)];
      const b = reachable[Math.floor(random() * reachable.length)];
      expectWalkable(a, findPath(grid, a, b), open);
    }
  });
});

describe('waypoint fallback', () => {
  const clear = (a: Vec2, b: Vec2) => isClear(a, b, R, open, BOUNDS);

  it('connects the patrol to inside every building', () => {
    for (const b of BUILDINGS.filter((b) => b.enterable)) {
      const to = toWorld(b, b.id === 'church' ? CHURCH_DOOR.x : 0, b.depth / 2 - 1.8);
      expectWalkable(PATROL[0], waypointPath(PATROL[0], to, WAYPOINTS, clear), open);
    }
  });

  const navigator = (now?: () => number) =>
    createNavigator({ bounds: BOUNDS, radius: R, waypoints: WAYPOINTS, colliders: open, now });

  it('stays on the grid while queries are quick', () => {
    let t = 0;
    const nav = navigator(() => (t += 1));
    for (let i = 0; i < 20; i++) nav.path(PATROL[0], PATROL[5]);
    expect(nav.mode).toBe('grid');
  });

  it('gives the grid up when this device is too slow for it', () => {
    let t = 0;
    const nav = navigator(() => (t += 20));
    for (let i = 0; i < 8; i++) nav.path(PATROL[0], PATROL[5]);
    expect(nav.mode).toBe('waypoints');
    expectWalkable(PATROL[0], nav.path(PATROL[0], PATROL[5]), open);
  });

  it('follows the door when it opens', () => {
    const nav = createNavigator({ bounds: BOUNDS, radius: R, waypoints: WAYPOINTS, colliders: shut });
    expect(nav.path(outsideChurch, inChurch)).toBeNull();
    nav.setColliders(open);
    expectWalkable(outsideChurch, nav.path(outsideChurch, inChurch), open);
  });
});

describe('the grid, built quickly', () => {
  it('blocks exactly the cells and steps that the shapes themselves do', () => {
    const near = open.filter((c) => Math.hypot(c.x - church.x, c.z - church.z) < 22);
    const bounds: Bounds = { minX: church.x - 15, maxX: church.x + 15, minZ: church.z - 15, maxZ: church.z + 15 };
    const g = buildNavGrid(near, bounds, R);
    let blocked = 0;
    for (let i = 0; i < g.open.length; i++) {
      const p = cellCentre(g, i);
      const free = isClear(p, p, R, near, bounds);
      expect(!!g.open[i], `cell ${i}`).toBe(free);
      if (!free) { blocked++; continue; }
      for (const [k, n] of [[0, i + 1], [2, i + g.cols]] as const) {
        if ((k === 0 && (i + 1) % g.cols === 0) || n >= g.open.length || !g.open[n]) continue;
        expect(!(g.cut[i] & (1 << k)), `step ${k} from ${i}`).toBe(isClear(p, cellCentre(g, n), R, near, bounds));
      }
    }
    expect(blocked).toBeGreaterThan(50);
  });
});
