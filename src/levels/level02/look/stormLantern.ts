/**
 * The storm lantern: a paraffin hurricane lantern of worn brass, built in code like the harbour itself. Life size, in metres,
 * standing on y = 0. Tank, burner, glass, guard wires, the two air tubes that make it storm proof, chimney, and a carrying
 * bail with a wooden grip.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Quaternion, ShaderChunk, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
/** Height of the bail's top, where a hand or a hook holds it. */
export const LANTERN_HOLD = 0.372;

const BRASS = '#a9793a';
const DARK = '#4a3a26';
const WIRE = '#7d6238';
const WOOD = '#5b3820';

function metalParts() {
  const parts: BufferGeometry[] = [];
  /** `wear` above 1 marks wood, which takes no patina. */
  const add = (g: BufferGeometry, colour: string, at = V(0, 0, 0), q?: Quaternion, wood = false) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (q) n.applyQuaternion(q);
    n.translate(at.x, at.y, at.z);
    const c = new Color(colour);
    const count = n.getAttribute('position').count;
    const colours = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) colours.set([c.r, c.g, c.b, wood ? 0 : 1], i * 4);
    n.setAttribute('color', new BufferAttribute(colours, 4));
    n.deleteAttribute('uv');
    parts.push(n);
  };
  /** A turned part from [radius, height] pairs in millimetres, bottom to top. */
  const turned = (profile: number[][], colour: string, sides = 40) => add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r / 1000, y / 1000)), sides), colour);
  const rod = (a: Vector3, b: Vector3, r: number, colour: string, r1 = r, sides = 8, wood = false) =>
    add(new CylinderGeometry(r1, r, a.distanceTo(b), sides), colour, a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), wood);
  const tube = (points: Vector3[], r: number, colour: string, segments: number, sides: number, closed = false) =>
    add(new TubeGeometry(new CatmullRomCurve3(points, closed, 'centripetal'), segments, r, sides, closed), colour);
  const ring = (r: number, t: number, y: number, colour: string, sides = 40) => add(new TorusGeometry(r, t, 6, sides), colour, V(0, y, 0), new Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));

  // The tank, with rolled seams at foot and shoulder.
  turned([[0, 3], [62, 3], [64, 0], [70, 0], [73, 3], [74, 7], [72, 11], [71, 13], [71, 44], [72, 46], [74, 49], [73, 53], [69, 56], [62, 60], [48, 65], [36, 68], [34, 76], [40, 79], [40, 82]], BRASS, 48);
  // Burner: a pierced gallery, then the cone the wick comes up through.
  turned([[40, 82], [44, 84], [44, 88], [38, 89], [33, 92], [31, 97], [26, 104], [16, 110], [9, 112], [8, 110]], DARK, 36);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    rod(V(Math.sin(a) * 0.037, 0.073, Math.cos(a) * 0.037), V(Math.sin(a) * 0.0415, 0.0735, Math.cos(a) * 0.0415), 0.0021, '#17110a', 0.0021, 6);
  }
  // The wick, and the little wheel that raises it.
  rod(V(0, 0.106, 0), V(0, 0.1165, 0), 0.0052, '#120e0b', 0.0045, 10);
  rod(V(0, 0.078, 0.034), V(0, 0.078, 0.074), 0.0016, WIRE, 0.0016, 6);
  rod(V(0, 0.078, 0.073), V(0, 0.078, 0.077), 0.0095, BRASS, 0.0095, 18);
  ring(0.0435, 0.0018, 0.0865, WIRE);
  // Filler cap on the shoulder.
  rod(V(0.036, 0.058, 0.036), V(0.039, 0.069, 0.039), 0.0125, BRASS, 0.0125, 18);
  rod(V(0.039, 0.069, 0.039), V(0.0398, 0.072, 0.0398), 0.0142, WIRE, 0.0125, 18);

  // Chimney: a seat for the glass, a pierced drum and a rain cap in two steps.
  turned([[33, 209], [45, 207], [47, 209], [46, 213], [37, 217], [35, 221], [35, 241], [38, 243], [49, 241], [51, 243], [50, 246], [42, 253], [30, 259], [27, 262], [27, 268], [30, 269], [30, 272], [22, 278], [10, 282], [0, 283]], BRASS, 44);
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * Math.PI * 2;
    rod(V(Math.sin(a) * 0.033, 0.231, Math.cos(a) * 0.033), V(Math.sin(a) * 0.0357, 0.231, Math.cos(a) * 0.0357), 0.0036, '#17110a', 0.0036, 8);
  }
  add(new TorusGeometry(0.0085, 0.0016, 6, 18), WIRE, V(0, 0.29, 0));

  // Air tubes, from the chimney down each side into the tank.
  for (const s of [-1, 1]) {
    tube([V(s * 0.034, 0.249, 0), V(s * 0.058, 0.252, 0), V(s * 0.079, 0.243, 0), V(s * 0.087, 0.222, 0), V(s * 0.0885, 0.19, 0), V(s * 0.0885, 0.11, 0), V(s * 0.086, 0.078, 0), V(s * 0.077, 0.057, 0), V(s * 0.062, 0.052, 0)], 0.0075, BRASS, 44, 12);
    for (const y of [0.118, 0.2]) add(new CylinderGeometry(0.0087, 0.0087, 0.006, 14), WIRE, V(s * 0.0885, y, 0));
    // Ears the bail turns in.
    rod(V(s * 0.092, 0.216, 0), V(s * 0.1, 0.216, 0), 0.0055, WIRE, 0.0055, 12);
    // Stays that hold the glass's guard.
    rod(V(s * 0.063, 0.135, 0), V(s * 0.084, 0.135, 0), 0.0013, WIRE, 0.0013, 6);
    rod(V(s * 0.061, 0.176, 0), V(s * 0.084, 0.176, 0), 0.0013, WIRE, 0.0013, 6);
  }
  ring(0.0635, 0.0015, 0.135, WIRE, 48);
  ring(0.0615, 0.0015, 0.176, WIRE, 48);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    tube([[42, 88], [56, 110], [63.5, 135], [64, 156], [61.5, 176], [46, 208]].map(([r, y]) => V((Math.sin(a) * r) / 1000, y / 1000, (Math.cos(a) * r) / 1000)), 0.0013, WIRE, 20, 6);
  }

  // The bail, and a turned grip where the hand goes.
  const bail = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return V(-Math.cos(a) * 0.098, 0.216 + Math.sin(a) ** 0.8 * (LANTERN_HOLD - 0.216), 0);
  });
  tube(bail, 0.0019, WIRE, 60, 7);
  const grip = [[0.0, 5], [0.12, 7.6], [0.3, 8.6], [0.5, 9], [0.7, 8.6], [0.88, 7.6], [1, 5]];
  add(new LatheGeometry([[0, 0], ...grip.map(([t, r]) => [r, (t - 0.5) * 66]), [0, 33]].map(([r, y], i) => new Vector2(r / 1000, (i === 0 ? -33 : y) / 1000)), 16), WOOD, V(0, LANTERN_HOLD, 0), new Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), true);
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Noise in three dimensions, for wear that runs over a whole object whatever its UVs. */
export const NOISE = /* glsl */ `
float lh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ln(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y), mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float lf(vec3 p){ return ln(p) * .5 + ln(p * 2.1) * .27 + ln(p * 4.3) * .15 + ln(p * 9.) * .08; }`;

/**
 * How much of a lamp's light the lantern itself takes. The light it throws is placed for the room, close by the player's head, and
 * would bleach it; what its own flame does to it is worked out in its materials instead.
 */
const ROOM_LIGHT = 0.12;
const dimmed = ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= ${ROOM_LIGHT.toFixed(2)};`);

/** Brass gone brown, green where salt sits in the seams, bright where hands rub it, and black above the flame. */
function brass(fire: { value: number }) {
  const m = new MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.42, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFire = fire;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL, vN; uniform float uFire;\n${NOISE}`)
      .replace('#include <lights_fragment_begin>', dimmed)
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        { float metal = vColor.a, y = vL.y * 1000.; float a = lf(vL * 60.), b = lf(vL * 190. + 7.), c = lf(vL * 34. + 19.);
          float seam = max(max(1. - abs(y - 12.) / 5., 1. - abs(y - 57.) / 7.), max(1. - abs(y - 216.) / 6., 1. - abs(y - 254.) / 7.));
          float green = smoothstep(.55, .74, c * .75 + b * .25 + max(seam, 0.) * .16) * metal;
          float dull = smoothstep(.4, .62, a) * metal;
          float soot = smoothstep(200., 214., y) * (1. - smoothstep(262., 290., y)) * (1. - smoothstep(.034, .056, length(vL.xz))) * (.6 + .6 * a) * metal;
          diffuseColor.rgb *= mix(1.12, .46, dull) * mix(.86, 1.12, b);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .17, .135) * (.6 + .8 * b), green * .65);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .01, .009), soot * .85);
          if (metal < .5) diffuseColor.rgb *= .7 + .6 * ln(vec3(vL.x * 60., vL.yz * 700.));
          diffuseColor.a = 1.;
          roughnessFactor = clamp(mix(.3, .62, dull) + green * .3 + soot * .3 + (b - .5) * .25 + (1. - metal) * .25, .18, 1.);
          metalnessFactor *= metal * (1. - green * .85) * (1. - soot * .8);
          /* Lit by its own flame, which stands 13 cm up. */
          vec3 to = vec3(0., .13, 0.) - vL; float d2 = dot(to, to); float facing = max(dot(normalize(vN) * (gl_FrontFacing ? 1. : -1.), to / sqrt(d2)), 0.);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .56, .22) * uFire * (.05 + facing) * .0085 / (d2 + .0012); }`,
      );
  };
  m.customProgramCacheKey = () => 'storm-lantern-brass';
  return m;
}

const GLASS = [[37, 89], [40, 93], [48, 107], [55, 124], [58, 141], [57.5, 156], [53, 173], [45, 189], [39, 200], [37.5, 209]];

/** Thin glass: seen mostly at its edges, smoked toward the top. */
function glass(fire: { value: number }) {
  const m = new MeshStandardMaterial({ color: '#c9d6cf', roughness: 0.08, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFire = fire;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL, vN; uniform float uFire;\n${NOISE}`)
      .replace('#include <lights_fragment_begin>', dimmed)
      .replace(
        '#include <opaque_fragment>',
        `float edge = pow(max(1. - abs(dot(normalize(vViewPosition), normal)), 0.), 2.6);
        float smoke = smoothstep(.168, .216, vL.y + .016 * lf(vL * 70.));
        float film = smoothstep(.5, .75, lf(vL * 45. + 3.)) * .07;
        outgoingLight = mix(outgoingLight, vec3(.014, .01, .007), smoke * .85);
        diffuseColor.a = clamp(.035 + edge * .4 + smoke * .62 + film + dot(totalSpecular, vec3(.33)), 0., .95);
        /* The flame warms the glass from inside, most of all low down and at the edges. */
        float warm = uFire * (.05 + .5 * edge) * (1. - smoothstep(.12, .2, vL.y) * .75);
        outgoingLight += vec3(1., .5, .16) * warm; diffuseColor.a = min(diffuseColor.a + uFire * .05, .95);
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'storm-lantern-glass';
  return m;
}

/** A flat paraffin flame, blue at the wick. */
function flame() {
  const g = new LatheGeometry([[0, 0], [4.6, 2], [6.6, 7], [6.4, 13], [4.4, 21], [2, 28], [0, 33]].map(([r, y]) => new Vector2(r / 1000, y / 1000)), 16);
  g.scale(1, 1, 0.62);
  const p = g.getAttribute('position');
  const colours = new Float32Array(p.count * 3);
  const [blue, body, tip] = [new Color(0.12, 0.2, 0.6), new Color(3.4, 1.9, 0.7), new Color(2.2, 0.75, 0.13)];
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 0.033;
    (t < 0.25 ? blue.clone().lerp(body, t / 0.25) : body.clone().lerp(tip, (t - 0.25) / 0.75)).toArray(colours, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colours, 3));
  return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, blending: AdditiveBlending, depthWrite: false }));
}

export interface StormLantern {
  group: Group;
  /** Moves the flame; `strength` 0 is out, 1 is burning. */
  burn: (time: number, strength: number) => void;
  triangles: number;
  dispose: () => void;
}

export function stormLantern(): StormLantern {
  const lit = { value: 0 };
  const group = new Group();
  group.name = 'storm-lantern';
  const metal = new Mesh(metalParts(), brass(lit));
  const globe = new Mesh(new LatheGeometry(GLASS.map(([r, y]) => new Vector2(r / 1000, y / 1000)), 40), glass(lit));
  const fire = flame();
  fire.position.y = 0.1155;
  fire.renderOrder = 1;
  globe.renderOrder = 2;
  group.add(metal, fire, globe);
  const meshes = [metal, globe, fire];
  return {
    group,
    burn: (t, strength) => {
      fire.visible = strength > 0.01;
      lit.value = strength * (1 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 15.7));
      const lick = 1 + 0.07 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 15.7);
      fire.scale.set(strength * (1.04 - 0.04 * lick), strength * lick, strength);
      fire.rotation.z = 0.04 * Math.sin(t * 3.3);
    },
    triangles: meshes.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3, 0),
    dispose: () => meshes.forEach((m) => { m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); }),
  };
}
