/** Builds one mesh out of many simple shapes, coloured by vertex: a room of furniture, or a limb, in one draw call. */
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type P3 = readonly [number, number, number];
/** Old dirt: broad patches, and darker toward the hem or the floor. Deterministic, so nothing shimmers between runs. */
const grime = (x: number, y: number, z: number) => 0.8 + 0.12 * Math.sin(x * 7.1 + z * 3.3) * Math.sin(y * 5.7 + x * 2.9) + 0.08 * Math.sin(z * 17 + y * 13 + x * 11);
/** Changes a vertex's colour by where it is: a stain, a mouth, a hem. */
export type Tint = (x: number, y: number, z: number, color: Color) => void;
/** Texture coordinates in metres, each triangle seen from the side it faces most: cloth keeps one grain at any size. */
function flatUv(at: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }) {
  const uv = new Float32Array(at.count * 2);
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i + 2 < at.count; i += 3) {
    [a, b, c].forEach((v, k) => v.set(at.getX(i + k), at.getY(i + k), at.getZ(i + k)));
    n.crossVectors(b.clone().sub(a), c.clone().sub(a));
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    [a, b, c].forEach((v, k) => uv.set(y > x && y > z ? [v.x, v.z] : x > z ? [v.z, v.y] : [v.x, v.y], (i + k) * 2));
  }
  return uv;
}
/** A piece of a turned shape: heights kept, how far it stands off, the arc it covers (0 is the front), a torn hem. */
export interface Panel { low?: number; high?: number; out?: number; arc?: number; facing?: number; torn?: number; tint?: Tint }
export class Forms {
  private parts: BufferGeometry[] = [];
  /** Everything added is placed by this, so a piece can be described about its own middle. */
  at = new Matrix4();

  place(x: number, y: number, z: number, yaw = 0) {
    this.at.compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, yaw, 0)), new Vector3(1, 1, 1));
    return this;
  }
  add(geometry: BufferGeometry, color: string, position: P3 = [0, 0, 0], rotation: P3 = [0, 0, 0], tint?: Tint) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(1, 1, 1)).premultiply(this.at));
    const c = new Color(color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    const at = g.getAttribute('position');
    const own = new Color();
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      const k = grime(x, y, z);
      own.copy(c);
      tint?.(x, y, z, own);
      colors.set([own.r * k, own.g * k, own.b * k], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.setAttribute('uv', new BufferAttribute(flatUv(at), 2));
    this.parts.push(g);
    return this;
  }
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, rotation?: P3) {
    return this.add(new BoxGeometry(w, h, d), color, [x, y, z], rotation);
  }
  tube(color: string, x: number, y: number, z: number, r: number, h: number, rotation?: P3, top = r, sides = 10) {
    return this.add(new CylinderGeometry(top, r, h, sides), color, [x, y, z], rotation);
  }
  ball(color: string, x: number, y: number, z: number, r: number) {
    return this.add(new SphereGeometry(r, 14, 10), color, [x, y, z]);
  }
  ring(color: string, x: number, y: number, z: number, r: number, t: number, rotation?: P3) {
    return this.add(new TorusGeometry(r, t, 6, 20), color, [x, y, z], rotation);
  }
  /** Turned on a lathe: [radius, height] from the bottom up, drawn smooth. `wave` folds it like hanging cloth; `deep` flattens it front to back. */
  turned(color: string, profile: readonly (readonly [number, number])[], wave = 0, folds = 9, sides = 48, deep = 1, panel: Panel = {}) {
    const curve = new CatmullRomCurve3(profile.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
    const { low: from = -Infinity, high: to = Infinity, out = 0, arc = Math.PI * 2, facing = 0, torn = 0, tint } = panel;
    const points = curve.getPoints(panel.low === undefined ? 28 : 60).filter((p) => p.y >= from && p.y <= to);
    // On a lathe, 0 faces the back; the front is half a turn on.
    const g = new LatheGeometry(points.map((p) => new Vector2(Math.max(0.001, p.x + out), p.y)), sides, arc < 6.2 ? Math.PI + facing - arc / 2 : 0, arc);
    if (wave || torn) {
      const p = g.getAttribute('position');
      const top = profile[profile.length - 1][1];
      const low = profile[0][1];
      const hem = points[0].y;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const turn = Math.atan2(z, x);
        const k = 1 + wave * (Math.sin(turn * folds) + 0.5 * Math.sin(turn * (folds * 2 + 1) + y * 4)) * (1 - (y - low) / (top - low)) + wave * 0.18 * Math.sin(y * 21 + turn * 3);
        const rip = y - hem < 0.02 ? torn * (0.5 + 0.5 * Math.sin(turn * 23) * Math.sin(turn * 41 + 1)) : 0;
        p.setXYZ(i, x * k, y + rip, z * k);
      }
      g.computeVertexNormals();
    }
    if (deep !== 1) g.scale(1, 1, deep);
    return this.add(g, color, undefined, undefined, tint);
  }
  /** An egg, turned any way: a knuckle, a palm, a shoulder. */
  blob(color: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, rotation?: P3, sides = 14) {
    return this.add(new SphereGeometry(1, sides, Math.ceil(sides * 0.7)).scale(rx, ry, rz), color, [x, y, z], rotation);
  }
  /** A ball pushed into shape: `shape` moves each point of a unit ball to where it belongs. */
  sculpt(color: string, shape: (d: Vector3) => Vector3, tint?: Tint, across = 72, up = 56) {
    const g = new SphereGeometry(1, across, up);
    const p = g.getAttribute('position');
    const d = new Vector3();
    for (let i = 0; i < p.count; i++) { shape(d.fromBufferAttribute(p, i)); p.setXYZ(i, d.x, d.y, d.z); }
    g.computeVertexNormals();
    return this.add(g, color, undefined, undefined, tint);
  }
  build() {
    const g = mergeGeometries(this.parts);
    if (!g) throw new Error('World 3: nothing to build');
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}
