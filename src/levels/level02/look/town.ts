/**
 * The harbour as it is drawn: stone, plaster, timber and tile over exactly the walls and floors in harbour.config.ts. Nothing
 * here can be walked on or bumped into by itself, and anything that sticks out does so by less than the player keeps clear of a wall.
 */
import { BufferGeometry, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute, LatheGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import type { RampSurface } from '../../../core/terrain';
import { helixGeometry, lampFloorGeometry, towerGeometry } from '../greybox';
import { MOORING } from '../boat/boat.config';
import { BEACON, BUILDINGS, CARGO, LAMP_POSTS, LAMP_WINDOWS, LEVEL, PYLONS, REFUGES, SURFACES, TOWER, WALLS, WOOD_FLOORS, WRECK, type Wall } from '../harbour.config';
import { mooring } from './lifeboat';
import { gridGeometry, Kit, V } from './kit';
import type { MaterialName } from './materials';

const { sin, cos, PI, abs, min, max, hypot } = Math;
const BOTTOM = -3;
const near = (a: number, b: number) => abs(a - b) < 0.02;
const smooth = (x: number, a: number, b: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------------------------------------------------------------- ground */

function groundMaterial(s: RampSurface): [MaterialName, MaterialName, number] {
  const top = max(s.from, s.to);
  const cx = s.x;
  const pier = s.z < -14 && top === LEVEL.harbour && s.from === s.to;
  if (pier) return ['planks', 'timber', 0.9];
  if (REFUGES.some((p) => abs(s.z - p) < 6 && cx > 1 && cx < 4 && top === 2)) return ['planks', 'timber', 0.85];
  if (top >= LEVEL.cliff) return s.from === s.to && abs(cx) > 4 ? ['rock', 'rock', 1] : ['street', 'ashlar', 0.95];
  if (top >= LEVEL.harbour || s.from !== s.to) return ['street', 'ashlar', 1];
  if (top === LEVEL.pool || top === LEVEL.causeway) return ['street', 'ashlar', 0.8];
  if (top === LEVEL.mud) return ['mud', 'mud', 1];
  return ['sand', 'sand', 1];
}

/** One block of ground: a flat or sloping top, and sides down to the bed. */
function ground(kit: Kit) {
  // The sea bed, out to where the fog closes.
  kit.add('sand', gridGeometry(1, 1, (i, j) => { const [x, z] = [(i - 0.5) * 520, 225 - j * 520]; return [x, LEVEL.seabed, z, x, z]; }), { tint: 0.7 });
  for (const s of SURFACES) {
    if (s.kind !== 'ramp' || max(s.from, s.to) <= LEVEL.seabed) continue;
    const [top, side, tint] = groundMaterial(s);
    const [x0, x1, z0, z1] = [s.x - s.width / 2, s.x + s.width / 2, s.z - s.depth / 2, s.z + s.depth / 2];
        // The ground beyond the cliff's edge is drawn by the crag instead.
    if (top === 'rock') continue;
    kit.add(top, gridGeometry(1, 1, (i, j) => {
      const [x, z] = [x0 + i * (x1 - x0), z1 - j * (z1 - z0)];
      return [x, j === 1 ? s.from : s.to, z, x, z];
    }), { tint });
    const wallAt = (ax: number, az: number, ay: number, bx: number, bz: number, by: number) =>
      kit.add(side, gridGeometry(1, 1, (i, j) => {
        const [x, z] = [ax + i * (bx - ax), az + i * (bz - az)];
        const y = j === 0 ? BOTTOM : i === 0 ? ay : by;
        return [x, y, z, near(ax, bx) ? z : x, y];
      }), { tint: tint * 0.95 });
    wallAt(x0, z1, s.to, x1, z1, s.to);
    wallAt(x1, z0, s.from, x0, z0, s.from);
    wallAt(x1, z1, s.to, x1, z0, s.from);
    wallAt(x0, z0, s.from, x0, z1, s.to);
  }
  // Boards over the stone in the buildings with wooden floors.
  for (const f of WOOD_FLOORS) {
    const onIsland = f.z1 <= -76;
    // The piers are boards already, and the boathouse floor is its slip.
    if ((f.z0 < -20 && !onIsland) || f.x0 === 26) continue;
    const y = (onIsland ? LEVEL.island : LEVEL.harbour) + 0.012;
    kit.add('planks', gridGeometry(1, 1, (i, j) => [f.x0 + i * (f.x1 - f.x0), y, f.z1 - j * (f.z1 - f.z0), i * (f.x1 - f.x0), j * (f.z1 - f.z0)]), { tint: 0.85 });
  }
}

/* ---------------------------------------------------------------- walls and buildings */

type Building = (typeof BUILDINGS)[number];
const COLOURS = ['#a79f8e', '#a88b64', '#8f7d6c', '#7d9099', '#bdb8a8', '#a2705a', '#b09d78'];
const T = 0.3;

const partOf = (w: Wall): number =>
  BUILDINGS.findIndex((b) => w.base === b.base && w.height === (b.height ?? 4) && w.x0 >= b.x0 - T && w.x1 <= b.x1 + T && w.z0 >= b.z0 - T && w.z1 <= b.z1 + T);

function wallBox(kit: Kit, material: MaterialName, w: Wall, y0: number, y1: number, grow: number, tint: number | string) {
  kit.box(material, w.x1 - w.x0 + grow * 2, y1 - y0, w.z1 - w.z0 + grow * 2, { p: [(w.x0 + w.x1) / 2, (y0 + y1) / 2, (w.z0 + w.z1) / 2], world: true, tint });
}

/** The quay wall as it is drawn: with a gap where the boat lies. It stays as solid there as it was. */
const DRAWN = WALLS.flatMap((w) =>
  w.z0 < MOORING.z && w.z1 > MOORING.z && w.x0 < MOORING.x0 && w.x1 > MOORING.x1 && w.base === LEVEL.harbour && w.height === 1 ? [{ ...w, x1: MOORING.x0 }, { ...w, x0: MOORING.x1 }] : [w],
);

function walls(kit: Kit) {
  for (const w of DRAWN) {
    const b = partOf(w);
    const top = w.base + w.height;
    if (b >= 0) {
      // Stone to the knee, plaster above. The cannery and lifeboat house are stone all the way.
      if (b === 0 || b === 5) wallBox(kit, 'ashlar', w, BOTTOM, top, 0, 1);
      else {
        wallBox(kit, 'ashlar', w, BOTTOM, w.base + 0.9, 0.035, 1);
        wallBox(kit, 'plaster', w, w.base + 0.9, top, 0, COLOURS[b]);
      }
    } else if (w.base === LEVEL.mud) {
      // A refuge: posts and rails, solid to the eye below its platform.
      const [dx, dz] = [w.x1 - w.x0, w.z1 - w.z0];
      const long = max(dx, dz);
      for (let i = 0; i <= Math.round(long / 1.4); i++) {
        const t = i / Math.round(long / 1.4) - 0.5;
        kit.box('timber', 0.16, top + 3.1, 0.16, { p: [(w.x0 + w.x1) / 2 + (dx > dz ? t * (dx - 0.1) : 0), (top + 0.1 - 3) / 2, (w.z0 + w.z1) / 2 + (dz >= dx ? t * (dz - 0.1) : 0)] });
      }
      for (const y of [top - 0.06, top - 0.5]) kit.box('timber', max(dx, 0.1), 0.12, max(dz, 0.1), { p: [(w.x0 + w.x1) / 2, y, (w.z0 + w.z1) / 2] });
      kit.box('planks', max(dx - 0.1, 0.07), top - 0.7 - BOTTOM, max(dz - 0.1, 0.07), { p: [(w.x0 + w.x1) / 2, (top - 0.7 + BOTTOM) / 2, (w.z0 + w.z1) / 2], tint: 0.7 });
    } else if (near(w.height, 4.8)) {
      continue; // The cliff behind the street: see crag().
    } else {
      wallBox(kit, 'ashlar', w, BOTTOM, top, 0, 0.92);
      // A cap of worn stones, each its own.
      const long = w.x1 - w.x0 > w.z1 - w.z0;
      const from = long ? w.x0 : w.z0;
      const length = long ? w.x1 - w.x0 : w.z1 - w.z0;
      const n = max(1, Math.round(length / 1.15));
      for (let i = 0; i < n; i++) {
        const c = from + ((i + 0.5) * length) / n;
        const l = length / n - 0.025;
        const h = 0.14 + kit.vary(-0.015, 0.02);
        kit.box('rock', long ? l : 0.42, h, long ? 0.42 : l, { p: [long ? c : (w.x0 + w.x1) / 2, top + h / 2 - 0.05, long ? (w.z0 + w.z1) / 2 : c], tint: kit.vary(0.85, 1.15) });
      }
    }
  }
  BUILDINGS.forEach((b, i) => building(kit, b, i));
}

/** A dead window through a wall whose outer face looks along +z: dark glass, frame, bars, sill and sometimes shutters. */
function window_(kit: Kit, x: number, y: number, z: number, yaw: number, w: number, h: number, shutters: boolean) {
  kit.at(x, y, z, yaw, () => {
    kit.box('glass', w, h, T + 0.05);
    for (const f of [-1, 1]) {
      const d = f * (T / 2 + 0.03);
      for (const s of [-1, 1]) {
        kit.box('timber', 0.1, h + 0.2, 0.09, { p: [s * (w / 2 + 0.05), 0, d] });
        kit.box('timber', w + 0.2, 0.1, 0.09, { p: [0, s * (h / 2 + 0.05), d] });
      }
      kit.box('timber', 0.045, h, 0.05, { p: [0, 0, d] });
      for (const s of [-1, 1]) kit.box('timber', w, 0.04, 0.05, { p: [0, (s * h) / 6, d] });
    }
    kit.box('rock', w + 0.4, 0.09, 0.16, { p: [0, -h / 2 - 0.13, T / 2 + 0.06] });
    if (shutters)
      for (const s of [-1, 1]) {
        const broken = kit.random() < 0.2;
        for (let i = 0; i < 3; i++) kit.box('planks', w / 6 - 0.01, h + 0.05, 0.035, { p: [s * (w / 2 + 0.16 + ((i + 0.5) * w) / 6), broken ? -0.1 : 0, T / 2 + 0.035], r: [0, 0, broken ? s * 0.13 : 0], tint: '#6f9590' });
      }
  });
}

function building(kit: Kit, b: Building, index: number) {
  const { x0, x1, z0, z1, base, door } = b;
  const h = b.height ?? 4;
  const top = base + h;
  const [cx, cz, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
  // Timber at the corners and along the top, proud of the plaster.
  for (const x of [x0, x1]) for (const z of [z0, z1]) kit.box('timber', 0.4, h - 0.1, 0.4, { p: [x, base + h / 2, z] });
  for (const z of [z0, z1]) kit.box('timber', w + 0.3, 0.24, 0.38, { p: [cx, top - 0.1, z] });
  for (const x of [x0, x1]) kit.box('timber', 0.38, 0.24, d + 0.3, { p: [x, top - 0.1, cz] });

  // The wall over the doorway, its lintel and jambs. High enough to jump under.
  const across = door.side === 'n' || door.side === 's';
  const dw = door.width ?? 1.6;
  const dx = across ? door.at : door.side === 'e' ? x1 : x0;
  const dz = across ? (door.side === 's' ? z1 : z0) : door.at;
  const head = base + 3.1;
  kit.at(dx, 0, dz, across ? 0 : PI / 2, () => {
    kit.box(index === 0 || index === 5 ? 'ashlar' : 'plaster', dw, top - head, T, { p: [0, (top + head) / 2, 0], world: true, tint: index === 0 || index === 5 ? 1 : COLOURS[index] });
    kit.box('timber', dw + 0.7, 0.28, T + 0.14, { p: [0, head, 0] });
    for (const s of [-1, 1]) kit.box('timber', 0.14, head - base, T + 0.1, { p: [s * (dw / 2 + 0.07), (head + base) / 2, 0] });
  });

  // Windows on each side, clear of the doorway.
  const y = base + min(2.1, h * 0.5);
  const side = (length: number, place: (t: number) => [number, number], yaw: number, own: boolean) => {
    const n = max(1, Math.floor(length / 3.6));
    for (let i = 0; i < n; i++) {
      const [x, z] = place((i + 0.5) / n);
      if (own && hypot(x - dx, z - dz) < dw / 2 + 1.1) continue;
      window_(kit, x, y, z, yaw, 0.95, 1.25, index !== 0 && index !== 4);
      if (h >= 6) window_(kit, x, base + h - 1.5, z, yaw, 0.95, 1.1, false);
    }
  };
  side(w, (t) => [x0 + t * w, z1], 0, door.side === 's');
  side(w, (t) => [x0 + t * w, z0], PI, door.side === 'n');
  side(d, (t) => [x1, z0 + t * d], PI / 2, door.side === 'e');
  side(d, (t) => [x0, z0 + t * d], -PI / 2, door.side === 'w');

  // The roof: two slopes over the longer way, gables at the ends, rafters showing under the eaves.
  const alongX = w >= d;
  const [run, span] = alongX ? [w, d] : [d, w];
  const rise = index === 4 ? span * 0.62 : span * 0.34;
  const over = 0.55;
  const slope = hypot(span / 2, rise) * (1 + (2 * over) / span);
  const angle = Math.atan2(rise, span / 2);
  kit.at(cx, top, cz, alongX ? 0 : PI / 2, () => {
    for (const s of [0, PI])
      kit.at(0, 0, 0, s, () => {
        const eave = span / 2 + over;
        const y0 = -over * Math.tan(angle) + 0.08;
        const sag = (i: number, j: number) => -0.09 * sin(PI * i) * sin(PI * (0.2 + 0.8 * j));
        const at = (i: number, j: number, lift: number) => [(i - 0.5) * (run + 2 * over), y0 + j * slope * sin(angle) + lift + sag(i, j), eave - j * slope * cos(angle)];
        kit.add('roof', gridGeometry(14, 6, (i, j) => [...at(i, j, 0.07), i * (run + 2 * over), j * slope]), { tint: 0.95 + 0.1 * (index % 2) });
        kit.add('planks', gridGeometry(14, 6, (i, j) => [...at(i, j, 0), i * (run + 2 * over), j * slope], true), { tint: 0.6 });
        for (const e of [0, 1]) {
          const [a, c] = [at(e, 0, 0.02), at(e, 1, 0.02)];
          kit.rod('timber', V(a[0], a[1], a[2]), V(c[0], c[1], c[2]), 0.09, 0.09, 5);
        }
        const n = Math.round(run / 0.9);
        for (let i = 0; i <= n; i++) {
          const [a, c] = [at(i / n, 0.01, -0.07), at(i / n, 0.32, -0.07)];
          kit.rod('timber', V(a[0], a[1], a[2]), V(c[0], c[1], c[2]), 0.055, 0.055, 4);
        }
      });
    kit.rod('roof', V(-run / 2 - over, rise + 0.12, 0), V(run / 2 + over, rise + 0.12, 0), 0.15, 0.15, 8);
    for (const e of [-1, 1]) {
      const g = new BufferGeometry();
      const x = e * (run / 2);
      g.setAttribute('position', new Float32BufferAttribute([x, 0, -span / 2, x, 0, span / 2, x, rise, 0], 3));
      g.setAttribute('uv', new Float32BufferAttribute([-span / 2, 0, span / 2, 0, 0, rise], 2));
      g.computeVertexNormals();
      kit.add(index === 0 || index === 5 ? 'ashlar' : 'plaster', g, { tint: index === 0 || index === 5 ? 1 : COLOURS[index] });
      kit.box('timber', 0.16, rise - 0.15, 0.2, { p: [e * (run / 2 + 0.03), rise / 2, 0] });
    }
    if (index === 1 || index === 3 || index === 6) {
      kit.box('ashlar', 0.8, rise + 1.5, 0.8, { p: [run * 0.28, (rise + 1.5) / 2, -span * 0.17], world: true });
      kit.box('rock', 1, 0.14, 1, { p: [run * 0.28, rise + 1.5, -span * 0.17] });
      kit.rod('roof', V(run * 0.28, rise + 1.5, -span * 0.17), V(run * 0.28, rise + 2, -span * 0.17), 0.17, 0.13, 10);
    }
  });
  // The chapel's bell, in an open frame astride the ridge.
  if (index === 4)
    kit.at(cx, top + rise, cz, alongX ? 0 : PI / 2, () => {
      const x = run * 0.3;
      for (const s of [-1, 1]) kit.box('timber', 0.18, 2.1, 0.18, { p: [x, 0.65, s * 0.55] });
      kit.box('timber', 0.34, 0.2, 1.6, { p: [x, 1.7, 0] });
      kit.add('iron', new LatheGeometry([[0, 0.55], [0.12, 0.52], [0.2, 0.2], [0.34, 0]].map(([a, c]) => new Vector2(a, c)).reverse(), 14), { p: [x, 1.05, 0] });
    });
}

/* ---------------------------------------------------------------- the cliff */

const wave = (x: number, y: number, k: number) => sin(x * 1.7 * k + y * 2.3 * k + k) * sin(y * 1.9 * k - x * 1.1 * k + 2.4 * k);

/** How far the rock stands back from its face, in metres: beds with ledges, upright joints, rough all over. Never negative. */
function carve(x: number, y: number) {
  const bent = y + 0.5 * wave(x * 0.13, y * 0.1, 1) + x * 0.03;
  const bed = Math.floor(bent / 1.35);
  const ft = bent / 1.35 - bed;
  const joint = x / (2 + 1.6 * abs(sin(bed * 12.9))) + sin(bed * 78.2) * 4 + 0.25 * wave(x * 0.4, y * 0.5, 1);
  const block = Math.floor(joint);
  const fx = joint - block;
  const id = abs(sin(block * 127.1 + bed * 311.7) * 43758.5) % 1;
  const crack = smooth(min(fx, 1 - fx), 0.07, 0.01) * 0.5 + smooth(min(ft, 1 - ft), 0.09, 0.01) * 0.35;
  return 0.12 + id * 0.5 + ft * 0.22 + crack + 0.07 * (1 + wave(x, y, 2.1)) + 0.03 * (1 + wave(x, y, 5.3));
}

/** The cliff either side of the road: up from the street, back in ledges, and higher the further it is from the road. */
function crag(kit: Kit) {
  for (const side of [-1, 1]) {
    const crest = (x: number) => LEVEL.cliff + 0.25 + 7 * smooth(x, 9, 30) + 0.9 * sin(x * 0.31 + side) * smooth(x, 8, 16);
    kit.add('rock', gridGeometry(210, 64, (i, j) => {
      // Denser near the road, where it is seen from close by.
      const x = 2.5 + 57.5 * (0.45 * i + 0.55 * i * i);
      const H = crest(x);
      const wall = 0.72;
      if (j < wall) {
        const k = j / wall;
        const y = 0.6 + (H - 0.6) * k;
        const lean = max(0, y - 6) * 0.42;
        const back = carve(x * side + 90, y);
        return [side * x, y, 24.12 + lean + back * smooth(x, 2.5, 3.4), x, y];
      }
      const k = (j - wall) / (1 - wall);
      const z = 24.12 + max(0, H - 6) * 0.42 + carve(x * side + 90, H) * smooth(x, 2.5, 3.4);
      return [side * x, H - (H - LEVEL.cliff + 0.05) * smooth(k, 0.25, 1) + 0.12 * wave(x * 0.6, k * 9, 1), z + (44 - z) * k, x, H + k * 16];
    }, side < 0));
    for (const [x, back, H, lean] of [[13, 5, 6.4, 1.5], [21, 6.5, 7.2, 1.9], [24.5, 5, 5.6, 1.4], [38, 7, 6.8, 1.7]] as const) palm(kit, side * (x + side), crest(x) - 0.4, 24 + back, H, lean, side > 0 ? 3.6 : 5.4);
  }
}

function palm(kit: Kit, x: number, y: number, z: number, H: number, lean: number, dir: number) {
  const trunk = Array.from({ length: 7 }, (_, i) => V(x + cos(dir) * lean * (i / 6) ** 1.7, y - 0.5 + H * (i / 6), z + sin(dir) * lean * (i / 6) ** 1.7));
  for (let i = 0; i < 6; i++) kit.rod('trunk', trunk[i], trunk[i + 1], 0.2 - i * 0.014, 0.186 - i * 0.014, 8);
  const top = trunk[6];
  const position: number[] = [];
  for (let f = 0; f < 15; f++) {
    const a = f * 2.4 + kit.vary(-0.15, 0.15);
    const rise = 1.1 - f * 0.11 + kit.vary(-0.1, 0.1);
    const length = kit.vary(2.4, 3);
    const out = V(cos(a), 0, sin(a));
    const across = V(-sin(a), 0, cos(a));
    const at = (t: number) => top.clone().addScaledVector(out, length * t * cos(rise * 0.7)).add(V(0, length * (sin(rise) * t - 0.62 * t * t * (1.1 - 0.3 * rise)), 0));
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      const [b, b2] = [at(t), at(min(1, t + 0.04))];
      const l = 0.78 * sin(PI * (0.12 + 0.84 * t)) ** 0.8;
      for (const s of [-1, 1]) {
        const e = b.clone().addScaledVector(across, s * l * 0.82).addScaledVector(out, l * 0.45).add(V(0, -l * kit.vary(0.22, 0.5), 0));
        for (const q of [b, b2, e]) position.push(q.x, q.y, q.z);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.computeVertexNormals();
  kit.add('leaf', g, { tint: kit.vary(0.8, 1.1) });
}

/* ---------------------------------------------------------------- the lighthouse and small things */

/** Adds UVs that wrap round the tower to a shape that has none. */
function wrapped(g: BufferGeometry, radius: number) {
  const p = g.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    let first = 0;
    for (let k = 0; k < 3; k++) {
      let a = Math.atan2(p.getX(i + k) - TOWER.x, p.getZ(i + k) - TOWER.z);
      if (k === 0) first = a;
      else if (a - first > PI) a -= 2 * PI;
      else if (first - a > PI) a += 2 * PI;
      uv.push(a * radius, p.getY(i + k));
    }
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

function flat(g: BufferGeometry) {
  const p = g.getAttribute('position');
  g.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getZ(i)]).flat(), 2));
  return g;
}

function lighthouse(kit: Kit) {
  kit.add('tower', wrapped(towerGeometry(), TOWER.radius));
  kit.add('street', flat(helixGeometry()), { tint: 1.1 });
  kit.add('planks', flat(lampFloorGeometry()));
  const top = LEVEL.island + TOWER.height;
  const [x, z] = [TOWER.x, TOWER.z];
  // Courses that stand proud, above head height, and the gallery rail outside the lamp room.
  for (const [y, r] of [[LEVEL.island + 4.2, 0.07], [LEVEL.island + 7.6, 0.07], [TOWER.lampRoom - 0.25, 0.16], [top, 0.14]] as const) kit.add('rock', new TorusGeometry(TOWER.radius + 0.02, r, 6, 40), { p: [x, y, z], r: [PI / 2, 0, 0] });
  kit.rod('rock', V(x, TOWER.lampRoom - 0.65, z), V(x, TOWER.lampRoom - 0.25, z), TOWER.radius + 0.1, TOWER.radius + 0.9, 32);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 2 * PI;
    const [px, pz] = [x + sin(a) * (TOWER.radius + 0.8), z + cos(a) * (TOWER.radius + 0.8)];
    kit.rod('iron', V(px, TOWER.lampRoom - 0.3, pz), V(px, TOWER.lampRoom + 0.8, pz), 0.025, 0.025, 5);
  }
  for (const y of [0.35, 0.8]) kit.add('iron', new TorusGeometry(TOWER.radius + 0.8, 0.03, 5, 40), { p: [x, TOWER.lampRoom + y, z], r: [PI / 2, 0, 0] });
  kit.add('iron', new ConeGeometry(TOWER.radius + 0.45, 2.4, 24), { p: [x, top + 1.2, z] });
  kit.add('iron', new SphereGeometry(0.28, 12, 8), { p: [x, top + 2.5, z] });
  kit.rod('iron', V(x, top + 2.5, z), V(x, top + 4.4, z), 0.04, 0.02, 5);
  // The iron of the lamp room's windows.
  const [step, mid] = [(2 * PI) / LAMP_WINDOWS.segments, TOWER.radius - TOWER.wall / 2];
  const ring = (n: number, y: number, r = mid) => V(x + sin(n * step) * r, TOWER.lampRoom + y, z + cos(n * step) * r);
  for (let i = 0; i < LAMP_WINDOWS.segments; i++) {
    if (i % LAMP_WINDOWS.every === 0) continue;
    for (const y of [LAMP_WINDOWS.sill + 0.02, LAMP_WINDOWS.transom, LAMP_WINDOWS.head - 0.02]) kit.rod('iron', ring(i, y), ring(i + 1, y), y === LAMP_WINDOWS.transom ? 0.018 : 0.035, undefined, 4);
    for (const n of i % LAMP_WINDOWS.every === 1 ? [i, i + 1] : [i + 1]) kit.rod('iron', ring(n, LAMP_WINDOWS.sill), ring(n, LAMP_WINDOWS.head), 0.026, 0.026, 4);
  }
  for (const p of PYLONS) {
    kit.rod('rock', V(p.x, LEVEL.island, p.z), V(p.x, LEVEL.island + 0.35, p.z), 0.45, 0.44, 12);
    kit.add('iron', new CylinderGeometry(0.26, 0.38, 2.5, 12), { p: [p.x, LEVEL.island + 1.55, p.z], tint: '#b98a4a' });
    kit.add('iron', new SphereGeometry(0.3, 14, 10), { p: [p.x, LEVEL.island + 2.95, p.z], tint: '#b98a4a' });
  }
}

function deadLantern(kit: Kit, x: number, y: number, z: number) {
  kit.add('glass', new CylinderGeometry(0.12, 0.1, 0.32, 6), { p: [x, y, z] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * PI;
    kit.rod('iron', V(x + sin(a) * 0.14, y - 0.2, z + cos(a) * 0.14), V(x + sin(a) * 0.17, y + 0.2, z + cos(a) * 0.17), 0.014, 0.014, 4);
  }
  kit.add('iron', new CylinderGeometry(0.18, 0.15, 0.05, 6), { p: [x, y - 0.22, z] });
  kit.add('iron', new ConeGeometry(0.25, 0.2, 6), { p: [x, y + 0.3, z] });
}

function furniture(kit: Kit) {
  for (const p of LAMP_POSTS) {
    kit.box('timber', 0.18, 3.8, 0.18, { p: [p.x, LEVEL.harbour + 1.9, p.z] });
    kit.box('timber', 0.95, 0.13, 0.13, { p: [p.x + 0.36, LEVEL.harbour + 3.7, p.z] });
    kit.rod('timber', V(p.x + 0.04, LEVEL.harbour + 3.1, p.z), V(p.x + 0.55, LEVEL.harbour + 3.66, p.z), 0.045, 0.045, 5);
    deadLantern(kit, p.x + 0.72, LEVEL.harbour + 3.2, p.z);
  }
  // The beacon: an iron basket on a stone foot.
  const [bx, by, bz] = [BEACON.x, LEVEL.harbour, BEACON.z];
  kit.rod('ashlar', V(bx, by, bz), V(bx, by + 0.9, bz), 0.66, 0.5, 16);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * PI;
    kit.rod('iron', V(bx + sin(a) * 0.34, by + 0.85, bz + cos(a) * 0.34), V(bx + sin(a) * 0.68, by + 2.45, bz + cos(a) * 0.68), 0.03, 0.03, 5);
  }
  for (const [y, r] of [[1.2, 0.42], [1.8, 0.55], [2.42, 0.68]]) kit.add('iron', new TorusGeometry(r, 0.035, 5, 22), { p: [bx, by + y, bz], r: [PI / 2, 0, 0] });

  for (const c of CARGO) (c.kind === 'crate' ? crate : barrel)(kit, c.x, LEVEL.harbour + (c.on ?? 0), c.z, c.w, c.yaw);

  mooring(kit);

  // Piles under the piers, and rope round their heads.
  for (const [x0, x1, z0] of [[4, 8, -34], [-30, -26, -26]])
    for (const x of [x0 - 0.2, x1 + 0.2])
      for (let z = z0 + 0.3; z < -15; z += 3.8) {
        kit.rod('timber', V(x, BOTTOM, z), V(x, LEVEL.harbour + 1.25, z), 0.17, 0.14, 9, { tint: 0.8 });
        for (const y of [0.98, 1.05]) kit.add('rope', new TorusGeometry(0.17, 0.035, 5, 12), { p: [x, LEVEL.harbour + y, z], r: [PI / 2, 0, 0] });
      }
}

function crate(kit: Kit, x: number, y: number, z: number, w: number, yaw: number) {
  kit.at(x, y + w / 2, z, yaw, () => {
    const tint = kit.vary(0.8, 1.1);
    const n = Math.round(w / 0.2);
    kit.box('iron', w - 0.16, w - 0.16, w - 0.16, { tint: 0.1 });
    for (let i = 0; i < n; i++) {
      const o = ((i + 0.5) / n - 0.5) * (w - 0.04);
      const k = (w - 0.04) / n - 0.015;
      for (const s of [-1, 1]) {
        kit.box('crate', w - 0.06, k, 0.035, { p: [0, o, s * (w / 2 - 0.056)], tint: tint * kit.vary(0.8, 1.1) });
        kit.box('crate', 0.035, k, w - 0.06, { p: [s * (w / 2 - 0.056), o, 0], tint: tint * kit.vary(0.8, 1.1) });
      }
      kit.box('crate', w - 0.06, 0.035, k, { p: [0, w / 2 - 0.045, o], tint: tint * kit.vary(0.8, 1.1) });
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        kit.box('crate', w, 0.1, 0.075, { p: [0, a * (w / 2 - 0.05), b * (w / 2 - 0.03)], tint: tint * 0.9 });
        kit.box('crate', 0.075, 0.1, w, { p: [a * (w / 2 - 0.03), b * (w / 2 - 0.05), 0], tint: tint * 0.9 });
        kit.box('crate', 0.1, w, 0.1, { p: [a * (w / 2 - 0.038), 0, b * (w / 2 - 0.038)], tint });
      }
    for (const s of [-1, 1]) {
      kit.box('crate', (w - 0.2) * Math.SQRT2, 0.1, 0.04, { p: [0, 0, s * (w / 2 - 0.022)], r: [0, 0, (PI / 4) * s], tint: tint * 0.95 });
      kit.box('crate', 0.04, 0.1, (w - 0.2) * Math.SQRT2, { p: [s * (w / 2 - 0.022), 0, 0], r: [(PI / 4) * s, 0, 0], tint: tint * 0.95 });
    }
  });
}

function barrel(kit: Kit, x: number, y: number, z: number, w: number, yaw: number) {
  const H = 1.02;
  const R = (t: number) => (w / 2) * (0.77 + 0.23 * sin(PI * t));
  kit.at(x, y + H / 2, z, yaw, () => {
    kit.add('barrel', gridGeometry(36, 8, (i, j) => [cos(i * 2 * PI) * R(j), (j - 0.5) * H, -sin(i * 2 * PI) * R(j), j * H + 3, i * 16 * 0.25]));
    kit.add('barrel', new CylinderGeometry(R(0.95) - 0.01, R(0.95) - 0.01, 0.02, 20), { p: [0, H / 2 - 0.05, 0], tint: 0.8 });
    for (const t of [0.07, 0.28, 0.72, 0.93]) kit.add('iron', new CylinderGeometry(R(t + 0.03) + 0.008, R(t - 0.03) + 0.008, 0.06, 28, 1, true), { p: [0, (t - 0.5) * H, 0] });
  });
}

/* ---------------------------------------------------------------- the wreck */

/** The review page's ship, half its size, stripped, broken and heeled over where the greybox wreck stood. Its collider is unchanged. */
function wreck(kit: Kit) {
  const L = WRECK.depth + 0.6;
  const beam = (u: number) => (WRECK.width / 2 - 0.1) * (0.72 + 0.28 * smooth(u, 0, 0.36)) * (u > 0.56 ? max(0, 1 - ((u - 0.56) / 0.44) ** 2.5) ** 0.62 : 1);
  const rail = (u: number) => 1.35 + 0.75 * smooth(0.4 - u, 0, 0.4) + 0.5 * smooth(u, 0.6, 1) + 0.45 * smooth(0.33 - u, 0, 0.03);
  const hull = (u: number, s: number, side: number, out = 0) => {
    const fine = max(smooth(u, 0.72, 1), 0.75 * smooth(0.2 - u, 0, 0.2));
    const width = beam(u) * s ** (0.3 + 0.65 * fine) * (1 - 0.13 * smooth(s, 0.62, 1)) + out;
    return V(side * width, -1.3 + (rail(u) + 1.3) * s, -L / 2 + L * u + (s - 0.55) * 1.4 * smooth(u, 0.74, 1));
  };
  // Boards are missing: the hull stops short here and there, in ragged steps.
  const broken = (u: number, side: number) => (side > 0 && u > 0.42 && u < 0.62 ? 0.5 + 0.22 * abs(sin(u * 90)) : 1);
  const tilt = new Quaternion().setFromEuler(new Euler(0.07, 0, -0.26));
  kit.at(WRECK.x, LEVEL.sand + 0.75, WRECK.z, WRECK.rotation, () => {
    for (const side of [-1, 1]) {
      for (const [out, tint, flip] of [[0, 1, side > 0], [-0.07, 0.6, side < 0]] as const)
        kit.add('hull', gridGeometry(80, 20, (i, j) => {
          const p = hull(i, j * broken(i, side), side, out * min(1, beam(i) * 3));
          return [p.x, p.y, p.z, p.z + 20, j * broken(i, side) * 3.4];
        }, flip), { tint });
      for (const [s, r] of [[0.5, 0.04], [0.68, 0.05], [0.84, 0.045], [1, 0.07]])
        for (const [a, b] of side > 0 && s > 0.5 ? [[0, 0.41], [0.63, 1]] : [[0, 1]]) kit.tube('timber', Array.from({ length: 30 }, (_, i) => hull(a + ((b - a) * i) / 29, s, side, 0.01)), r, 60, 5);
      // Bare ribs where the boards have gone.
      for (let u = 0.44; u < 0.62; u += 0.045) kit.tube('timber', Array.from({ length: 8 }, (_, i) => hull(u, 0.3 + (0.62 * i) / 7, 1, -0.05)), 0.05, 12, 5);
    }
    kit.add('hull', gridGeometry(6, 14, (i, j) => {
      const p = hull(0, max(j, 0.001), 1);
      return [(i - 0.5) * 2 * p.x, p.y, p.z, i * 3, j * 3];
    }));
    kit.add('planks', gridGeometry(30, 4, (i, j) => {
      const u = 0.01 + 0.94 * i;
      const p = hull(u, 0.72, 1, -0.08);
      return [(j - 0.5) * 2 * max(0, p.x), p.y - 0.1 + (u > 0.44 && u < 0.6 ? -0.25 * abs(sin(j * 7 + i * 20)) : 0), p.z, p.z + 20, j * 3];
    }), { tint: 0.8 });
    // Masts: one snapped, one leaning, with what is left of the rigging.
    kit.rod('timber', V(0, 0.2, 2.6), V(0.1, 5.8, 2.9), 0.14, 0.09, 10);
    kit.rod('timber', V(0, 0.2, -1), V(0, 2.6, -1.1), 0.16, 0.14, 10);
    kit.rod('timber', V(-1.7, 4.2, 2.9), V(1.7, 4.7, 2.7), 0.06, 0.05, 7);
    for (const side of [-1, 1]) {
      const [lo, hi] = [[0.68, 0.71, 0.74], [-0.1, 0, 0.1]].map((l, k) => l.map((n) => (k === 0 ? hull(n, 1, side, 0.05) : V(0.08 + side * 0.08, 4.3, 2.8 + n))));
      lo.forEach((a, i) => kit.rod('rope', a, hi[i], 0.016, 0.014, 4));
      for (let k = 1; k < 9; k++) kit.rod('rope', lo[0].clone().lerp(hi[0], k / 9), lo[2].clone().lerp(hi[2], k / 9), 0.01, 0.01, 3);
    }
    const bow = hull(1, 0.95, 1);
    kit.rod('timber', V(0, bow.y - 0.3, bow.z - 0.8), V(0.1, bow.y + 1, bow.z + 1.8), 0.11, 0.05, 8);
  }, tilt);
}

export function buildTown() {
  const kit = new Kit(21);
  ground(kit);
  walls(kit);
  crag(kit);
  lighthouse(kit);
  furniture(kit);
  wreck(kit);
  return kit.merged();
}
