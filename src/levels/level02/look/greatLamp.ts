/**
 * The lighthouse's lamp, built in code. Stands on y = 0, on the tower's axis: a cast iron pedestal, a brass turntable, a lens of six
 * ridged glass panels that turns on it, and in the middle a paraffin burner whose mantle is what gives the light.
 */
import { CatmullRomCurve3, Color, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderChunk, TubeGeometry, Vector2, Vector3, type BufferGeometry, type Material } from 'three';
import { agedMetal, Cast } from './lampValves';
import { NOISE } from './stormLantern';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const IRON = '#2c2b2a';
const PAINT = '#2b4a40';
const BRASS = '#80592a';
const COPPER = '#a5573a';
/** Height of the flame, and so of the middle of the lens. */
export const LAMP_FLAME = 1.1;
const PANELS = 6;
/** The lens from the side: radius and height, in metres. */
const LENS = [[0.27, 0.66], [0.325, 0.76], [0.365, 0.9], [0.385, 1.02], [0.389, 1.1], [0.385, 1.18], [0.365, 1.3], [0.325, 1.44], [0.265, 1.55]];

/**
 * The room's light is placed inside the lens, a hand's breadth from the metal, and would bleach it. That one light is turned down
 * for the lamp itself; the lantern a visitor carries still lights it in full.
 */
const DIMMED = ShaderChunk.lights_fragment_begin.replace(
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tif (distance(pointLight.position, vFlame) < .3) directLight.color *= .05;',
);
type Shader = Parameters<Material['onBeforeCompile']>[0];
function shaded(s: Shader) {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFlame;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFlame = (modelViewMatrix * vec4(0., ${LAMP_FLAME.toFixed(2)}, 0., 1.)).xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlame;').replace('#include <lights_fragment_begin>', DIMMED);
}

function metal() {
  const m = agedMetal();
  const aged = m.onBeforeCompile;
  m.onBeforeCompile = (s, gl) => {
    aged.call(m, s, gl);
    shaded(s);
  };
  m.customProgramCacheKey = () => 'great-lamp-metal';
  return m;
}

function pedestal() {
  const k = new Cast();
  k.turned('iron', IRON, 0, 0, 0, [[645, 0], [645, 36], [590, 52], [500, 60]], 28);
  k.turned('paint', PAINT, 0, 0, 0, [[510, 58], [440, 92], [372, 180], [345, 300], [362, 390], [430, 455], [540, 486]], 24);
  k.turned('iron', IRON, 0, 0, 0, [[540, 484], [590, 492], [590, 536], [0, 540]], 28);
  k.turned('brass', BRASS, 0, 0, 0, [[372, 296], [384, 304], [384, 326], [356, 334]], 24);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    k.rod('brass', BRASS, V(x * 0.6, 0.03, z * 0.6), V(x * 0.6, 0.068, z * 0.6), 0.02, 6);
    // The webs that carry the table.
    k.rod('paint', PAINT, V(x * 0.36, 0.33, z * 0.36), V(x * 0.555, 0.488, z * 0.555), 0.017, 4, 0.017, true);
  }
  // The track, and the rollers the lens turns on.
  k.turned('brass', BRASS, 0, 0, 0, [[470, 538], [470, 556], [392, 556], [392, 538]], 28);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    k.rod('iron', IRON, V(x * 0.4, 0.58, z * 0.4), V(x * 0.462, 0.58, z * 0.462), 0.025, 8);
  }
  // The burner: paraffin up through the middle, a drip pan, and the vaporiser's loop beside the mantle.
  k.turned('brass', BRASS, 0, 0, 0, [[70, 540], [60, 575], [24, 600], [22, 800], [78, 826], [84, 846], [36, 850], [30, 900], [46, 930], [46, 975], [0, 985]], 12);
  k.tube('copper', COPPER, [V(0.03, 0.88, 0), V(0.085, 0.93, 0), V(0.092, 1.1, 0), V(0.06, 1.26, 0), V(0, 1.285, 0)], 0.007, 9, 5);
  // The feed, up the outside of the pedestal from the floor.
  k.tube('copper', COPPER, [V(0.5, 0.03, 0.2), V(0.5, 0.2, 0.2), V(0.49, 0.38, 0.19), V(0.5, 0.54, 0.19)], 0.016, 6, 6);
  return k.done();
}

/** What turns: the brass that holds the glass, under a vented cowl. */
function frame() {
  const k = new Cast();
  k.turned('brass', BRASS, 0, 0, 0, [[448, 606], [448, 632], [300, 646], [286, 672], [262, 672]], 28);
  k.turned('brass', BRASS, 0, 0, 0, [[250, 1538], [282, 1542], [282, 1566], [200, 1600], [112, 1622], [96, 1626], [96, 1652], [128, 1656], [60, 1684], [0, 1692]], 24);
  for (let i = 0; i < PANELS; i++) {
    const a = ((i + 0.5) / PANELS) * Math.PI * 2;
    k.add(new TubeGeometry(new CatmullRomCurve3(LENS.filter((_, n) => n % 2 === 0).map(([r, y]) => V(Math.sin(a) * (r + 0.004), y, Math.cos(a) * (r + 0.004)))), 7, 0.0125, 4), 'brass', BRASS);
  }
  return k.done();
}

/**
 * The glass. Its prisms are drawn, not modelled: rings round the bull's-eye in each panel, and straight courses above and below.
 * Each ring's face is tilted, so that it catches a light of its own.
 */
function prisms(fire: { value: number }) {
  const m = new MeshStandardMaterial({ color: '#b9d3c6', roughness: 0.1, metalness: 0, transparent: true, depthWrite: false, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    shaded(s);
    s.uniforms.uFire = fire;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vL, vU, vR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vU = normalMatrix * vec3(0., 1., 0.); vR = normalMatrix * normalize(vec3(position.z, 0., -position.x));');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL, vU, vR; uniform float uFire; float gGroove, gEye, gDust;\n${NOISE}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { const float SPAN = 6.2831853 / ${PANELS.toFixed(1)};
          float turn = atan(vL.x, vL.z) / SPAN; vec2 q = vec2((fract(turn + .5) - .5) * SPAN * .385, vL.y - ${LAMP_FLAME.toFixed(2)});
          float round_ = length(q), inside = step(round_, .196);
          float course = mix(abs(q.y), round_, inside), wide = .028;
          vec2 out_ = mix(vec2(0., sign(q.y)), q / max(round_, .001), inside);
          gEye = 1. - smoothstep(.05, .056, round_);
          float t = fract((course - .054) / wide), blur = clamp(fwidth(course) / wide, 0., 1.);
          float lean = mix(.75 - t * .9, 0., smoothstep(.3, .9, blur));
          if (gEye > .5) { lean = round_ * 11.; t = .5; }
          gGroove = (1. - smoothstep(0., .1 + blur, min(t, 1. - t))) * (1. - .6 * smoothstep(.3, .9, blur));
          gGroove = max(gGroove, (1. - smoothstep(.002, .005 + fwidth(round_), abs(round_ - .196))) * .9);
          gDust = lf(vL * 14.) * .6 + lf(vL * 60. + 5.) * .4;
          normal = normalize(normal + (normalize(vR) * out_.x + normalize(vU) * out_.y) * lean); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{ float edge = pow(max(1. - abs(dot(normalize(vViewPosition), normal)), 0.), 2.);
          float dust = smoothstep(.42, .7, gDust + .12 * smoothstep(.2, .45, abs(vL.y - 1.1)));
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(.2, .3, .26), gGroove * .8);
          diffuseColor.a = clamp(.2 + edge * .38 + gGroove * .34 + dust * .2 - gEye * .08 + dot(totalSpecular, vec3(.4)), 0., .94);
          /* Lit, every ring carries the flame: white in the bull's-eyes, amber out toward the ends. */
          float high = 1. - smoothstep(.0, .46, abs(vL.y - 1.1));
          vec3 warm = mix(vec3(1., .42, .1), vec3(1., .74, .36), high);
          outgoingLight += warm * uFire * (.24 + .85 * high * high + .9 * gEye) * (1. - gGroove * .75) * (.75 + .5 * edge) * (1. - dust * .3);
          diffuseColor.a = min(diffuseColor.a + uFire * .16, .95); }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'great-lamp-glass';
  return m;
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;
const lathe = (profile: number[][], sides: number) => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides);
const COLD = new Color('#b8b0a0');
const HOT = new Color(5, 3.4, 1.7);

export interface GreatLamp {
  group: Group;
  /** 0 dead, 1 burning. */
  burn: (strength: number) => void;
  /** Turns the lens. A bull's-eye faces -z at 0. */
  turn: (angle: number) => void;
  triangles: number;
  dispose: () => void;
}

export function greatLamp(): GreatLamp {
  const fire = { value: 0 };
  const group = new Group();
  const iron = metal();
  const stand = new Mesh(pedestal(), iron);
  const lens = new Group();
  const brass = new Mesh(frame(), iron);
  const glass = new Mesh(lathe(LENS, 36), prisms(fire));
  glass.renderOrder = 2;
  lens.add(brass, glass);
  const glow = new MeshBasicMaterial({ color: '#000' });
  const cloth = new MeshStandardMaterial({ color: COLD, roughness: 1 });
  const mantle = new Mesh(lathe([[0.03, 0.98], [0.05, 1.03], [0.054, 1.09], [0.045, 1.16], [0.02, 1.215], [0, 1.225]], 12), cloth as Material);
  group.add(stand, mantle, lens);
  const meshes = [stand, brass, glass, mantle];
  return {
    group,
    burn: (k) => {
      fire.value = k;
      glow.color.copy(COLD).lerp(HOT, Math.min(1, k));
      mantle.material = k > 0.01 ? glow : cloth;
    },
    turn: (a) => { lens.rotation.y = a; },
    triangles: meshes.reduce((n, m) => n + count(m.geometry), 0),
    dispose: () => {
      meshes.forEach((m) => m.geometry.dispose());
      [iron, glass.material as Material, glow, cloth].forEach((m) => m.dispose());
    },
  };
}
