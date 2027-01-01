/** Draws the staff from live.ts and moves their limbs. Orderlies and the Matron are original geometry made here in code. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, DoubleSide, Euler, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, Vector3, type Material } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useApp } from '../../core/appStore';
import { makeRig, pose, type Rig } from '../level01/bugRig';
import { combatEvents } from '../level01/combatEvents';
import { Forms } from './forms';
import { live } from './live';
import { MATRON, ORDERLIES, ORDERLY, SUTURES, SCARES } from './ward.config';
import { depthFirst, skipDarkLights } from './thrift';

const CLOTH = '#4e5650', SHADE = '#353d38', HOLLOW = '#020303', LEATHER = '#241a14';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const pivot = (y: number, x: number, mesh: Mesh) => { const g = new Group(); g.position.set(x, y, 0); g.add(mesh); return g; };

interface Body { root: Group; torso: Group; arms: [Group, Group]; fore: [Group, Group]; legs: [Group, Group]; head: Group; material: MeshStandardMaterial; flash: number; gait: number; last: { x: number; z: number } }

type Profile = readonly (readonly [number, number])[];
const near = (d: number, wide: number) => Math.exp(-(d * d) / (2 * wide * wide));
const mix = (to: string) => { const c = new Color(to); return (into: Color, k: number) => into.lerp(c, clamp(k)); };

/** Weave and creases, as height only: the colour stays on the vertices. One small canvas for everyone. */
function clothTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.fillStyle = '#808080';
  x.fillRect(0, 0, size, size);
  // Long soft creases, then the threads.
  for (let i = 0; i < 90; i++) {
    const [a, b, turn, long] = [random() * size, random() * size, random() * 0.9 - 0.45 + (random() > 0.75 ? 1.4 : 0), 50 + random() * 150];
    x.strokeStyle = random() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.13)';
    x.lineCap = 'round';
    for (const w of [15, 8, 3]) for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(a + ox, b + oy);
      x.quadraticCurveTo(a + ox + Math.sin(turn) * long * 0.5 + 9, b + oy + long * 0.5, a + ox + Math.sin(turn) * long, b + oy + Math.cos(turn) * long);
      x.stroke();
    }
  }
  for (let i = 0; i < size; i += 4) { x.fillStyle = `rgba(0,0,0,${0.05 + random() * 0.06})`; x.fillRect(i, 0, 2, size); x.fillRect(0, i, size, 2); }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(1.7, 1.7);
  t.anisotropy = 4;
  return t;
}

const TUNIC: Profile = [[0.34, -0.66], [0.3, -0.36], [0.235, -0.02], [0.25, 0.16], [0.268, 0.33], [0.238, 0.46], [0.16, 0.54], [0.115, 0.6], [0.128, 0.67]];
function orderlyForms() {
  // A buttoned tunic standing up with nobody in it: dark inside the collar and the cuffs.
  const stain = mix('#1d1712');
  const torso = new Forms().turned(CLOTH, TUNIC, 0.1, 8, 72, 0.72, { torn: 0.05, tint: (x, y, z, c) => stain(c, near(y + 0.62, 0.1) * 0.7 + near(Math.hypot(x + 0.1, y - 0.02), 0.09) * (z < 0 ? 0.85 : 0)) })
    .add(new Forms().turned(HOLLOW, [[0.01, 0.5], [0.09, 0.53], [0.108, 0.62]], 0, 0, 24, 0.72).build(), HOLLOW)
    // Belt and buckle, the placket, a collar standing open, one pocket.
    .turned(LEATHER, TUNIC, 0.1, 8, 72, 0.72, { low: -0.055, high: 0.03, out: 0.012 }).ring('#6d6650', 0, -0.012, -0.196, 0.026, 0.006)
    .turned(SHADE, TUNIC, 0.1, 8, 10, 0.72, { low: 0.05, high: 0.55, out: 0.008, arc: 0.24, facing: -0.1 })
    .turned(SHADE, TUNIC, 0.1, 8, 40, 0.72, { low: 0.575, high: 0.68, out: 0.012, arc: 5.6, facing: Math.PI })
    .turned(SHADE, TUNIC, 0.1, 8, 10, 0.72, { low: 0.2, high: 0.31, out: 0.009, arc: 0.42, facing: 0.62 });
  for (let i = 0; i < 5; i++) torso.blob('#8b8a78', 0.02, 0.09 + i * 0.09, -0.212 - (i === 2 || i === 3 ? 0.004 : 0) + (i === 4 ? 0.012 : 0), 0.011, 0.011, 0.006);
  // Restraint straps, undone, hang from the belt.
  for (const [x, z, l] of [[-0.2, -0.11, 0.36], [0.22, 0.06, 0.44]] as const) torso.box(LEATHER, x * 1.13, -0.04 - l / 2, z * 1.2, 0.034, l, 0.007, [0.05, 0.6 * Math.sign(x), x * 0.35]).ring('#6d6650', x * 1.13 + x * 0.35 * l * 0.5, -0.05 - l, z * 1.2, 0.022, 0.004);
  // The cap floats where a head would be.
  const head = new Forms().turned(SHADE, [[0.122, 0.235], [0.128, 0.3], [0.17, 0.345], [0.165, 0.375], [0.09, 0.388], [0.005, 0.385]], 0.03, 5, 40, 1.08)
    .turned(LEATHER, [[0.124, 0.24], [0.129, 0.262], [0.13, 0.275]], 0, 0, 40, 1.1, { out: 0.003 })
    .turned(HOLLOW, [[0.12, 0.24], [0.1, 0.29], [0.005, 0.3]], 0, 0, 28, 1.06)
    .add(new SphereGeometry(0.14, 24, 4, 0, Math.PI, 1.2, 0.35).scale(1, 0.55, 1.05).rotateY(Math.PI).toNonIndexed(), LEATHER, [0, 0.213, -0.05]).blob('#8b8a78', 0, 0.305, -0.148, 0.014, 0.018, 0.006);
  const upper = new Forms().turned(CLOTH, [[0.066, -0.36], [0.08, -0.22], [0.1, -0.05], [0.094, 0.04], [0.05, 0.1], [0.005, 0.115]], 0.13, 5, 28);
  const lower = new Forms().turned(CLOTH, [[0.092, -0.33], [0.08, -0.22], [0.074, -0.08], [0.068, 0.03]], 0.13, 5, 28, 1, { torn: 0.03 })
    .turned(SHADE, [[0.092, -0.33], [0.088, -0.28], [0.082, -0.24]], 0.05, 5, 28, 1, { out: 0.006 }).turned(HOLLOW, [[0.005, -0.27], [0.06, -0.275], [0.086, -0.318]], 0, 0, 20)
    // What it carries, held by nothing.
    .tube(LEATHER, 0, -0.45, 0, 0.021, 0.3, undefined, 0.016, 14).ring('#6d6650', 0, -0.34, 0, 0.019, 0.005, [Math.PI / 2, 0, 0]).blob(LEATHER, 0, -0.6, 0, 0.025, 0.03, 0.025);
  const leg = new Forms().turned(SHADE, [[0.108, -0.79], [0.088, -0.56], [0.092, -0.4], [0.112, -0.16], [0.125, 0.04]], 0.12, 5, 28, 1, { torn: 0.03 })
    .turned(LEATHER, [[0.062, -0.875], [0.06, -0.8], [0.068, -0.7]], 0.03, 5, 20).blob(LEATHER, 0, -0.855, -0.075, 0.056, 0.042, 0.13).box('#0f0b09', 0, -0.885, -0.055, 0.1, 0.02, 0.25);
  return { torso: torso.build(), head: head.build(), upper: upper.build(), lower: lower.build(), leg: leg.build() };
}

const GOWN: Profile = [[0.6, -1.5], [0.5, -1.15], [0.36, -0.55], [0.205, -0.02], [0.235, 0.18], [0.265, 0.34], [0.235, 0.47], [0.11, 0.58], [0.066, 0.68], [0.06, 0.84]];
const SKIN = '#4c483f', WRAP = '#5f5a4a';
/** A gaunt face, eyes under a bandage: a ball with everything pushed in or drawn out of it. Front is -z. */
function face(f: Forms) {
  const dark = mix('#130807'), hollow = mix('#3d3a35'), wrap = mix(WRAP), hair = mix('#26241f'), seep = mix('#3a1a12');
  const band = (y: number) => clamp((0.047 - Math.abs(y - 0.04)) * 160);
  const scalp = (y: number, z: number) => clamp((y - 0.085 + z * 0.75) * 60) * (1 - band(y));
  f.sculpt(SKIN, (d) => {
    const { x, y, z } = d;
    const side = Math.abs(x);
    const front = clamp(-z * 1.6);
    const wrapped = clamp((0.3 - Math.abs(y - 0.24)) * 12);
    let out = 0.07 * near(y - 0.45, 0.3) * front;                                           // brow
    out += (0.055 * near(side - 0.56, 0.16) * near(y + 0.02, 0.14)) * front;                // cheekbones
    out -= (0.15 * near(side - 0.5, 0.17) * near(y + 0.42, 0.2)) * front;                   // hollow cheeks
    out -= 0.05 * near(side - 0.95, 0.16) * near(y - 0.35, 0.25);                           // temples
    out += (0.07 * near(x, 0.2) * near(y + 0.93, 0.16) + 0.03 * near(side - 0.42, 0.16) * near(y + 0.78, 0.14)) * front; // jaw
    const nose = near(x, 0.075 + 0.05 * near(y + 0.14, 0.1)) * clamp((y + 0.22) * 14) * clamp((0.42 - y) * 2.2) * front;
    out += 0.27 * nose * (1 - wrapped * 0.45);
    out -= 0.12 * near(side - 0.33, 0.13) * near(y - 0.2, 0.12) * front * (1 - wrapped);     // sockets
    out += 0.03 * near(x, 0.17) * near(y + 0.68, 0.05) * front;                              // lower lip
    out -= 0.26 * near(x, 0.2) * near(y + 0.54 + x * x * 1.3, 0.095) * front;                // the mouth, open and turned down
    d.set(x * 0.1 * (1 - 0.2 * clamp(-y)), y * 0.175, z * (z < 0 ? 0.118 : 0.128)).multiplyScalar(1 + out);
    const b = band(d.y);
    // Strips laid over one another, not quite level; and hair scraped back.
    const strip = 0.5 + 0.5 * Math.sin((d.y + d.x * 0.18) * 260 + Math.sin(d.z * 30));
    d.multiplyScalar(1 + b * (0.05 + 0.035 * strip) + scalp(d.y, d.z) * (0.05 + 0.014 * Math.sin(d.x * 420)));
    return d;
  }, (x, y, z, c) => {
    const front = z < -0.04 ? 1 : 0;
    hollow(c, 0.75 * near(Math.abs(x) - 0.052, 0.018) * near(y + 0.07, 0.03) * front);
    dark(c, 1.7 * near(x, 0.019) * near(y + 0.093 + x * x * 26, 0.0135) * front);
    hair(c, scalp(y, z));
    wrap(c, band(y));
    // The edge of each strip is grey; and where the eyes were, it has come through, and run.
    dark(c, 0.5 * band(y) * clamp(Math.sin((y + x * 0.18) * 260 + Math.sin(z * 30)) * -4 - 2.6));
    seep(c, 0.85 * front * near(Math.abs(x) - 0.038, 0.0035) * clamp((0.02 - y) * 60) * clamp((y + 0.075) * 40));
    seep(c, 1.15 * front * near(Math.abs(x) - 0.036, 0.013) * near(y - 0.034 + Math.max(0, 0.02 - y) * 0.6, 0.016));
  }, 128, 96);
}
/** A long hand hanging from y: palm, thumb, four jointed fingers a little curled. */
function hand(f: Forms, y: number) {
  const NAIL = '#4d4433';
  f.blob(SKIN, 0, y - 0.05, -0.004, 0.036, 0.066, 0.018);
  for (let k = 0; k < 5; k++) {
    const thumb = k === 4;
    const long = thumb ? 0.075 : [0.1, 0.115, 0.108, 0.088][k];
    const lean = thumb ? 0.6 : (k - 1.5) * 0.09;
    const p = new Vector3(thumb ? 0.03 : (k - 1.5) * 0.019, y - (thumb ? 0.035 : 0.1), -0.006);
    let curl = thumb ? 0.3 : 0.12;
    for (let j = 0; j < 3; j++) {
      const l = long * [1, 0.8, 0.62][j], r = [0.0088, 0.0074, 0.006][j];
      const step = new Vector3(0, -l, 0).applyEuler(new Euler(curl, 0, lean));
      const mid = p.clone().addScaledVector(step, 0.5);
      f.blob(SKIN, p.x, p.y, p.z, r * 1.35, r * 1.35, r * 1.35, undefined, 8).tube(j === 2 ? NAIL : SKIN, mid.x, mid.y, mid.z, r * (j === 2 ? 0.25 : 0.82), l, [curl, 0, lean], r, 8);
      p.add(step);
      curl += 0.24;
    }
  }
}
function matronForms() {
  const DRESS = '#1c2221', APRON = '#625f52';
  const old = mix('#2a1710'), damp = mix('#0c0f0e');
  const stained = (x: number, y: number, z: number, c: Color) => { old(c, 0.9 * near(Math.hypot(x - 0.06, (y + 0.42) * 0.6), 0.1) + 0.8 * near(Math.hypot(x + 0.13, (y + 0.8) * 0.5), 0.07) + 0.55 * near(Math.hypot(x + 0.05, y - 0.22), 0.06) + 0.4 * clamp((-1.05 - y) * 4) * (0.6 + 0.4 * Math.sin(x * 40 + z * 9))); };
  const cut = [0.085, 11, 96, 0.8] as const;
  const torso = new Forms().turned(DRESS, GOWN, ...cut, { high: 0.69, torn: 0.09, tint: (_x, y, _z, c) => damp(c, clamp((-0.9 - y) * 1.4)) })
    // The apron goes round her with the dress, skirt and bib, and is tied behind.
    .turned(APRON, GOWN, ...cut, { low: -1.3, high: -0.01, out: 0.014, arc: 2.3, torn: 0.06, tint: stained })
    .turned(APRON, GOWN, ...cut, { low: 0, high: 0.4, out: 0.012, arc: 1.25, tint: stained })
    .turned(APRON, GOWN, ...cut, { low: -0.045, high: 0.04, out: 0.02 })
    .turned(WRAP, GOWN, 0, 0, 40, 0.8, { low: 0.63, high: 0.72, out: 0.012 })
    .turned(SKIN, [[0.064, 0.66], [0.052, 0.74], [0.056, 0.86]], 0.05, 5, 28);
  for (const s of [-1, 1]) torso.box(APRON, s * 0.14, 0.44, -0.12, 0.045, 0.2, 0.01, [0.65, 0, s * 0.25]).box(APRON, s * 0.05, -0.3, 0.22 + 0.03, 0.05, 0.5, 0.008, [-0.12, 0, s * 0.12]);
  for (let i = 0; i < 3; i++) torso.blob('#8f8a72', 0, 0.44 + i * 0.05, -0.19 + i * 0.043, 0.009, 0.009, 0.006);
  // Keys, scissors and a stopped watch hang from her belt.
  torso.ring('#8a7746', 0.2, -0.1, -0.16, 0.036, 0.005, [0, 0.5, 0]);
  for (const k of [-1, 0, 1]) torso.tube('#8a7746', 0.2 + k * 0.018, -0.19, -0.17, 0.005, 0.12, [0, 0, k * 0.16], 0.005, 8).box('#8a7746', 0.211 + k * 0.028, -0.24, -0.17, 0.022, 0.022, 0.004);
  for (const s of [-1, 1]) torso.tube('#7d8380', -0.2 + s * 0.012, -0.21, -0.17, 0.003, 0.2, [0, 0, s * 0.09], 0.009, 8).ring('#7d8380', -0.2 - s * 0.018, -0.1, -0.165, 0.018, 0.004);
  torso.blob('#8f8a72', -0.11, 0.3, -0.225, 0.024, 0.024, 0.008);
  const head = new Forms();
  face(head);
  // Large ears, bared to listen.
  for (const s of [-1, 1]) head.blob(SKIN, s * 0.108, 0.02, 0.012, 0.01, 0.05, 0.03, [0.15, s * 0.45, 0]).ring(SKIN, s * 0.119, 0.026, 0.014, 0.031, 0.0075, [0.15, Math.PI / 2 + s * 0.45, 0]).blob('#2b2521', s * 0.118, 0.015, 0.008, 0.005, 0.016, 0.011, [0.15, s * 0.45, 0]);
  // A folded cap, and its veil down her back.
  head.turned(APRON, [[0.1, 0.105], [0.106, 0.14], [0.1, 0.185], [0.075, 0.208], [0.005, 0.214]], 0.03, 7, 48, 1.12).turned(APRON, [[0.107, 0.112], [0.113, 0.145], [0.119, 0.175], [0.13, 0.208]], 0.02, 5, 48, 1.1, { arc: 3, torn: 0.004 }).turned(DRESS, [[0.11, 0.125], [0.114, 0.14], [0.117, 0.152]], 0, 0, 48, 1.1, { out: 0.003, arc: 3 })
    .turned(APRON, [[0.22, -0.5], [0.175, -0.3], [0.142, -0.08], [0.124, 0.1], [0.108, 0.18]], 0.1, 9, 48, 1, { arc: 1.9, facing: Math.PI, torn: 0.08, tint: (_x, y, _z, c) => old(c, 0.6 * clamp((-0.25 - y) * 4)) });
  const upper = new Forms().turned(DRESS, [[0.056, -0.55], [0.062, -0.38], [0.075, -0.2], [0.115, -0.03], [0.1, 0.07], [0.05, 0.13], [0.005, 0.14]], 0.12, 6, 32);
  const lower = new Forms().turned(DRESS, [[0.066, -0.14], [0.062, -0.05], [0.052, 0.04]], 0.1, 6, 28).turned(WRAP, [[0.07, -0.15], [0.071, -0.12], [0.068, -0.085]], 0.05, 5, 28, 1, { out: 0.004 })
    .turned(SKIN, [[0.022, -0.67], [0.021, -0.6], [0.027, -0.42], [0.037, -0.22], [0.034, -0.08]], 0.05, 3, 20, 0.85).turned(WRAP, [[0.027, -0.6], [0.03, -0.55], [0.032, -0.47]], 0.09, 4, 20, 0.9, { out: 0.003 });
  hand(lower, -0.65);
  return { torso: torso.build(), head: head.build(), upper: upper.build(), lower: lower.build(), leg: new Forms().tube(DRESS, 0, -0.5, 0, 0.05, 0.1).build() };
}

type Set3 = ReturnType<typeof orderlyForms>;
function assemble(g: Set3, cloth: CanvasTexture, hip: number, shoulder: number, wide: number, elbow: number, neck: number): Body {
  const material = skipDarkLights(new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide, bumpMap: cloth, bumpScale: 2.2 }));
  const mesh = (geometry: Set3['torso']) => depthFirst(new Mesh(geometry, material));
  const root = new Group();
  const torso = new Group();
  torso.position.y = hip;
  torso.add(mesh(g.torso));
  const head = pivot(neck, 0, mesh(g.head));
  torso.add(head);
  const fore = [0, 1].map(() => pivot(-elbow, 0, mesh(g.lower))) as [Group, Group];
  const arms = [-1, 1].map((s, i) => { const a = pivot(shoulder, s * wide, mesh(g.upper)); a.add(fore[i]); torso.add(a); return a; }) as [Group, Group];
  const legs = [-1, 1].map((s) => { const l = pivot(hip - 0.05, s * 0.12, mesh(g.leg)); root.add(l); return l; }) as [Group, Group];
  root.add(torso);
  root.visible = false;
  return { root, torso, arms, fore, legs, head, material, flash: 0, gait: 0, last: { x: 0, z: 0 } };
}
/** How far it has walked since it was last drawn turns its legs; standing, it is still. */
function stride(b: Body, at: { x: number; z: number }, length: number, dt: number) {
  const moved = Math.min(0.5, Math.hypot(at.x - b.last.x, at.z - b.last.z));
  b.last = { x: at.x, z: at.z };
  b.gait += (moved / length) * Math.PI;
  return dt > 0 ? clamp(moved / dt / 1.2) : 0;
}
const toward = (from: number, to: number, dt: number, rate = 12) => from + (to - from) * Math.min(1, dt * rate);

export function Staff() {
  const root = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const crawler = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}assets/enemies/crawler.glb`);
  const forms = useMemo(() => ({ o: orderlyForms(), m: matronForms() }), []);
  const cloth = useMemo(clothTexture, []);
  const orderlies = useMemo(() => new Map(ORDERLIES.map((o) => [o.id, assemble(forms.o, cloth, 0.92, 0.42, 0.29, 0.32, 0.6)])), [forms, cloth]);
  const matron = useMemo(() => assemble(forms.m, cloth, 1.5, 0.44, 0.255, 0.52, 0.93), [forms, cloth]);
  const sutures = useMemo(() => new Map(SUTURES.map((s) => {
    const group = new Group();
    const model = clone(crawler.scene);
    const materials: MeshStandardMaterial[] = [];
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const pale = (m: Material) => {
        const c = (m as MeshStandardMaterial).clone();
        // Bandage and bone: World 1's crawler, gone white under the beds.
        c.color.lerp(new Color('#8f8a78'), 0.72);
        c.roughness = 0.9;
        materials.push(c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(pale) : pale(o.material);
    });
    group.add(model);
    return [s.id, { group, rig: makeRig('crawler', model) as Rig, materials, last: { x: s.x, z: s.z }, speed: 0 }] as [string, { group: Group; rig: Rig; materials: MeshStandardMaterial[]; last: { x: number; z: number }; speed: number }];
  })), [crawler]);

  useEffect(() => {
    const at = root.current!;
    for (const b of [...orderlies.values(), matron]) at.add(b.root);
    for (const s of sutures.values()) at.add(s.group);
    const off = combatEvents.on((e) => {
      if (e.kind !== 'staff' || e.what === 'glance') return;
      if (e.who === 'matron') return void (matron.flash = 1);
      const near = live.orderlies.find((o) => o.x === e.x && o.z === e.z);
      const b = near && orderlies.get(near.id);
      if (b) b.flash = 1;
    });
    return () => {
      off();
      at.clear();
      for (const b of [...orderlies.values(), matron]) b.material.dispose();
      for (const s of sutures.values()) s.materials.forEach((m) => m.dispose());
      cloth.dispose();
      for (const g of [...Object.values(forms.o), ...Object.values(forms.m)]) g.dispose();
    };
  }, [orderlies, matron, sutures, forms, cloth]);

  useFrame(({ clock, camera }, delta) => {
    const dt = useApp.getState().phase === 'playing' ? Math.min(delta, 0.1) : 0;
    const t = clock.elapsedTime;
    const lit = (b: Body) => {
      b.flash = Math.max(0, b.flash - dt * 6);
      b.material.emissive.setRGB(0.55, 0.45, 0.32).multiplyScalar(b.flash);
    };
    for (const [id, b] of orderlies) {
      const o = live.orderlies.find((x) => x.id === id);
      b.root.visible = !!o && Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < 34;
      if (!o) continue;
      const pace = stride(b, o, 0.75, dt);
      b.root.position.set(o.x, 0, o.z);
      b.root.rotation.y = o.yaw;
      lit(b);
      const dead = o.state === 'dead' ? smooth(clamp(o.t / 0.7)) : 0;
      if (o.state === 'dead' && dt) live.orderlies = live.orderlies.map((x) => (x.id === id && x.t < 3 ? { ...x, t: x.t + dt } : x));
      const raise = o.state === 'windup' ? smooth(clamp(o.t / ORDERLY.windup)) : o.state === 'strike' ? 1 - clamp(o.t / ORDERLY.strike) * 1.5 : 0;
      const hunting = o.state === 'chase' ? 1 : 0;
      const swing = Math.sin(b.gait) * pace;
      // Falling, it empties: the cloth folds down on itself.
      b.root.scale.set(1 + dead * 0.35, 1 - dead * 0.9, 1 + dead * 0.35);
      b.legs[0].rotation.x = swing * 0.6;
      b.legs[1].rotation.x = -swing * 0.6;
      b.torso.position.y = 0.92 + Math.abs(Math.cos(b.gait)) * 0.03 * pace;
      b.torso.rotation.set(toward(b.torso.rotation.x, o.state === 'stagger' ? 0.45 : -0.12 * hunting - 0.3 * (o.state === 'strike' ? 1 : 0), dt), 0, Math.sin(t * 1.1 + b.gait) * 0.02);
      b.arms[0].rotation.x = toward(b.arms[0].rotation.x, hunting ? 1.25 : -swing * 0.5, dt);
      b.arms[1].rotation.x = toward(b.arms[1].rotation.x, raise ? raise * 2.7 : hunting ? 1.1 : swing * 0.5, dt, raise ? 30 : 12);
      b.fore[0].rotation.x = b.fore[1].rotation.x = 0.25 + hunting * 0.3;
      b.head.rotation.set(0, o.state === 'search' ? Math.sin(o.t * 1.6) * 0.8 : 0, Math.sin(t * 0.7) * 0.06);
      b.head.position.y = 0.6 + Math.sin(t * 1.4 + b.gait) * 0.012;
    }
    // The Matron, or the figure that is seen once at the corridor's end.
    const m = live.matron;
    const b = matron;
    b.root.visible = !!m || live.glimpse > 0;
    if (!m && live.glimpse > 0) {
      const k = 1 - live.glimpse / 4;
      b.root.position.set(-2 + 4 * k, 0, -6.6);
      b.root.rotation.y = -Math.PI / 2;
      b.head.rotation.y = 1.5 * smooth(clamp((k - 0.35) * 4)) * (1 - smooth(clamp((k - 0.75) * 5)));
      b.root.scale.setScalar(1);
    } else if (m) {
      const pace = stride(b, m, 1.1, dt);
      b.root.position.set(m.x, 0, m.z);
      b.root.rotation.y = m.yaw;
      lit(b);
      const dead = m.state === 'dead' ? smooth(clamp(m.t / 1.6)) : 0;
      if (m.state === 'dead' && dt && m.t < 3) live.matron = { ...m, t: m.t + dt };
      const down = m.state === 'open' || m.state === 'flinch' ? smooth(clamp(m.t / 0.4)) * (1 - smooth(clamp((m.t - m.openFor + 0.5) / 0.5))) : 0;
      const raise = m.state === 'windup' ? smooth(clamp(m.t / MATRON.windup)) : m.state === 'strike' ? 1 - 1.4 * clamp(m.t / MATRON.strike) : 0;
      const cry = m.state === 'scream' ? smooth(clamp(m.t / MATRON.scream.windup)) : m.state === 'break' ? 0.7 : 0;
      const set = m.state === 'aim' ? smooth(clamp(m.t / MATRON.charge.aim)) : m.state === 'charge' ? 1 : 0;
      b.root.scale.set(1 + dead * 0.4, 1 - dead * 0.92, 1 + dead * 0.4);
      // Bent double over him, her face comes down to his; in a doorway she stoops to look in under it.
      const over = m.state === 'lean' ? smooth(clamp(m.t / 0.9)) * (1 - smooth(clamp((m.t - SCARES.lean.seconds + 0.6) / 0.6))) : m.state === 'stand' ? 0.62 : 0;
      b.torso.position.y = 1.5 - down * 0.55 - over * 0.22;
      b.torso.rotation.x = toward(b.torso.rotation.x, down * -0.5 - set * 0.6 + cry * 0.35 + (m.state === 'stagger' ? 0.3 : -0.06 - over * 0.95), dt);
      b.torso.rotation.z = Math.sin(b.gait) * 0.05 * pace + (set && m.state === 'aim' ? Math.sin(t * 40) * 0.015 : 0);
      for (const i of [0, 1] as const) {
        const s = i ? 1 : -1;
        b.arms[i].rotation.x = toward(b.arms[i].rotation.x, raise * 2.6 + down * 1.9 + set * 1.4 + (m.state === 'hunt' || m.state === 'flee' ? 0.9 : m.state === 'lean' ? 0.5 : 0.15) + Math.sin(b.gait + i * Math.PI) * 0.15 * pace, dt, raise ? 26 : 9);
        b.arms[i].rotation.z = toward(b.arms[i].rotation.z, s * (0.12 + cry * 1.2 + down * 0.3), dt);
        b.fore[i].rotation.x = toward(b.fore[i].rotation.x, 0.35 + down * 0.9, dt);
      }
      // Her head finds the sound before the rest of her does.
      // Over him, or in a doorway, it only tilts, slowly, one way and then the other.
      const tilt = m.state === 'lean' || m.state === 'stand' ? Math.sin(m.t * 1.3) * 0.5 : m.state === 'listen' ? Math.sin(m.t * 1.1) * 0.35 : 0;
      b.head.rotation.set(cry * 0.5 + over * 0.85, m.state === 'listen' ? Math.sin(m.t * 1.9) * 0.9 : 0, tilt);
    }
    const r = ring.current!;
    r.visible = !!m?.ring;
    if (m?.ring) { r.position.set(m.ring.x, 0.9, m.ring.z); r.scale.set(Math.max(0.01, m.ring.r), 1, Math.max(0.01, m.ring.r)); }

    for (const [id, s] of sutures) {
      const x = live.sutures.find((l) => l.bug.id === id);
      s.group.visible = !!x;
      if (!x) continue;
      const moved = dt > 0 ? Math.hypot(x.bug.x - s.last.x, x.bug.z - s.last.z) / dt : 0;
      s.speed = toward(s.speed, Math.min(8, moved), dt, 10);
      s.last = { x: x.bug.x, z: x.bug.z };
      s.group.position.set(x.bug.x, 0, x.bug.z);
      s.group.rotation.y = x.bug.yaw;
      pose(s.rig, x.bug, s.speed, t, dt, false);
    }
  }, -0.9);

  return (
    <>
      <group ref={root} />
      {/* The scream, seen: a low wall of air crossing the floor. */}
      <mesh ref={ring} visible={false}>
        <cylinderGeometry args={[1, 1, 1.8, 56, 1, true]} />
        <meshBasicMaterial color="#b9d8cc" transparent opacity={0.22} depthWrite={false} side={DoubleSide} />
      </mesh>
    </>
  );
}
