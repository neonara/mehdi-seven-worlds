/** Builds one mesh out of many simple shapes, coloured by vertex: a room of furniture, or a limb, in one draw call. */
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type P3 = readonly [number, number, number];
/** Old dirt: broad patches, and darker toward the hem or the floor. Deterministic, so nothing shimmers between runs. */
const grime = (x: number, y: number, z: number) => 0.8 + 0.12 * Math.sin(x * 7.1 + z * 3.3) * Math.sin(y * 5.7 + x * 2.9) + 0.08 * Math.sin(z * 17 + y * 13 + x * 11);
export class Forms {
  private parts: BufferGeometry[] = [];
  /** Everything added is placed by this, so a piece can be described about its own middle. */
  at = new Matrix4();

  place(x: number, y: number, z: number, yaw = 0) {
    this.at.compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, yaw, 0)), new Vector3(1, 1, 1));
    return this;
  }
  add(geometry: BufferGeometry, color: string, position: P3 = [0, 0, 0], rotation: P3 = [0, 0, 0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    g.applyMatrix4(new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(1, 1, 1)).premultiply(this.at));
    const c = new Color(color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    const at = g.getAttribute('position');
    for (let i = 0; i < n; i++) {
      const k = grime(at.getX(i), at.getY(i), at.getZ(i));
      colors.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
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
  turned(color: string, profile: readonly (readonly [number, number])[], wave = 0, folds = 9, sides = 48, deep = 1) {
    const curve = new CatmullRomCurve3(profile.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
    const g = new LatheGeometry(curve.getPoints(28).map((p) => new Vector2(Math.max(0.001, p.x), p.y)), sides);
    if (wave) {
      const p = g.getAttribute('position');
      const top = profile[profile.length - 1][1];
      const low = profile[0][1];
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const turn = Math.atan2(z, x);
        const k = 1 + wave * (Math.sin(turn * folds) + 0.5 * Math.sin(turn * (folds * 2 + 1) + y * 4)) * (1 - (y - low) / (top - low)) + wave * 0.18 * Math.sin(y * 21 + turn * 3);
        p.setXYZ(i, x * k, y, z * k);
      }
      g.computeVertexNormals();
    }
    if (deep !== 1) g.scale(1, 1, deep);
    return this.add(g, color);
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
