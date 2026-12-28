/** The lighthouse's round shapes, built from the map data in harbour.config.ts. look/town.ts gives them their surfaces. */
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import type { HelixSurface } from '../../core/terrain';
import { HELIX, LAMP_OPENING, LAMP_WINDOWS, LEVEL, TOWER } from './harbour.config';

class Builder {
  positions: number[] = [];
  colors: number[] = [];
  private color = new Color();

  /** A quad a-b-c-d (counter-clockwise seen from its front), in one colour. */
  quad(a: number[], b: number[], c: number[], d: number[], color: Color) {
    for (const p of [a, b, c, a, c, d]) {
      this.positions.push(p[0], p[1], p[2]);
      this.colors.push(color.r, color.g, color.b);
    }
  }

  /**
   * A block over a rotated rectangle, from `bottom` up to a top that slopes from `from` (local -depth/2) to `to`.
   */
  block(x: number, z: number, width: number, depth: number, rotation: number, bottom: number, from: number, to: number, hex: number, under = false) {
    const color = this.color.setHex(hex).clone();
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const at = (lx: number, lz: number, y: number) => [x + lx * cos + lz * sin, y, z - lx * sin + lz * cos];
    const w = width / 2;
    const d = depth / 2;
    const top = (lz: number) => (lz < 0 ? from : to);
    // Top, then the four sides.
    this.quad(at(-w, d, top(d)), at(w, d, top(d)), at(w, -d, top(-d)), at(-w, -d, top(-d)), color);
    this.quad(at(-w, d, bottom), at(w, d, bottom), at(w, d, top(d)), at(-w, d, top(d)), color);
    this.quad(at(w, -d, bottom), at(-w, -d, bottom), at(-w, -d, top(-d)), at(w, -d, top(-d)), color);
    this.quad(at(w, d, bottom), at(w, -d, bottom), at(w, -d, top(-d)), at(w, d, top(d)), color);
    this.quad(at(-w, -d, bottom), at(-w, d, bottom), at(-w, d, top(d)), at(-w, -d, top(-d)), color);
    if (under) this.quad(at(-w, -d, bottom), at(w, -d, bottom), at(w, d, bottom), at(-w, d, bottom), color);
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

/** The tower's wall: a ring of blocks, with the doorway left open below a lintel and the lamp room's windows open between piers. */
export function towerGeometry(segments: number = LAMP_WINDOWS.segments) {
  const b = new Builder();
  const mid = TOWER.radius - TOWER.wall / 2;
  const chord = 2 * mid * Math.sin(Math.PI / segments) * 1.08;
  const top = LEVEL.island + TOWER.height;
  for (let i = 0; i < segments; i++) {
    const a = (i + 0.5) * ((Math.PI * 2) / segments);
    const x = TOWER.x + mid * Math.sin(a);
    const z = TOWER.z + mid * Math.cos(a);
    const door = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < TOWER.door / 2;
    const base = door ? LEVEL.island + 2.4 : LEVEL.island;
    if (i % LAMP_WINDOWS.every === 0) {
      b.block(x, z, chord, TOWER.wall, a, base, top, top, 0xb9b4a8);
      continue;
    }
    const [sill, head] = [TOWER.lampRoom + LAMP_WINDOWS.sill, TOWER.lampRoom + LAMP_WINDOWS.head];
    b.block(x, z, chord, TOWER.wall, a, base, sill, sill, 0xb9b4a8);
    b.block(x, z, chord, TOWER.wall, a, head, top, top, 0xb9b4a8, true);
  }
  // The central column, up to the lamp room.
  const c = TOWER.column * 0.9;
  b.block(TOWER.x, TOWER.z, c * 1.6, c * 1.6, 0, LEVEL.island, TOWER.lampRoom, TOWER.lampRoom, 0x8a857c);
  return b.build();
}

/** The spiral stair as a strip of steps (each a thin slab), following the helix surface exactly. */
export function helixGeometry(h: HelixSurface = HELIX, perTurn = 24) {
  const b = new Builder();
  const color = new Color(0x8d8578);
  const steps = Math.round(h.turns * perTurn);
  const point = (r: number, a: number, y: number) => [h.x + r * Math.sin(a), y, h.z + r * Math.cos(a)];
  for (let i = 0; i < steps; i++) {
    const a0 = h.start + (i / perTurn) * Math.PI * 2;
    const a1 = h.start + ((i + 1) / perTurn) * Math.PI * 2;
    const y = h.bottom + (h.rise * (i + 0.5)) / perTurn;
    const lo = y - 0.18;
    // The tread, flat, at the middle height of its slice; then its front and underside.
    b.quad(point(h.inner, a0, y), point(h.outer, a0, y), point(h.outer, a1, y), point(h.inner, a1, y), color);
    b.quad(point(h.inner, a0, lo), point(h.outer, a0, lo), point(h.outer, a0, y), point(h.inner, a0, y), color);
    b.quad(point(h.inner, a1, lo), point(h.outer, a1, lo), point(h.outer, a0, lo), point(h.inner, a0, lo), color);
  }
  return b.build();
}

/** The lamp room floor: a disc with the last stretch of stair left open above it (LAMP_OPENING), so the climb can be seen. */
export function lampFloorGeometry() {
  const b = new Builder();
  const color = new Color(0x6d665c);
  const r = TOWER.radius - TOWER.wall;
  const y = TOWER.lampRoom;
  // The floor runs from the end of the opening, all the way round to where it starts.
  const from = LAMP_OPENING.from + LAMP_OPENING.width;
  const span = Math.PI * 2 - LAMP_OPENING.width;
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a0 = from + (span * i) / n;
    const a1 = from + (span * (i + 1)) / n;
    const c = [TOWER.x, y, TOWER.z];
    const p0 = [TOWER.x + r * Math.sin(a0), y, TOWER.z + r * Math.cos(a0)];
    const p1 = [TOWER.x + r * Math.sin(a1), y, TOWER.z + r * Math.cos(a1)];
    b.quad(c, p0, p1, c, color);
  }
  return b.build();
}
