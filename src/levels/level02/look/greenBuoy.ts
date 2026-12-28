/**
 * The green buoy off the quay, and its chain, built in code. It floats while there is water; at low tide it lies aground on the
 * sand, tipped away from the sluice wheel so that its foot and the chain are what is seen from there. That is the clue in the
 * harbourmaster's log, so `set` is given exactly the tide the sluice goes by.
 */
import {
  BufferAttribute, BufferGeometry, BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion,
  TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SEA } from './look.config';
import { seaUniforms } from './materials';
import { NOISE } from './stormLantern';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
const GREEN = '#1f8a4a';
const RUST = '#5a2f1a';

/** Everything below is modelled at this fraction of its size: it is 1.6 m across, big enough to be read from the quay. */
const SCALE = 1.6;
/** [radius, height] from the keel up; 0 is where it floats. */
const HULL = [[0, -0.52], [0.16, -0.5], [0.34, -0.4], [0.47, -0.2], [0.5, -0.12], [0.5, 0.13], [0.46, 0.17], [0.42, 0.18], [0.17, 0.82], [0.17, 0.86], [0, 0.87]];
const KEEL = V(0, -0.58, 0);
const LINKS = 17;
const PITCH = 0.155;
/** How far it leans once aground, radians. */
const LEAN = 1.12;

function hull() {
  const parts: BufferGeometry[] = [];
  /** `bare` is iron that was never painted. */
  const add = (g: BufferGeometry, colour: string, bare: boolean, at = V(0, 0, 0), q?: Quaternion) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (q) n.applyQuaternion(q);
    n.translate(at.x, at.y, at.z);
    const c = new Color(colour);
    const count = n.getAttribute('position').count;
    const colours = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) colours.set([c.r, c.g, c.b, bare ? 0 : 1], i * 4);
    n.setAttribute('color', new BufferAttribute(colours, 4));
    n.deleteAttribute('uv');
    parts.push(n);
  };
  const flat = new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
  add(new LatheGeometry(HULL.map(([r, y]) => new Vector2(r, y)), 18), GREEN, false);
  // The ring it hangs from its chain by, and two lifting eyes on the belt.
  add(new TorusGeometry(0.075, 0.02, 5, 9), RUST, true, V(0, -0.56, 0));
  for (const s of [-1, 1]) add(new TorusGeometry(0.06, 0.014, 4, 6, Math.PI), RUST, true, V(s * 0.44, 0.16, 0));
  // The cage on top, which a lamp once stood in.
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    const [p, q] = [V(Math.sin(a) * 0.15, 0.85, Math.cos(a) * 0.15), V(Math.sin(a) * 0.1, 1.2, Math.cos(a) * 0.1)];
    add(new CylinderGeometry(0.012, 0.014, p.distanceTo(q), 4, 1, true), GREEN, false, p.clone().add(q).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize()));
  }
  add(new TorusGeometry(0.105, 0.014, 4, 10), GREEN, false, V(0, 1.2, 0), flat);
  add(new CylinderGeometry(0.02, 0.125, 0.09, 10), GREEN, false, V(0, 1.25, 0));
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Paint, rust and, below the water line, weed and barnacles. Under the sea it fades like everything else there. */
function weathered(chain: boolean) {
  const m = new MeshStandardMaterial({ vertexColors: !chain, color: chain ? '#a39d8d' : '#ffffff', metalness: 0.1, roughness: 0.55, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSea = seaUniforms.uSea;
    s.uniforms.uDeep = seaUniforms.uDeep;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vW;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vL = position; vec4 wp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        vL += instanceMatrix[3].xyz; wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL, vW; uniform float uSea; uniform vec3 uDeep;\n${NOISE}`)
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        { float a = lf(vL * 9.), b = lf(vL * 46. + 7.); vec3 rust = mix(vec3(.09, .032, .014), vec3(.23, .088, .03), b);
          ${
            chain
              ? 'diffuseColor.rgb = mix(diffuseColor.rgb * mix(.6, 1.1, b), rust * 1.6, smoothstep(.5, .72, a) * .7); roughnessFactor = .5;'
              : `float drip = lf(vec3(atan(vL.x, vL.z) * 9., vL.y * 1.6, 3.)), seam = max(1. - abs(vL.y - .16) / .1, 1. - abs(vL.y - .84) / .07);
          float worn = vColor.a < .5 ? .8 : smoothstep(.5, .66, drip * .55 + b * .3 + a * .15 + .13 * max(seam, 0.));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(.7, 1.15, a) * mix(.85, 1.1, b), rust, worn);
          /* A pale band faded into the paint, so that it can be told from the dark. */
          float band = smoothstep(.36, .375, vL.y) * (1. - smoothstep(.535, .55, vL.y)) * vColor.a; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .52, .45) * mix(.7, 1.05, b), band * (1. - worn));
          float foul = 1. - smoothstep(-.06, .07, vL.y + (a - .5) * .16);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.035, .06, .025), vec3(.12, .16, .06), b), foul * .92);
          vec3 cell = floor(vL * 34.); float barnacle = step(.8, lh(cell)) * (1. - smoothstep(.26, .4, length(fract(vL * 34.) - .5))) * foul * smoothstep(.42, .55, a);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .4, .34), barnacle);
          diffuseColor.a = 1.; roughnessFactor = mix(mix(.4, .85, worn), .6, foul); metalnessFactor = .05;`
          }
          /* It has to be found by moonlight from the sluice. */
          totalEmissiveRadiance += diffuseColor.rgb * ${chain ? '.42' : '.3'}; }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{ float d = uSea - vW.y; outgoingLight *= mix(.62, 1., smoothstep(-.03, -.3, d));
          if (d > 0.) outgoingLight = mix(uDeep, outgoingLight * vec3(.7, .95, 1.), exp(-d / max(.16, normalize(cameraPosition - vW).y) * ${SEA.murk.toFixed(2)})); }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `green-buoy-${chain}`;
  return m;
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

export interface Buoy {
  /** Stands at the buoy's place, at height 0. */
  group: Group;
  /** `sea` is the water's height; `aground` runs from 0 afloat to 1 lying on the sand with its chain bare. */
  set: (sea: number, aground: number, time: number) => void;
  triangles: number;
  dispose: () => void;
}

/** `toWheel` is the yaw from the buoy to the sluice wheel; `sand` the height of the ground. */
export function greenBuoy(toWheel: number, sand: number): Buoy {
  const group = new Group();
  const float = new Mesh(hull(), weathered(false));
  const link = new TorusGeometry(0.052, 0.0165, 4, 7).scale(0.78, 1.35, 1);
  const chain = new InstancedMesh(link, weathered(true), LINKS);
  chain.frustumCulled = false;
  const sinker = new Mesh(new BoxGeometry(0.42, 0.3, 0.36), chain.material);
  group.scale.setScalar(SCALE);
  group.add(float, chain, sinker);

  const dir = V(Math.sin(toWheel), 0, Math.cos(toWheel));
  const across = V(dir.z, 0, -dir.x);
  // The chain lies to the left as seen from the wheel, broadside on, to what it is made fast to: a block half sunk in the sand.
  const lay = across.clone().negate();
  const reach = 2.05;
  sinker.position.copy(lay).multiplyScalar(reach + 0.12).addScaledVector(dir, 0.55);
  sinker.rotation.set(0.12, toWheel + 0.3, -0.09);
  const lean = new Quaternion();
  const sway = new Quaternion();
  const turn = new Quaternion();
  const [foot, p, q, m] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), new Matrix4()];
  const half = new Quaternion().setFromAxisAngle(UP, Math.PI / 2);
  const one = V(1, 1, 1);
  const none = V(0, 0, 0);

  const bedLevel = sand / SCALE;
  const set = (seaLevel: number, aground: number, time: number) => {
    const sea = seaLevel / SCALE;
    const sand = bedLevel;
    const depth = Math.max(0, sea - sand);
    const free = Math.min(1, depth / 0.6);
    // Aground it lies over; with a little water it still leans; afloat it only rocks.
    const angle = aground * LEAN + (1 - aground) * (1 - free) * 0.3;
    lean.setFromAxisAngle(across, -angle);
    sway.setFromAxisAngle(p.set(Math.sin(time * 0.21), 0, Math.cos(time * 0.17)).normalize(), free * 0.07 * Math.sin(time * 1.1));
    float.quaternion.copy(sway).multiply(lean);
    // As low as it can go without sinking into the sand by more than a hand's breadth.
    const rest = Math.min(...HULL.map(([r, y]) => y * Math.cos(angle) - r * Math.sin(angle)));
    float.position.set(0, Math.max(sea + free * 0.03 * Math.sin(time * 1.3), sand - rest - 0.06), 0);

    // The chain: down from the keel, then along the sand to the sinker. It draws under the sand as the buoy rights itself.
    const bed = sand + 0.018 - 0.13 * (1 - aground);
    sinker.position.y = sand - 0.05 - 0.2 * (1 - aground);
    foot.copy(KEEL).applyQuaternion(float.quaternion).add(float.position);
    const drop = Math.max(0, foot.y - bed);
    const out = foot.x * lay.x + foot.z * lay.z;
    const side = foot.x * dir.x + foot.z * dir.z;
    const at = (l: number, v: Vector3) => {
      const down = Math.min(1, l / Math.max(drop * 1.15, 0.001));
      const along = Math.max(0, l - drop * 0.75);
      const o = out + along;
      // From wherever the foot is, across to the sinker, in an easy bend.
      const t = Math.min(1, Math.max(0, along / (reach - out)));
      return v.copy(lay).multiplyScalar(o).addScaledVector(dir, side + (0.55 - side) * t + 0.12 * Math.sin(t * Math.PI * 2)).setY(foot.y - drop * down * (2 - down));
    };
    for (let i = 0; i < LINKS; i++) {
      at(i * PITCH, p);
      at((i + 1) * PITCH, q);
      turn.setFromUnitVectors(UP, q.clone().sub(p).normalize());
      if (i % 2) turn.multiply(half);
      // Links lying down lean over, since none of them can stand on its edge.
      else turn.multiply(sway.setFromAxisAngle(UP, 0.35));
      // Whatever is past the sinker is spare: it is not drawn.
      const spare = q.dot(lay) > reach;
      chain.setMatrixAt(i, m.compose(p.add(q).multiplyScalar(0.5), turn, spare ? none : one));
    }
    chain.instanceMatrix.needsUpdate = true;
  };
  set(sand, 1, 0);
  return {
    group,
    set,
    triangles: count(float.geometry) + count(link) * LINKS + count(sinker.geometry),
    dispose: () => {
      for (const o of [float.geometry, float.material, link, chain.material, sinker.geometry] as { dispose: () => void }[]) o.dispose();
      chain.dispose();
    },
  };
}
