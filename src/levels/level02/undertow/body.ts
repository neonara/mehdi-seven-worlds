/**
 * The Undertow's body: the model's three poses, and what is built in code because it moves: the cage's doors, the stolen lamps and
 * the chains. In its own frame: metres, y up, facing +z, feet at 0.
 */
import {
  BoxGeometry, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  Quaternion, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry, type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { soaked } from '../choir/figure';
import { CAGE, UNDERTOW } from './undertow.config';

export type Pose = 'stand' | 'sweep' | 'grasp';
export const POSES: readonly Pose[] = ['stand', 'sweep', 'grasp'];

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** The shackled wrists in each pose, its own left (+x) first: as in scripts/assets/undertow/figure.glsl. */
const WRISTS: Record<Pose, readonly [Vector3, Vector3]> = {
  stand: [V(0.97, 1.03, 0.75), V(-0.97, 1.03, 0.55)],
  sweep: [V(1.72, 1.79, 0.41), V(-0.97, 1.03, 0.55)],
  grasp: [V(0.62, 0.74, 1.4), V(-0.62, 0.74, 1.4)],
};
/** Where the chains' ends lie on the ground. */
const ENDS: Record<Pose, readonly [Vector3, Vector3]> = {
  stand: [V(2.1, 0.03, 1.75), V(-1.5, 0.03, 1.2)],
  sweep: [V(4.3, 0.42, 0.75), V(-1.5, 0.03, 1.2)],
  grasp: [V(1.9, 0.03, 1.9), V(-1.35, 0.03, 1.8)],
};
const LINKS = [24, 11] as const;

/** A bar of the cage: up its side at angle `a` from straight ahead. */
function upright(a: number) {
  const points = [-0.92, -0.6, -0.2, 0.2, 0.6, 0.92].map((k) => {
    const r = Math.sqrt(1 - k * k);
    return V(CAGE.x + CAGE.rx * r * Math.sin(a), CAGE.y + CAGE.ry * k, CAGE.z + CAGE.rz * r * Math.cos(a));
  });
  return new TubeGeometry(new CatmullRomCurve3(points), 7, 0.019, 3);
}
/** A hoop's stretch from angle a to b, at height `k` of the cage. */
function hoop(k: number, a: number, b: number) {
  const r = Math.sqrt(1 - k * k);
  const points = [0, 1, 2, 3].map((i) => {
    const t = a + ((b - a) * i) / 3;
    return V(CAGE.x + CAGE.rx * r * Math.sin(t), CAGE.y + CAGE.ry * k, CAGE.z + CAGE.rz * r * Math.cos(t));
  });
  return new TubeGeometry(new CatmullRomCurve3(points), 4, 0.018, 3);
}
const joined = (parts: BufferGeometry[]) => {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
};
const HINGE = 1.05;
const HOOPS = [-0.45, 0.45];
/** How far the doors swing, radians. */
const SWING = 2.1;

/** One stolen lamp, a hand's length high: its iron, and its flame's glass. */
const lampIron = () =>
  joined([
    new CylinderGeometry(0.058, 0.064, 0.022, 7).translate(0, -0.088, 0),
    new CylinderGeometry(0.022, 0.066, 0.045, 7, 1, true).translate(0, 0.1, 0),
    new TorusGeometry(0.036, 0.007, 3, 6).translate(0, 0.15, 0),
    ...[0, 1, 2].map((i) => new BoxGeometry(0.008, 0.18, 0.008).translate(0.055 * Math.sin(i * 2.09 + 0.5), 0, 0.055 * Math.cos(i * 2.09 + 0.5)) as BufferGeometry),
  ]);
const lampFlame = () => new CapsuleGeometry(0.036, 0.075, 1, 7);
const IRON = { color: '#33231b', roughness: 0.72, metalness: 0.35 };
const FLAME = new Color(3.6, 2, 0.75);

/** The lamps taken back, one for each post, on a hook of its own: shown one by one as they are set. */
export function setLamps(count: number) {
  const [iron, flame] = [new MeshStandardMaterial(IRON), new MeshBasicMaterial({ color: FLAME })];
  const hook = joined([lampIron(), new BoxGeometry(0.02, 0.02, 0.24).translate(0, 0.19, -0.1), new TorusGeometry(0.02, 0.006, 3, 6).translate(0, 0.18, 0)].map((g) => { g.deleteAttribute('uv'); return g; }));
  const glass = lampFlame();
  const lamps = Array.from({ length: count }, () => {
    const g = new Group();
    g.add(new Mesh(hook, iron), new Mesh(glass, flame));
    g.scale.setScalar(1.7);
    return g;
  });
  return { lamps, dispose: () => [hook, glass, iron, flame].forEach((d) => d.dispose()) };
}

/** Where each hangs in the cage. */
const HANGS = Array.from({ length: UNDERTOW.lamps }, (_, i) =>
  V(CAGE.x + Math.sin(i * 2.4) * CAGE.rx * 0.48, CAGE.y + (i - 2.5) * CAGE.ry * 0.24, CAGE.z + Math.cos(i * 2.4) * CAGE.rz * 0.42));

const triangles = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

/** `pictures`: each pose's colour and detail textures, in order, or null to do without. */
export function undertowBody(models: Object3D, pictures: Texture[] | null, lamp: { on: { value: number }; from: Vector3 }) {
  const shape = (name: string) => {
    const from = models.getObjectByName(name) as Mesh | undefined;
    if (!from) throw new Error(`undertow.glb has no ${name}`);
    const g = (from.geometry as BufferGeometry).clone();
    g.setAttribute('view', g.getAttribute('uv'));
    return g;
  };
  const plain = soaked(null, null, { lamp });
  const skins = POSES.map((_, i) => {
    if (!pictures) return plain;
    const [colour, detail] = [pictures[i * 2], pictures[i * 2 + 1]];
    colour.colorSpace = SRGBColorSpace;
    for (const t of [colour, detail]) Object.assign(t, { flipY: false, anisotropy: 4, needsUpdate: true });
    return soaked(colour, detail, { depth: [-1.08, 1.92], lamp });
  });
  const group = new Group();
  group.name = 'undertow';
  const bodies = POSES.map((p, i) => new Mesh(shape(`body-${p}`), skins[i]));
  bodies.forEach((b) => (b.frustumCulled = false));

  const iron = new MeshStandardMaterial(IRON);
  const flame = new MeshBasicMaterial({ color: FLAME });
  const cage = new Mesh(joined([...[-1.5, -HINGE, HINGE, 1.5].map(upright), ...HOOPS.flatMap((k) => [hoop(k, -1.6, -HINGE), hoop(k, HINGE, 1.6)])]), iron);
  const doors = [1, -1].map((s) => {
    const at = V(CAGE.x + CAGE.rx * Math.sin(HINGE) * s, 0, CAGE.z + CAGE.rz * Math.cos(HINGE));
    const leaf = new Mesh(joined([...[0.03, 0.36, 0.7].map((a) => upright(a * s)), ...HOOPS.map((k) => hoop(k, 0.03 * s, HINGE * s))]).translate(-at.x, 0, -at.z), iron);
    leaf.position.copy(at);
    return { leaf, s };
  });
  const irons = new InstancedMesh(lampIron(), iron, UNDERTOW.lamps);
  const flames = new InstancedMesh(lampFlame(), flame, UNDERTOW.lamps);
  const chains = new InstancedMesh(new TorusGeometry(0.036, 0.0135, 3, 5), iron, LINKS[0] + LINKS[1]);
  for (const m of [irons, flames, chains]) m.frustumCulled = false;
  group.add(...bodies, cage, ...doors.map((d) => d.leaf), irons, flames, chains);

  const at = new Matrix4();
  const spin = new Quaternion();
  const quarter = new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
  const along = V(1, 0, 0);
  const size = V(1.75, 1, 1);
  const [p, q, dir] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  const one = V(1, 1, 1);
  const hanging = (a: Vector3, b: Vector3, sag: number, t: number, out: Vector3) => {
    out.lerpVectors(a, b, t);
    out.y = Math.max(0.03, out.y - sag * 4 * t * (1 - t));
    return out;
  };
  return {
    group,
    iron,
    skins: [...new Set([plain, ...skins])],
    pose(pose: Pose) {
      bodies.forEach((b, i) => (b.visible = POSES[i] === pose));
    },
    /** 0 shut, 1 open. */
    open(k: number) {
      for (const { leaf, s } of doors) leaf.rotation.y = SWING * k * s;
    },
    /** The lamps it still has, swaying a little. */
    lamps(left: number, t: number) {
      irons.count = flames.count = left;
      for (let i = 0; i < left; i++) {
        spin.setFromAxisAngle(along, Math.sin(t * 1.4 + i * 1.7) * 0.1);
        at.compose(HANGS[i], spin, one);
        irons.setMatrixAt(i, at);
        flames.setMatrixAt(i, at);
      }
      irons.instanceMatrix.needsUpdate = flames.instanceMatrix.needsUpdate = true;
    },
    /** The chains, from the wrists to the ground. `taut` 0 to 1 pulls the long one straight and makes it shiver. */
    chain(pose: Pose, taut: number, t: number) {
      let n = 0;
      LINKS.forEach((links, side) => {
        const [a, b] = [WRISTS[pose][side], ENDS[pose][side]];
        const sag = side === 0 ? 0.42 * (1 - taut) : 0.2;
        for (let i = 0; i < links; i++) {
          hanging(a, b, sag, i / links, p);
          hanging(a, b, sag, (i + 1) / links, q);
          dir.subVectors(q, p).normalize();
          if (side === 0) p.y += taut * 0.02 * Math.sin(t * 70 + i * 1.9);
          spin.setFromUnitVectors(along, dir);
          if (i % 2) spin.multiply(quarter);
          at.compose(p, spin, size);
          chains.setMatrixAt(n++, at);
        }
      });
      chains.instanceMatrix.needsUpdate = true;
    },
    triangles: triangles(bodies[0].geometry) + [cage, ...doors.map((d) => d.leaf)].reduce((n, m) => n + triangles(m.geometry), 0) +
      (triangles(irons.geometry) + triangles(flames.geometry)) * UNDERTOW.lamps + triangles(chains.geometry) * (LINKS[0] + LINKS[1]),
    dispose() {
      for (const m of [...bodies, cage, ...doors.map((d) => d.leaf), irons, flames, chains]) m.geometry.dispose();
      for (const m of [irons, flames, chains]) m.dispose();
      for (const m of [iron, flame, plain, ...skins]) m.dispose();
    },
  };
}
