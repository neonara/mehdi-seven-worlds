/**
 * The lamp room's three valves and the plate beside them, built in code. Each valve stands on y = 0 with its front along +z: a
 * pipe up out of the floor, a cast valve with a painted handwheel, and a pipe back down. What is on the second pipe tells them
 * apart: air has a pressure vessel and gauge, the paraffin feed a sight glass, the vaporiser a sooty copper coil.
 */
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Quaternion,
  SRGBColorSpace, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from './stormLantern';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
type Kind = 'iron' | 'brass' | 'copper' | 'paint';
const KINDS: Record<Kind, number> = { iron: 0, brass: 1, copper: 2, paint: 3 };

/** Gathers one still part, with what each piece is made of. */
export class Cast {
  private parts: BufferGeometry[] = [];
  add(g: BufferGeometry, kind: Kind, colour: string, at = V(0, 0, 0), q?: Quaternion) {
    const n = g.index ? g.toNonIndexed() : g;
    if (q) n.applyQuaternion(q);
    n.translate(at.x, at.y, at.z);
    const c = new Color(colour);
    const count = n.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colours, i * 3);
    n.setAttribute('color', new BufferAttribute(colours, 3));
    n.setAttribute('kind', new BufferAttribute(new Float32Array(count).fill(KINDS[kind]), 1));
    n.deleteAttribute('uv');
    this.parts.push(n);
  }
  rod(kind: Kind, colour: string, a: Vector3, b: Vector3, r: number, sides = 12, r1 = r, open = false) {
    this.add(new CylinderGeometry(r1, r, a.distanceTo(b), sides, 1, open), kind, colour, a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  }
  /** Turned round the upright through (x, z), from [radius, height] pairs in millimetres. */
  turned(kind: Kind, colour: string, x: number, y: number, z: number, profile: number[][], sides = 18, axis = UP) {
    this.add(new LatheGeometry(profile.map(([r, h]) => new Vector2(r / 1000, h / 1000)), sides), kind, colour, V(x, y, z), new Quaternion().setFromUnitVectors(UP, axis));
  }
  tube(kind: Kind, colour: string, points: Vector3[], r: number, segments: number, sides: number) {
    this.add(new TubeGeometry(new CatmullRomCurve3(points, false, 'centripetal'), segments, r, sides), kind, colour);
  }
  done() {
    const g = mergeGeometries(this.parts)!;
    this.parts.forEach((p) => p.dispose());
    return g;
  }
}

/** Iron rusts, brass and copper dull and go green, and paint chips back to the iron under it. */
export function agedMetal() {
  const m = new MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.5, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind; varying vec3 vL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vKind = kind;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vKind; varying vec3 vL;\n${NOISE}`).replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      { vec3 p = vL + vec3(vKind * .37); float a = lf(p * 26.), b = lf(p * 110. + 7.), c = lf(p * 17. + 19.);
        vec3 rust = mix(vec3(.075, .028, .013), vec3(.17, .066, .024), b);
        if (vKind < .5) { float k = smoothstep(.36, .76, a * .55 + c * .2 + b * .25 + .16 * (1. - smoothstep(0., .16, vL.y))); diffuseColor.rgb = mix(diffuseColor.rgb * mix(.7, 1.25, b), rust, k * .85); metalnessFactor = mix(.45, .02, k); roughnessFactor = mix(.5, .92, k); }
        else if (vKind < 2.5) { float dull = smoothstep(.4, .62, a), green = smoothstep(.55, .72, c * .7 + b * .3);
          diffuseColor.rgb *= mix(1.15, .5, dull) * mix(.85, 1.12, b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .17, .135) * (.6 + .8 * b), green * .6);
          metalnessFactor = .6 * (1. - green * .85); roughnessFactor = mix(.28, .6, dull) + green * .25; }
        else { float chip = smoothstep(.56, .6, a * .55 + b * .45); diffuseColor.rgb = mix(diffuseColor.rgb * mix(.72, 1.12, c), rust * .9, chip); metalnessFactor = .04; roughnessFactor = mix(.42, .9, chip); } }`,
    );
  };
  m.customProgramCacheKey = () => 'lamp-room-metal';
  return m;
}

export type ValveKind = 'air' | 'feed' | 'vaporiser';
const PAINT: Record<ValveKind, string> = { air: '#2f6da8', feed: '#c58a1c', vaporiser: '#a5321f' };
const IRON = '#2c2b2a';
const BRASS = '#a9793a';
const COPPER = '#a5573a';
/** Height of the handwheel, and of the pipe the valve sits in. */
const WHEEL = 0.8;
const PIPE = 0.54;
const SIDE = 0.185;

export function flange(k: Cast, at: Vector3, axis: Vector3, r: number) {
  const q = new Quaternion().setFromUnitVectors(UP, axis);
  k.add(new CylinderGeometry(r, r, 0.022, 12), 'iron', IRON, at, q);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    k.add(new CylinderGeometry(0.0085, 0.0085, 0.036, 4, 1), 'brass', BRASS, V(Math.sin(a) * r * 0.78, 0, Math.cos(a) * r * 0.78).applyQuaternion(q).add(at), q);
  }
}

function body(id: ValveKind) {
  const k = new Cast();
  const X = V(1, 0, 0);
  // Out of the floor, over, and back into it.
  k.tube('iron', IRON, [V(-SIDE, 0, 0), V(-SIDE, PIPE - 0.1, 0), V(-SIDE + 0.03, PIPE - 0.025, 0), V(-SIDE + 0.09, PIPE, 0)], 0.032, 6, 8);
  k.tube('iron', IRON, [V(SIDE, 0, 0), V(SIDE, PIPE - 0.1, 0), V(SIDE - 0.03, PIPE - 0.025, 0), V(SIDE - 0.09, PIPE, 0)], 0.032, 6, 8);
  for (const s of [-1, 1]) {
    flange(k, V(s * SIDE, 0.011, 0), UP, 0.075);
    flange(k, V(s * 0.088, PIPE, 0), X, 0.056);
  }
  // The valve: a round casting, a brass bonnet, gland and the yoke that carries the stem.
  k.turned('iron', IRON, 0, PIPE, 0, [[0, -66], [40, -54], [63, -20], [63, 20], [46, 50], [46, 60]], 14);
  k.turned('brass', BRASS, 0, PIPE, 0, [[54, 60], [54, 74], [25, 90], [24, 110], [30, 116], [10, 130]], 12);
  // The rim round the tell-tale glass.
  k.turned('brass', BRASS, 0, PIPE, 0.058, [[33, 0], [32, 14], [25, 16], [25, 8]], 12, V(0, 0, 1));
  if (id === 'air') {
    k.turned('iron', IRON, SIDE, PIPE - 0.09, 0, [[33, 0], [31, 90], [60, 114], [70, 150], [70, 296], [58, 336], [30, 354], [0, 358]], 14);
    for (const y of [150, 300]) k.turned('brass', BRASS, SIDE, PIPE - 0.09 + y / 1000, 0, [[70, -10], [75, 0], [70, 10]], 14);
    k.rod('brass', BRASS, V(SIDE, PIPE + 0.14, 0.066), V(SIDE, PIPE + 0.14, 0.09), 0.01, 6);
    k.turned('brass', BRASS, SIDE, PIPE + 0.14, 0.086, [[0, 0], [47, 2], [47, 21], [41, 15]], 16, V(0, 0, 1));
  } else if (id === 'feed') {
    k.rod('iron', IRON, V(SIDE, PIPE - 0.09, 0), V(SIDE, PIPE + 0.05, 0), 0.032, 8);
    k.turned('brass', BRASS, SIDE, PIPE + 0.05, 0, [[34, 0], [44, 4], [44, 22], [28, 26]], 12);
    k.turned('brass', BRASS, SIDE, PIPE + 0.262, 0, [[28, 0], [44, 4], [44, 20], [24, 34], [11, 42], [18, 56], [0, 68]], 12);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
      const [x, z] = [SIDE + Math.sin(a) * 0.04, Math.cos(a) * 0.04];
      k.rod('brass', BRASS, V(x, PIPE + 0.06, z), V(x, PIPE + 0.27, z), 0.004, 4);
    }
  } else {
    k.rod('iron', '#1b1918', V(SIDE, PIPE - 0.09, 0), V(SIDE, PIPE + 0.25, 0), 0.028, 8);
    const turns = 5;
    const coil = Array.from({ length: turns * 7 + 1 }, (_, i) => V(SIDE + Math.sin((i / 7) * Math.PI * 2) * 0.052, PIPE + 0.02 + (i / (turns * 7)) * 0.18, Math.cos((i / 7) * Math.PI * 2) * 0.052));
    k.tube('copper', COPPER, [V(SIDE, PIPE - 0.03, 0.02), ...coil, V(SIDE + 0.03, PIPE + 0.222, 0.02), V(SIDE, PIPE + 0.23, 0)], 0.0095, 46, 5);
    k.turned('copper', COPPER, SIDE, PIPE + 0.25, 0, [[28, 0], [44, 9], [26, 28], [8, 52], [0, 53]], 12);
  }
  return k.done();
}

/** The stem and handwheel, about their own upright. */
function wheel(id: ValveKind) {
  const k = new Cast();
  k.rod('brass', BRASS, V(0, -0.14, 0), V(0, 0.012, 0), 0.0085, 6);
  k.add(new TorusGeometry(0.1, 0.0115, 6, 20), 'paint', PAINT[id], V(0, 0, 0), new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
  k.rod('paint', PAINT[id], V(0, -0.012, 0), V(0, 0.012, 0), 0.022, 8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.rod('paint', PAINT[id], V(0, 0, 0), V(Math.sin(a) * 0.095, 0, Math.cos(a) * 0.095), 0.0085, 5, 0.0065, true);
  }
  k.rod('brass', BRASS, V(0, 0.012, 0), V(0, 0.022, 0), 0.011, 6);
  return k.done();
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

export interface LampValve {
  group: Group;
  /** 0 shut, 1 open: the wheel turns and lifts, and the tell-tale glass lights green. */
  set: (open: number) => void;
  triangles: number;
  dispose: () => void;
}

export function lampValve(id: ValveKind): LampValve {
  const group = new Group();
  const metal = agedMetal();
  const still = new Mesh(body(id), metal);
  const hand = new Mesh(wheel(id), metal);
  const eye = new Mesh(new SphereGeometry(0.03, 10, 3, 0, Math.PI * 2, 0, Math.PI / 3), new MeshStandardMaterial({ color: '#16301f', roughness: 0.12, emissive: '#4dff7c', emissiveIntensity: 0 }));
  eye.rotation.x = Math.PI / 2;
  eye.position.set(0, PIPE, 0.052);
  group.add(still, hand, eye);
  const extra: Mesh[] = [eye];
  let needle: Mesh | null = null;
  if (id === 'air') {
    const dial = new Mesh(new CylinderGeometry(0.041, 0.041, 0.002, 14), new MeshStandardMaterial({ color: '#c9bfa4', roughness: 0.6 }));
    dial.rotation.x = Math.PI / 2;
    dial.position.set(SIDE, PIPE + 0.14, 0.1);
    needle = new Mesh(new CylinderGeometry(0.0006, 0.0026, 0.034, 4).translate(0, 0.012, 0), new MeshStandardMaterial({ color: '#1a1410', roughness: 0.7 }));
    needle.position.set(SIDE, PIPE + 0.14, 0.103);
    extra.push(dial, needle);
  }
  if (id === 'feed') {
    const oil = new Mesh(new CylinderGeometry(0.029, 0.029, 0.125, 10), new MeshStandardMaterial({ color: '#c06a14', roughness: 0.25, emissive: '#7a3606', emissiveIntensity: 0.35 }));
    oil.position.set(SIDE, PIPE + 0.139, 0);
    const glass = new Mesh(new CylinderGeometry(0.033, 0.033, 0.19, 12, 1, true), new MeshStandardMaterial({ color: '#c9d6cf', roughness: 0.08, transparent: true, opacity: 0.28, depthWrite: false }));
    glass.position.set(SIDE, PIPE + 0.17, 0);
    extra.push(oil, glass);
  }
  group.add(...extra);
  const all = [still, hand, ...extra];
  const set = (open: number) => {
    hand.rotation.y = -open * Math.PI * 1.5;
    hand.position.y = WHEEL + open * 0.022;
    (eye.material as MeshStandardMaterial).emissiveIntensity = open * 1.5;
    if (needle) needle.rotation.z = 2.1 - open * 3;
  };
  set(0);
  return {
    group,
    set,
    triangles: all.reduce((n, m) => n + count(m.geometry), 0),
    dispose: () => all.forEach((m) => { m.geometry.dispose(); (m.material as Material).dispose(); }),
  };
}

/** The enamel plate on its iron stand. `lines` are its first and last; what was between them has worn away. */
export function valvePlate(first: string, last: string) {
  const [w, h] = [512, 400];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: w, height: h });
  const c = canvas.getContext('2d')!;
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  c.fillStyle = '#cfc6ab';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#1f2c3a';
  c.lineWidth = 7;
  c.strokeRect(20, 20, w - 40, h - 40);
  c.fillStyle = '#1f2c3a';
  c.font = '700 62px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(first, w / 2, 98);
  c.fillText(last, w / 2, h - 98);
  const blot = (x: number, y: number, r: number, colour: string) => {
    c.fillStyle = colour;
    c.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const q = r * (0.65 + 0.5 * rnd());
      c.lineTo(x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q);
    }
    c.fill();
  };
  // The middle has rusted through the enamel: nothing of it can be read.
  for (let i = 0; i < 26; i++) blot(110 + rnd() * 292, 178 + rnd() * 44, 12 + rnd() * 20, ['#4a2412', '#5f3218', '#38190c'][i % 3]);
  for (let i = 0; i < 240; i++) blot(90 + rnd() * 332, 160 + rnd() * 80, 1 + rnd() * 4, i % 3 ? '#6e3d1f' : '#2c140a');
  for (const [x, y] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) for (let i = 0; i < 7; i++) blot(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40, 4 + rnd() * 9, '#5f3218');
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;

  const k = new Cast();
  flange(k, V(0, 0.011, 0), UP, 0.085);
  k.rod('iron', IRON, V(0, 0, 0), V(0, 0.86, 0), 0.02, 10);
  const tilt = new Quaternion().setFromAxisAngle(V(1, 0, 0), -0.6);
  const at = V(0, 0.9, 0.02);
  const place = (x: number, y: number, z: number) => V(x, y, z).applyQuaternion(tilt).add(at);
  for (const s of [-1, 1]) {
    k.rod('iron', IRON, place(s * 0.17, -0.137, 0), place(s * 0.17, 0.137, 0), 0.01, 8);
    k.rod('iron', IRON, place(-0.17, s * 0.137, 0), place(0.17, s * 0.137, 0), 0.01, 8);
    for (const t of [-1, 1]) k.rod('brass', BRASS, place(s * 0.151, t * 0.117, 0), place(s * 0.151, t * 0.117, 0.009), 0.007, 8);
  }
  const group = new Group();
  const frame = new Mesh(k.done(), agedMetal());
  const slab = new CylinderGeometry(0.1, 0.1, 0.01, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2);
  slab.scale(0.33 / 0.1414, 0.264 / 0.1414, 0.5);
  // Its caps are the plate's two faces: lay the picture straight across them.
  const [p, uv] = [slab.getAttribute('position'), slab.getAttribute('uv')];
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.33 + 0.5, p.getY(i) / 0.264 + 0.5);
  const plate = new Mesh(slab, new MeshStandardMaterial({ map, roughness: 0.35 }));
  plate.quaternion.copy(tilt);
  plate.position.copy(at);
  group.add(frame, plate);
  return {
    group,
    triangles: count(frame.geometry) + count(plate.geometry),
    dispose: () => {
      map.dispose();
      for (const m of [frame, plate]) { m.geometry.dispose(); (m.material as Material).dispose(); }
    },
  };
}
