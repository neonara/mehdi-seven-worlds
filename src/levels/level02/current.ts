/**
 * The way round walls for the current. A straight line to a shelter can run into a pier or a building, and a swimmer
 * pushed along it stays pinned there. This lays a grid over the harbour, marks what walls block, and measures the
 * swimming distance from every cell to its nearest shelter; the current then follows that distance downhill.
 * Pure: no React or three. Built once, on first use or on `prepareCurrent()`.
 */
import { BOUNDS, SHELTERS, WALLS } from './harbour.config';

const CELL = 0.5;
/** How far from a wall's face the grid keeps clear, metres: a swimmer's width, a little under. */
const ROOM = 0.3;
/** How far ahead along the way the current aims at most, in cells. */
const LOOK = 16;

const NX = Math.round((BOUNDS.maxX - BOUNDS.minX) / CELL) + 1;
const NZ = Math.round((BOUNDS.maxZ - BOUNDS.minZ) / CELL) + 1;
const colOf = (x: number) => Math.max(0, Math.min(NX - 1, Math.round((x - BOUNDS.minX) / CELL)));
const rowOf = (z: number) => Math.max(0, Math.min(NZ - 1, Math.round((z - BOUNDS.minZ) / CELL)));
const centre = (i: number) => ({ x: BOUNDS.minX + (i % NX) * CELL, z: BOUNDS.minZ + Math.floor(i / NX) * CELL });

/** A line of travel counts as blocked this close to a wall; sliding past corners is left to the collision. */
const CLEARANCE = 0.1;

/** Whether the straight way from `a` to `b` runs into a wall (an axis-aligned box). */
export function wallBetween(a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (const w of WALLS) {
    let t0 = 0;
    let t1 = 1;
    for (const [from, d, lo, hi] of [
      [a.x, dx, w.x0 - CLEARANCE, w.x1 + CLEARANCE],
      [a.z, dz, w.z0 - CLEARANCE, w.z1 + CLEARANCE],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (from < lo || from > hi) t1 = -1;
      } else {
        const p = (lo - from) / d;
        const q = (hi - from) / d;
        t0 = Math.max(t0, Math.min(p, q));
        t1 = Math.min(t1, Math.max(p, q));
      }
    }
    if (t0 <= t1) return true;
  }
  return false;
}

const AROUND: readonly [number, number, number][] = [
  [-1, -1, Math.SQRT2], [0, -1, 1], [1, -1, Math.SQRT2], [-1, 0, 1], [1, 0, 1], [-1, 1, Math.SQRT2], [0, 1, 1], [1, 1, Math.SQRT2],
];

interface Field {
  dist: Float64Array;
  free: Uint8Array;
  shelterAt: Map<number, { x: number; z: number }>;
}

let built: Field | null = null;

/** Builds the grid and the distances (about 76,000 cells), once. */
export function prepareCurrent(): Field {
  if (built) return built;
  const free = new Uint8Array(NX * NZ).fill(1);
  for (const w of WALLS) {
    for (let r = rowOf(w.z0 - ROOM); r <= rowOf(w.z1 + ROOM); r++) {
      for (let c = colOf(w.x0 - ROOM); c <= colOf(w.x1 + ROOM); c++) free[r * NX + c] = 0;
    }
  }
  const dist = new Float64Array(NX * NZ).fill(Infinity);
  const shelterAt = new Map<number, { x: number; z: number }>();
  for (const s of SHELTERS) {
    const i = rowOf(s.z) * NX + colOf(s.x);
    free[i] = 1;
    dist[i] = 0;
    shelterAt.set(i, s);
  }
  // Dijkstra from every shelter at once, with a binary heap (keys are distances, values are cells).
  const keys: number[] = [];
  const cells: number[] = [];
  const push = (k: number, v: number) => {
    let n = keys.length;
    keys.push(k);
    cells.push(v);
    while (n > 0) {
      const up = (n - 1) >> 1;
      if (keys[up] <= k) break;
      keys[n] = keys[up];
      cells[n] = cells[up];
      n = up;
    }
    keys[n] = k;
    cells[n] = v;
  };
  const pop = () => {
    const k0 = keys[0];
    const v0 = cells[0];
    const k = keys.pop() as number;
    const v = cells.pop() as number;
    const size = keys.length;
    if (size > 0) {
      let n = 0;
      for (;;) {
        let child = 2 * n + 1;
        if (child >= size) break;
        if (child + 1 < size && keys[child + 1] < keys[child]) child++;
        if (keys[child] >= k) break;
        keys[n] = keys[child];
        cells[n] = cells[child];
        n = child;
      }
      keys[n] = k;
      cells[n] = v;
    }
    return [k0, v0] as const;
  };
  for (const i of shelterAt.keys()) push(0, i);
  while (keys.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    const c = i % NX;
    const r = (i - c) / NX;
    for (const [dc, dr, w] of AROUND) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= NX || nr >= NZ) continue;
      const j = nr * NX + nc;
      if (!free[j]) continue;
      // No cutting a corner of a wall.
      if (dc && dr && (!free[r * NX + nc] || !free[nr * NX + c])) continue;
      if (d + w < dist[j]) {
        dist[j] = d + w;
        push(d + w, j);
      }
    }
  }
  built = { dist, free, shelterAt };
  return built;
}

/** The nearest cell the grid can route from: (x, z)'s own, or the closest free one beside it. */
function cellNear(f: Field, x: number, z: number): number {
  const c = colOf(x);
  const r = rowOf(z);
  if (f.free[r * NX + c] && f.dist[r * NX + c] < Infinity) return r * NX + c;
  let best = -1;
  let bestD = Infinity;
  for (let k = 1; k <= 6 && best < 0; k++) {
    for (let dr = -k; dr <= k; dr++) {
      for (let dc = -k; dc <= k; dc++) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= NX || nr >= NZ) continue;
        const j = nr * NX + nc;
        if (!f.free[j] || f.dist[j] === Infinity) continue;
        const d = dc * dc + dr * dr;
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
    }
  }
  return best;
}

export interface Route {
  /** A point a few metres along the way, to steer at. The shelter itself when it is that near. */
  aim: { x: number; z: number };
  /** The shelter the way leads to: the nearest by swimming distance. */
  shelter: { x: number; z: number };
  /** Swimming distance to it, metres. */
  length: number;
}

/** The way round walls from `at` to its nearest shelter, or null when no shelter can be reached from there. */
export function route(at: { x: number; z: number }): Route | null {
  const f = prepareCurrent();
  let i = cellNear(f, at.x, at.z);
  if (i < 0) return null;
  const length = f.dist[i] * CELL;
  let aim = i;
  let looking = true;
  for (let step = 0; f.dist[i] > 0 && step < 2000; step++) {
    const c = i % NX;
    const r = (i - c) / NX;
    let next = i;
    for (const [dc, dr] of AROUND) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= NX || nr >= NZ) continue;
      const j = nr * NX + nc;
      if (f.free[j] && f.dist[j] < f.dist[next]) next = j;
    }
    if (next === i) return null;
    i = next;
    // Aim at the farthest point along the way that can be swum to in a straight line.
    if (looking && step < LOOK && !wallBetween(at, centre(i))) aim = i;
    else looking = false;
  }
  const shelter = f.shelterAt.get(i);
  if (!shelter) return null;
  return { aim: aim === i ? shelter : centre(aim), shelter, length };
}
