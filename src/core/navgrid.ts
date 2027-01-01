/**
 * Grid A* over the same colliders that stop the player. No three.js or React.
 *
 * Cells are only a search space. Every shortcut taken while smoothing is checked
 * against the real shapes, so a path cannot cut a corner the grid happens to miss.
 */
import type { Bounds, Collider, Vec2 } from './collision';

export const CELL = 0.5;
const EPSILON = 1e-6;
/** How far a start or goal hugging a wall may be moved to reach a free cell. */
const SNAP = 1.5;
/** The eight neighbours of a cell. Opposites are four apart. */
const STEPS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;

export interface NavGrid {
  cell: number;
  radius: number;
  cols: number;
  rows: number;
  colliders: readonly Collider[];
  bounds: Bounds;
  open: Uint8Array;
  /** Bit `k` is set when step `k` from this cell passes too close to something. */
  cut: Uint8Array;
}

/** Distance from the segment a–b to the surface of a collider; 0 when they cross. */
export function segmentDistance(a: Vec2, b: Vec2, c: Collider): number {
  if (c.kind === 'circle') return Math.max(0, pointToSegment(c, a, b) - c.radius);

  const cos = Math.cos(c.rotation);
  const sin = Math.sin(c.rotation);
  const local = (p: Vec2) => {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  };
  const from = local(a);
  const to = local(b);
  const hw = c.width / 2;
  const hd = c.depth / 2;
  if (crosses(from, to, hw, hd)) return 0;
  const toBox = (p: Vec2) => Math.hypot(Math.max(0, Math.abs(p.x) - hw), Math.max(0, Math.abs(p.z) - hd));
  let best = Math.min(toBox(from), toBox(to));
  for (const x of [-hw, hw]) {
    for (const z of [-hd, hd]) best = Math.min(best, pointToSegment({ x, z }, from, to));
  }
  return best;
}

function pointToSegment(p: Vec2, a: Vec2, b: Vec2) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

/** Slab test against a box centred on the origin. */
function crosses(a: Vec2, b: Vec2, hw: number, hd: number) {
  let enter = 0;
  let exit = 1;
  for (const [start, delta, half] of [
    [a.x, b.x - a.x, hw],
    [a.z, b.z - a.z, hd],
  ]) {
    if (Math.abs(delta) < EPSILON) {
      if (Math.abs(start) > half) return false;
      continue;
    }
    const t1 = (-half - start) / delta;
    const t2 = (half - start) / delta;
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    if (enter > exit) return false;
  }
  return true;
}

const reachOf = (c: Collider) => (c.kind === 'circle' ? c.radius : Math.hypot(c.width, c.depth) / 2);

const inside = (p: Vec2, b: Bounds) =>
  p.x >= b.minX - EPSILON && p.x <= b.maxX + EPSILON && p.z >= b.minZ - EPSILON && p.z <= b.maxZ + EPSILON;

/** Whether a body of `radius` can walk the straight line from `a` to `b`. */
export function isClear(a: Vec2, b: Vec2, radius: number, colliders: readonly Collider[], bounds: Bounds) {
  if (!inside(a, bounds) || !inside(b, bounds)) return false;
  return colliders.every(
    (c) => pointToSegment(c, a, b) > reachOf(c) + radius || segmentDistance(a, b, c) >= radius - EPSILON,
  );
}

export function buildNavGrid(colliders: readonly Collider[], bounds: Bounds, radius: number, cell = CELL): NavGrid {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
  const size = cols * rows;
  const grid: NavGrid = { cell, radius, cols, rows, colliders, bounds, open: new Uint8Array(size), cut: new Uint8Array(size) };
  for (let i = 0; i < grid.open.length; i++) grid.open[i] = inside(cellCentre(grid, i), bounds) ? 1 : 0;

  // Each collider only touches the cells around itself, which keeps a rebuild cheap on a phone.
  for (const c of colliders) {
    // A step can clip a corner even when both of its ends are clear, so steps are tested too.
    const reach = reachOf(c) + radius + cell * Math.SQRT2;
    const x0 = Math.max(0, Math.floor((c.x - reach - bounds.minX) / cell));
    const x1 = Math.min(cols - 1, Math.floor((c.x + reach - bounds.minX) / cell));
    const z0 = Math.max(0, Math.floor((c.z - reach - bounds.minZ) / cell));
    const z1 = Math.min(rows - 1, Math.floor((c.z + reach - bounds.minZ) / cell));
    const [cos, sin] = c.kind === 'circle' ? [1, 0] : [Math.cos(c.rotation), Math.sin(c.rotation)];
    /** From a point to its surface: segmentDistance, for a step of no length. */
    const away = (p: Vec2) => {
      const [dx, dz] = [p.x - c.x, p.z - c.z];
      if (c.kind === 'circle') return Math.hypot(dx, dz) - c.radius;
      return Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - c.width / 2), Math.max(0, Math.abs(dx * sin + dz * cos) - c.depth / 2));
    };
    for (let row = z0; row <= z1; row++) {
      for (let col = x0; col <= x1; col++) {
        const i = row * cols + col;
        if (!grid.open[i]) continue;
        const p = cellCentre(grid, i);
        const gap = away(p);
        // Most cells round a long wall are nowhere near it: no step from here can come too close.
        if (gap > radius + cell * Math.SQRT2 + EPSILON) continue;
        if (gap < radius - EPSILON) {
          grid.open[i] = 0;
          continue;
        }
        // The first four steps; the rest are their mirror images.
        for (let k = 0; k < 4; k++) {
          const [x, z] = [col + STEPS[k][0], row + STEPS[k][1]];
          if (x < 0 || x >= cols || z >= rows) continue;
          const n = z * cols + x;
          if (segmentDistance(p, cellCentre(grid, n), c) >= radius - EPSILON) continue;
          grid.cut[i] |= 1 << k;
          grid.cut[n] |= 1 << (k + 4);
        }
      }
    }
  }
  return grid;
}

export function cellCentre(grid: Pick<NavGrid, 'cols' | 'cell' | 'bounds'>, i: number): Vec2 {
  return {
    x: grid.bounds.minX + ((i % grid.cols) + 0.5) * grid.cell,
    z: grid.bounds.minZ + (Math.floor(i / grid.cols) + 0.5) * grid.cell,
  };
}

/** The closest free cell that can be reached from `p` without passing through anything. */
export function nearestOpen(grid: NavGrid, p: Vec2): number {
  const col = Math.floor((p.x - grid.bounds.minX) / grid.cell);
  const row = Math.floor((p.z - grid.bounds.minZ) / grid.cell);
  const range = Math.ceil(SNAP / grid.cell);
  let best = -1;
  let score = Infinity;
  for (let dz = -range; dz <= range; dz++) {
    for (let dx = -range; dx <= range; dx++) {
      const [x, z] = [col + dx, row + dz];
      if (x < 0 || z < 0 || x >= grid.cols || z >= grid.rows || !grid.open[z * grid.cols + x]) continue;
      const i = z * grid.cols + x;
      const centre = cellCentre(grid, i);
      const distance = Math.hypot(centre.x - p.x, centre.z - p.z);
      if (distance >= SNAP || distance >= score || grid.colliders.some((c) => segmentDistance(p, centre, c) === 0)) continue;
      // Prefer a cell that can be walked to outright.
      const rank = isClear(p, centre, grid.radius, grid.colliders, grid.bounds) ? distance : distance + SNAP;
      if (rank < score) [best, score] = [i, rank];
    }
  }
  return best;
}

/** Cells from start to goal, or null when they are not connected. */
export function searchCells(grid: NavGrid, start: number, goal: number): number[] | null {
  const { cols, rows, open, cut } = grid;
  const cost = new Float32Array(open.length).fill(Infinity);
  const parent = new Int32Array(open.length).fill(-1);
  const closed = new Uint8Array(open.length);
  const [goalX, goalZ] = [goal % cols, Math.floor(goal / cols)];
  const estimate = (i: number) => {
    const dx = Math.abs((i % cols) - goalX);
    const dz = Math.abs(Math.floor(i / cols) - goalZ);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const heap = new Heap();
  cost[start] = 0;
  heap.push(start, estimate(start));

  while (heap.size > 0) {
    const i = heap.pop();
    if (i === goal) {
      const cells = [i];
      for (let c = parent[i]; c >= 0; c = parent[c]) cells.push(c);
      return cells.reverse();
    }
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % cols;
    const z = Math.floor(i / cols);
    for (let k = 0; k < 8; k++) {
      const [dx, dz] = STEPS[k];
      if (cut[i] & (1 << k) || x + dx < 0 || x + dx >= cols || z + dz < 0 || z + dz >= rows) continue;
      const n = i + dz * cols + dx;
      if (!open[n] || closed[n]) continue;
      const next = cost[i] + (dx && dz ? Math.SQRT2 : 1);
      if (next >= cost[n]) continue;
      cost[n] = next;
      parent[n] = i;
      heap.push(n, next + estimate(n));
    }
  }
  return null;
}

/** Drops the points that can be walked past in a straight line. */
export function smoothPath(points: readonly Vec2[], clear: (a: Vec2, b: Vec2) => boolean): Vec2[] {
  const out: Vec2[] = [points[0]];
  let anchor = 0;
  while (anchor < points.length - 1) {
    let next = anchor + 1;
    while (next + 1 < points.length && clear(points[anchor], points[next + 1])) next++;
    out.push(points[next]);
    anchor = next;
  }
  return out;
}

/** The corners to walk through after `from`, ending at or next to `to`; null when unreachable. */
export function findPath(grid: NavGrid, from: Vec2, to: Vec2): Vec2[] | null {
  const clear = (a: Vec2, b: Vec2) => isClear(a, b, grid.radius, grid.colliders, grid.bounds);
  if (clear(from, to)) return [to];
  const start = nearestOpen(grid, from);
  const goal = nearestOpen(grid, to);
  if (start < 0 || goal < 0) return null;
  const cells = searchCells(grid, start, goal);
  if (!cells) return null;
  const points = [from, ...cells.map((i) => cellCentre(grid, i))];
  if (clear(points[points.length - 1], to)) points.push(to);
  return smoothPath(points, clear).slice(1);
}

/** Binary min-heap of cell indices by priority. */
class Heap {
  private items: number[] = [];
  private keys: number[] = [];

  get size() {
    return this.items.length;
  }

  push(item: number, key: number) {
    let i = this.items.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.keys[up] <= key) break;
      this.items[i] = this.items[up];
      this.keys[i] = this.keys[up];
      i = up;
    }
    this.items[i] = item;
    this.keys[i] = key;
  }

  pop(): number {
    const top = this.items[0];
    const item = this.items.pop()!;
    const key = this.keys.pop()!;
    const n = this.items.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= n) break;
        if (child + 1 < n && this.keys[child + 1] < this.keys[child]) child++;
        if (this.keys[child] >= key) break;
        this.items[i] = this.items[child];
        this.keys[i] = this.keys[child];
        i = child;
      }
      this.items[i] = item;
      this.keys[i] = key;
    }
    return top;
  }
}
