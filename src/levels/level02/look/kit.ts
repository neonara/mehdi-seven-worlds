/** Collects shapes by material and merges each lot, so the whole harbour is a handful of draw calls. UVs are in metres. */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, Quaternion, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialName } from './materials';

export const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The same numbers every time, so the harbour never changes between visits. */
export function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Put {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: number | [number, number, number];
  q?: Quaternion;
  /** A brightness, or a colour. */
  tint?: number | string;
}

export class Kit {
  private parts = new Map<MaterialName, BufferGeometry[]>();
  private stack = [new Matrix4()];
  readonly random: () => number;

  constructor(seed = 7) {
    this.random = seeded(seed);
  }

  vary(a: number, b: number) {
    return a + (b - a) * this.random();
  }

  /** Builds inside a frame moved to (x, y, z) and turned by `yaw`. */
  at(x: number, y: number, z: number, yaw: number, build: () => void, tilt?: Quaternion) {
    const m = new Matrix4().makeRotationY(yaw);
    if (tilt) m.multiply(new Matrix4().makeRotationFromQuaternion(tilt));
    m.setPosition(x, y, z);
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    build();
    this.stack.pop();
  }

  add(material: MaterialName, geometry: BufferGeometry, { p = [0, 0, 0], r = [0, 0, 0], s = 1, q, tint = 1 }: Put = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const scale = typeof s === 'number' ? V(s, s, s) : V(...s);
    const m = new Matrix4().compose(V(...p), q ?? new Quaternion().setFromEuler(new Euler(...r)), scale);
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(m));
    const n = g.getAttribute('position').count;
    const c = typeof tint === 'number' ? new Color(tint, tint, tint) : new Color(tint);
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colours, i * 3);
    g.setAttribute('color', new BufferAttribute(colours, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const list = this.parts.get(material);
    if (list) list.push(g);
    else this.parts.set(material, [g]);
  }

  /** A box from corner to corner. u runs along its longest side, so grain does too, unless `world` keeps u level and v up. */
  box(material: MaterialName, w: number, h: number, d: number, put: Put & { world?: boolean } = {}) {
    this.add(material, boxGeometry(w, h, d, put.world ? null : [this.random() * 8, this.random() * 8], put.p), put);
  }

  rod(material: MaterialName, a: Vector3, b: Vector3, r0: number, r1 = r0, sides = 7, put: Put = {}) {
    const length = a.distanceTo(b);
    const g = new CylinderGeometry(r1, r0, length, sides, 1);
    const uv = g.getAttribute('uv');
    const off = this.random() * 9;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * length + off, uv.getX(i) * 2 * Math.PI * r0 + off);
    const q = new Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    this.add(material, g, { ...put, p: a.clone().add(b).multiplyScalar(0.5).toArray(), q });
  }

  tube(material: MaterialName, points: Vector3[], r: number, segments = 40, sides = 6, put: Put = {}) {
    const curve = new CatmullRomCurve3(points);
    const g = new TubeGeometry(curve, segments, r, sides);
    const length = curve.getLength();
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 2 * Math.PI * r);
    this.add(material, g, put);
  }

  /** One geometry for each material used. */
  merged(): [MaterialName, BufferGeometry][] {
    return [...this.parts].map(([name, list]) => {
      const g = mergeGeometries(list);
      if (!g) throw new Error(`could not merge ${name}`);
      list.forEach((l) => l.dispose());
      g.computeBoundingSphere();
      return [name, g];
    });
  }
}

/** A surface through a grid of points; `at(i, j)` gives [x, y, z, u, v] for i and j from 0 to 1. */
export function gridGeometry(nu: number, nv: number, at: (i: number, j: number) => number[], flip = false) {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [x, y, z, u, v] = at(i / nu, j / nv);
      position.push(x, y, z);
      uv.push(u, v);
      if (i === nu || j === nv) continue;
      const a = j * (nu + 1) + i;
      const c = a + nu + 1;
      if (flip) index.push(a, c, a + 1, a + 1, c, c + 1);
      else index.push(a, a + 1, c, a + 1, c + 1, c);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A box whose UVs are in metres. With an offset, u follows the longest side (for timber); with null, the box is one piece of a
 * building: u is level, v is up, and both count from the world's origin so that courses of stone line up between pieces.
 */
function boxGeometry(w: number, h: number, d: number, offset: [number, number] | null, at: [number, number, number] = [0, 0, 0]) {
  const s = [w / 2, h / 2, d / 2];
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const longest = s.indexOf(Math.max(...s));
  for (let k = 0; k < 3; k++)
    for (const e of [-1, 1]) {
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      let [ua, va] = k === 0 ? [2, 1] : k === 1 ? [0, 2] : [0, 1];
      if (offset && (va === longest || (ua !== longest && s[va] > s[ua]))) [ua, va] = [va, ua];
      const ring = e > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, 1], [1, 1], [1, -1], [-1, -1]];
      const points = ring.map(([a, b]) => {
        const p = [0, 0, 0];
        p[k] = e * s[k];
        p[i] = a * s[i];
        p[j] = b * s[j];
        return p;
      });
      for (const q of [0, 1, 2, 0, 2, 3]) {
        position.push(...points[q]);
        normal.push(...[0, 1, 2].map((n) => (n === k ? e : 0)));
        uv.push(points[q][ua] + (offset ? offset[0] : at[ua]), points[q][va] + (offset ? offset[1] : at[va]));
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}
