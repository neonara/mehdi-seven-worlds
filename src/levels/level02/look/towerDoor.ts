/**
 * The lighthouse door, built in code: oak planks bound in iron, in a timber frame. It fills the tower's doorway, with y = 0 the sill,
 * +z out toward the harbour, and x = 0 the middle. It opens outward and folds back against the curve of the wall.
 */
import { BoxGeometry, BufferAttribute, Group, Mesh, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { agedMetal, Cast } from './lampValves';
import { NOISE } from './stormLantern';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const IRON = '#26262a';
/** The leaf, and the frame round it, in metres. */
const WIDTH = 1.14;
const HEIGHT = 2.28;
const THICK = 0.055;
const FRAME = 0.075;
const SILL = 0.025;
/** Folded back, it lies along the wall, which curves away from it. */
const FOLDED = (196 / 180) * Math.PI;

class Boards {
  private parts: BufferGeometry[] = [];
  add(w: number, h: number, d: number, x: number, y: number, z: number) {
    const g = new BoxGeometry(w, h, d).toNonIndexed();
    const p = g.getAttribute('position');
    const n = this.parts.length * 1.71;
    const long = h >= w;
    // Where a point is on its own board, along the grain first.
    const grain = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) grain.set(long ? [p.getY(i) + n, p.getX(i) + n, p.getZ(i)] : [p.getX(i) + n, p.getY(i) + n, p.getZ(i)], i * 3);
    g.setAttribute('grain', new BufferAttribute(grain, 3));
    g.setAttribute('shade', new BufferAttribute(new Float32Array(p.count).fill(0.82 + ((this.parts.length * 7) % 5) * 0.08), 1));
    g.deleteAttribute('uv');
    this.parts.push(g.translate(x, y, z));
  }
  done() {
    const g = mergeGeometries(this.parts)!;
    this.parts.forEach((p) => p.dispose());
    return g;
  }
}

/** Oak left to the weather: silver where the rain runs, black in the grain, green and salt-white low down. */
function oak() {
  const m = new MeshStandardMaterial({ color: '#5a3c25', roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 grain; attribute float shade; varying vec3 vG, vL; varying float vShade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = grain; vL = position; vShade = shade;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG, vL; varying float vShade;\n${NOISE}`).replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      { float broad = lf(vec3(vG.x * 1.3, vG.yz * 17.)), fine = lf(vec3(vG.x * 5., vG.yz * 150.)), patch_ = lf(vL * 3.1);
        float ring = .5 + .5 * sin((vG.y * 48. + broad * 9.) * 2.4);
        diffuseColor.rgb *= vShade * mix(.5, 1.45, broad * .5 + fine * .32 + ring * .18);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .175, .155) * mix(.6, 1.25, fine), smoothstep(.36, .72, patch_ * .7 + fine * .3) * .6);
        diffuseColor.rgb *= mix(1., .3, smoothstep(.62, .74, fine) * .8);
        float low = 1. - smoothstep(.05, .75, vL.y + (broad - .5) * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.035, .05, .022), vec3(.24, .24, .22), smoothstep(.5, .74, fine)), low * .7);
        roughnessFactor = mix(.72, .95, fine); }`,
    );
  };
  m.customProgramCacheKey = () => 'tower-door-oak';
  return m;
}

/** Everything on the leaf is measured from its hinge edge and its front face. */
function leaf() {
  const wood = new Boards();
  const n = 6;
  const w = WIDTH / n;
  // Planks of slightly different thickness, with a gap between.
  for (let i = 0; i < n; i++) wood.add(w - 0.006, HEIGHT - (i % 3) * 0.004, THICK - (i % 2) * 0.006, (i + 0.5) * w, HEIGHT / 2, -THICK / 2 - (i % 2) * 0.003);
  // Behind: three ledges, which is what is seen of it once it is open.
  for (const y of [0.32, 1.16, 1.98]) wood.add(WIDTH - 0.1, 0.15, 0.035, WIDTH / 2, y, -THICK - 0.0175);
  const k = new Cast();
  const block = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => k.add(new BoxGeometry(sx, sy, sz), 'iron', IRON, V(x, y, z));
  const stud = (x: number, y: number, z = 0.008) => k.rod('iron', IRON, V(x, y, z - 0.004), V(x, y, z + 0.011), 0.0155, 6, 0.007);
  for (const y of [0.32, 1.16, 1.98]) {
    // A strap that narrows to a spear, on a pin at the hinge.
    k.rod('iron', IRON, V(0, y, 0.006), V(WIDTH * 0.76, y, 0.006), 0.036, 4, 0.021);
    k.rod('iron', IRON, V(WIDTH * 0.755, y, 0.006), V(WIDTH * 0.86, y, 0.006), 0.045, 4, 0.002);
    k.rod('iron', IRON, V(-0.012, y - 0.07, 0.012), V(-0.012, y + 0.07, 0.012), 0.021, 8);
    for (let i = 0; i < n - 1; i++) stud((i + 0.5) * w, y, 0.03);
  }
  for (const y of [0.74, 1.57]) for (let i = 0; i < n; i++) stud((i + 0.5) * w, y);
  // The kick plate, the lock plate with its keyhole, and the ring.
  block(WIDTH - 0.05, 0.17, 0.008, WIDTH / 2, 0.105, 0.004);
  const [lx, ly] = [WIDTH - 0.13, 1.02];
  block(0.12, 0.27, 0.01, lx, ly, 0.005);
  k.add(new BoxGeometry(0.012, 0.034, 0.004), 'paint', '#020202', V(lx, ly - 0.078, 0.011));
  k.rod('paint', '#020202', V(lx, ly - 0.058, 0.009), V(lx, ly - 0.058, 0.013), 0.011, 8);
  k.rod('iron', IRON, V(lx, ly + 0.07, 0.008), V(lx, ly + 0.07, 0.045), 0.017, 8);
  k.add(new TorusGeometry(0.062, 0.0085, 6, 18), 'iron', IRON, V(lx, ly + 0.012, 0.036), new Quaternion().setFromAxisAngle(V(1, 0, 0), 0.12));
  // The ring on the other side, seen when it stands open.
  k.add(new TorusGeometry(0.052, 0.0075, 5, 14), 'iron', IRON, V(lx, ly + 0.012, -THICK - 0.022));
  k.rod('iron', IRON, V(lx, ly + 0.06, -THICK), V(lx, ly + 0.06, -THICK - 0.03), 0.015, 8);
  return { wood: wood.done(), iron: k.done() };
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

/** Metres across and high with its frame. */
export const DOOR_SIZE = { width: WIDTH + (FRAME + 0.004) * 2, height: HEIGHT + SILL + FRAME } as const;
/** Folded back flat, for a straight wall. */
export const FLAT = Math.PI / FOLDED;

export function towerDoor() {
  const [timber, metal] = [oak(), agedMetal()];
  const parts = leaf();
  const hung = new Group();
  hung.position.set(-WIDTH / 2, SILL, 0);
  hung.add(new Mesh(parts.wood, timber), new Mesh(parts.iron, metal));
  // The frame, deep enough to meet the stone either side, and the worn sill.
  const wood = new Boards();
  const deep = 0.24;
  for (const s of [-1, 1]) {
    wood.add(FRAME, HEIGHT + SILL + FRAME, deep, s * (WIDTH / 2 + FRAME / 2 + 0.004), (HEIGHT + SILL + FRAME) / 2, -deep / 2 + 0.015);
    // The stop the leaf shuts against.
    wood.add(0.03, HEIGHT, 0.03, s * (WIDTH / 2 - 0.011), HEIGHT / 2 + SILL, -THICK - 0.06);
  }
  wood.add(WIDTH, FRAME, deep, 0, HEIGHT + SILL + FRAME / 2 + 0.003, -deep / 2 + 0.015);
  wood.add(WIDTH + FRAME * 2, SILL, deep + 0.06, 0, SILL / 2 - 0.004, -deep / 2 + 0.03);
  const frame = new Mesh(wood.done(), timber);
  const group = new Group();
  group.add(frame, hung);
  return {
    group,
    /** 0 shut, 1 folded back against the wall. */
    swing: (open: number) => { hung.setRotationFromAxisAngle(V(0, 1, 0), -open * FOLDED); },
    triangles: count(frame.geometry) + count(parts.wood) + count(parts.iron),
    dispose: () => {
      [frame.geometry, parts.wood, parts.iron].forEach((g) => g.dispose());
      ([timber, metal] as Material[]).forEach((m) => m.dispose());
    },
  };
}
