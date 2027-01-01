/**
 * The harbour's lifeboat, built in code: clinker planks, white with a red band and a blue-grey bottom, five benches, two pairs
 * of oars laid along them, and a storm lantern on a post at the stern. Its keel is at y = 0, its bow toward -Z.
 */
import { CatmullRomCurve3, Group, Mesh, TorusGeometry, TubeGeometry, type BufferGeometry, type Material, type Vector3 } from 'three';
import { BOAT, MOORING } from '../boat/boat.config';
import { gridGeometry, Kit, V } from './kit';
import type { MaterialName } from './materials';
import { stormLantern } from './stormLantern';

const { length: L, beam: B } = BOAT;
const DEPTH = 0.82;
const SHEER = 0.42;
const STRAKES = 7;
const [WHITE, RED, BLUE] = ['#8d8a7e', '#54201a', '#2e414b'];

const EDGE = 1e-3;
/** Half its width at the rail, and the heights of rail and keel, `t` of the way from bow to stern. */
const half = (t: number) => (B / 2) * Math.sin(Math.PI * Math.min(1 - EDGE, Math.max(EDGE, t))) ** 0.6;
const rail = (t: number) => DEPTH + SHEER * (2 * t - 1) ** 2;
const keel = (t: number) => 0.28 * Math.abs(2 * t - 1) ** 4;
const along = (t: number) => (t - 0.5) * L;
/** Across the skin: `s` from the keel, 0, to the rail, 1. */
const skin = (t: number, s: number) => {
  const a = (s * Math.PI) / 2;
  return [half(t) * Math.sin(a) ** 0.82, keel(t) + (rail(t) - keel(t)) * (0.12 * s + 0.88 * (1 - Math.cos(a)))];
};

function hull(k: Kit) {
  const tube = (material: MaterialName, points: Vector3[], r: number, segments: number, sides: number) =>
    k.add(material, new TubeGeometry(new CatmullRomCurve3(points), segments, r, sides));
  for (let n = 0; n < STRAKES; n++)
    for (const side of [-1, 1]) {
      const tint = n === STRAKES - 2 ? RED : n < 2 ? BLUE : WHITE;
      k.add('plaster', gridGeometry(18, 1, (i, j) => {
        const [x, y] = skin(i, Math.max(0, n - 0.18 + j * 1.18) / STRAKES);
        // Each plank's lower edge laps over the one below.
        const out = 0.03 * (1 - j) * Math.min(1, half(i) * 4);
        return [side * (x + out), y - out * 0.3, along(i), i * L, n * 0.23 + j * 0.2];
      }, side > 0), { tint });
    }
  for (const side of [-1, 1]) {
    const line = (s: number, out: number, n: number) => Array.from({ length: n }, (_, i) => {
      const [x, y] = skin(i / (n - 1), s);
      return V(side * (x + out), y + out, along(i / (n - 1)));
    });
    tube('timber', line(1, 0.015, 15), 0.04, 16, 4);
    // The lifeline, looped along the side.
    const loops: Vector3[] = [];
    const held = line(0.86, 0.05, 11);
    for (let i = 1; i < 10; i++) {
      loops.push(held[i]);
      if (i < 9) loops.push(held[i].clone().add(held[i + 1]).multiplyScalar(0.5).add(V(0, -0.15, 0)));
    }
    tube('rope', loops, 0.012, 24, 3);
    for (const t of [0.17, 0.33, 0.5, 0.67, 0.83])
      tube('timber', [0.3, 0.65, 0.98].map((s) => {
        const [x, y] = skin(t, s);
        return V(side * (x - 0.02), y + 0.02, along(t));
      }), 0.022, 4, 3);
  }
  tube('timber', Array.from({ length: 9 }, (_, i) => V(0, keel(i / 8) - 0.03, along(i / 8))), 0.05, 8, 4);
  for (const [t, out] of [[0, -0.05], [1, 0.05]]) k.rod('timber', V(0, keel(t) - 0.03, along(t)), V(0, rail(t) + 0.14, along(t) + out), 0.06, 0.05, 6);
  for (let i = -2; i <= 2; i++) k.box('planks', 0.17, 0.025, L * 0.66, { p: [i * 0.18, 0.2, 0], tint: 0.9 });
}

export function lifeboat(materials: Record<MaterialName, Material>) {
  const k = new Kit(4);
  hull(k);
  for (const z of [-2.2, -1.1, 0, 1.1, 2.2]) k.box('planks', 2 * half(z / L + 0.5) - 0.12, 0.045, 0.26, { p: [0, 0.56, z] });
  // The oars, laid along the benches, and the iron pins they work in.
  for (const [i, s] of [-1, 1, -1, 1].entries()) {
    const z = -1.6 + i * 0.5;
    const x = s * (0.42 + (i >> 1) * 0.12);
    k.rod('timber', V(x, 0.62, z - 1.4), V(x, 0.64, z + 1.7), 0.026, 0.026, 5);
    k.box('planks', 0.16, 0.03, 0.72, { p: [x, 0.63, z - 1.7], tint: 1.2 });
  }
  for (const z of [-1.7, -0.6, 0.5, 1.6]) for (const s of [-1, 1]) k.rod('iron', V(s * half(z / L + 0.5), rail(z / L + 0.5), z), V(s * half(z / L + 0.5), rail(z / L + 0.5) + 0.13, z), 0.02, 0.02, 4);
  // The lantern's post and arm, and a coil of rope.
  k.rod('timber', V(0, 0.45, 3.05), V(0, 2.2, 3.2), 0.04, 0.035, 6);
  k.rod('iron', V(0, 2.17, 3.2), V(0, 2.17, 2.84), 0.014, 0.014, 4);
  k.add('rope', new TorusGeometry(0.2, 0.05, 5, 12), { p: [0.05, 0.27, -2.75], r: [Math.PI / 2, 0, 0] });

  const group = new Group();
  const parts: BufferGeometry[] = [];
  for (const [name, geometry] of k.merged()) {
    parts.push(geometry);
    const mesh = new Mesh(geometry, materials[name]);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const triangles = parts.reduce((n, g) => n + g.getAttribute('position').count / 3, 0);
  const lantern = stormLantern();
  lantern.group.position.set(0, 1.76, 2.86);
  group.add(lantern.group);
  return {
    group,
    triangles,
    burn(time: number) {
      lantern.burn(time, 1);
    },
    dispose() {
      parts.forEach((g) => g.dispose());
      lantern.dispose();
    },
  };
}

/** The stern lantern's light, in the boat. */
export const STERN = { x: 0, y: 1.95, z: 2.7 } as const;
/** The top of the mooring post that carries a lantern: the boat itself lies hidden behind the wall at low tide. */
export const BECKONS = { x: MOORING.x0 + 0.1, y: MOORING.level + 1.25, z: MOORING.z } as const;

/** The gap in the quay wall: a post at each side and a rope across, low enough to step over. */
export function mooring(kit: Kit) {
  const { x0, x1, z, level } = MOORING;
  for (const x of [x0 + 0.1, x1 - 0.1]) {
    kit.rod('timber', V(x, level - 1.6, z), V(x, level + 1.25, z), 0.13, 0.11, 8);
    kit.add('rope', new TorusGeometry(0.125, 0.03, 5, 10), { p: [x, level + 0.72, z], r: [Math.PI / 2, 0, 0] });
  }
  kit.tube('rope', Array.from({ length: 7 }, (_, i) => V(x0 + 0.1 + ((x1 - x0 - 0.2) * i) / 6, level + 0.72 - 0.24 * Math.sin((Math.PI * i) / 6), z)), 0.022, 14, 5);
  kit.box('planks', x1 - x0 + 0.1, 0.09, 0.55, { p: [(x0 + x1) / 2, level + 0.03, z] });
}
