/**
 * A message in a bottle, built in code: sea-worn glass, a wax seal, and a letter rolled up inside. It lies on y = 0 with its neck
 * along +x. The letter shows only its blank back: what it says is on the card.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshStandardMaterial, TorusGeometry, Vector2, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE } from './stormLantern';

/** Outer radius of the body, metres. */
const BODY = 0.052;
/** The glass, wax and letter are first made upright, base at y = 0: [radius, height] in millimetres. */
const GLASS = [[0, 14], [22, 9], [36, 0], [48, 3], [52, 13], [52, 188], [49, 208], [40, 230], [26, 250], [18.5, 268], [16.5, 290], [16.5, 316], [21, 319], [21, 333], [17, 335]];
const WAX = [[17.5, 306], [20.5, 308], [23.4, 320], [23.6, 334], [20, 350], [11, 357], [0, 358]];
export type GlassColour = 'green' | 'brown' | 'blue';
const TINTS: Record<GlassColour, string> = { green: '#4f7d58', brown: '#8a5a2c', blue: '#5f8f98' };

const lathe = (profile: number[][], sides: number) => new LatheGeometry(profile.map(([r, h]) => new Vector2(r / 1000, h / 1000)), sides);

/** The rolled sheet: a loose spiral, so that its end shows the turns, with one end pulled out a little. */
function roll() {
  const position: number[] = [];
  const index: number[] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * Math.PI * 2 * 2.6;
    const r = 0.013 + 0.0125 * t;
    for (const end of [0, 1]) position.push(Math.cos(a) * r, 0.026 + end * 0.182 + (1 - t) * 0.012 * (end ? 1 : 0.2), Math.sin(a) * r);
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function tinted(g: BufferGeometry, hex: string, paper: number) {
  const n = g.index ? g.toNonIndexed() : g;
  const count = n.getAttribute('position').count;
  const c = new Color(hex);
  const colour = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colour, i * 3);
  n.setAttribute('color', new BufferAttribute(colour, 3));
  n.setAttribute('paper', new BufferAttribute(new Float32Array(count).fill(paper), 1));
  n.deleteAttribute('uv');
  return n;
}

/** The letter, the string round it and the wax: paper yellowed at its edges and lit a little from nowhere, so that it is found. */
function solid() {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float paper; varying float vPaper; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaper = paper; vL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPaper; varying vec3 vL;\n${NOISE}`).replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      { float a = lf(vL * 45.), b = lf(vL * 190.);
        if (vPaper > .5) { float ends = smoothstep(.022, 0., min(vL.x - .024, .22 - vL.x)); diffuseColor.rgb *= mix(vec3(1.), vec3(.62, .43, .24), clamp(ends * .7 + smoothstep(.5, .8, a) * .55, 0., 1.)) * mix(.85, 1.08, b);
          totalEmissiveRadiance += diffuseColor.rgb * .8; }
        else { diffuseColor.rgb *= mix(.6, 1.2, a); roughnessFactor = .45; } }`,
    );
  };
  m.customProgramCacheKey = () => 'message-letter';
  return m;
}

/** Bottle glass, frosted in patches by sand and with a line of salt along the side it lies on. */
function glass(colour: GlassColour) {
  const m = new MeshStandardMaterial({ color: TINTS[colour], roughness: 0.12, transparent: true, depthWrite: false, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vL; float gFrost;\n${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        gFrost = smoothstep(.46, .7, lf(vL * vec3(16., 26., 26.)) * .75 + lf(vL * 130.) * .25); roughnessFactor = mix(.12, .75, gFrost);`)
      .replace(
        '#include <opaque_fragment>',
        `{ float edge = pow(max(1. - abs(dot(normalize(vViewPosition), normal)), 0.), 2.);
          float salt = smoothstep(.024, .006, vL.y + .012 * lf(vL * 70.));
          outgoingLight = mix(outgoingLight, outgoingLight * 1.5 + vec3(.012, .016, .016), max(gFrost * .5, salt));
          /* A glint, not a flare: the moon in clean glass would bloom across the view. */
          outgoingLight = min(outgoingLight, vec3(.55));
          diffuseColor.a = clamp(.14 + edge * .55 + gFrost * .16 + salt * .3 + dot(totalSpecular, vec3(.4)), 0., .92); }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'message-glass';
  return m;
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

export function messageBottle(colour: GlassColour) {
  // Laid down: what was up is now +x, and the letter has slid to the lower side of the glass.
  const down = (g: BufferGeometry, y = BODY) => g.rotateZ(-Math.PI / 2).translate(0, y, 0);
  const low = 0.0285;
  const parts = [
    tinted(down(roll(), low), '#d9c9a0', 1),
    tinted(new TorusGeometry(0.0262, 0.0018, 5, 16).rotateY(Math.PI / 2).translate(0.118, low, 0), '#6d4a26', 0),
    tinted(down(lathe(WAX, 14)), '#571714', 0),
    // Wax that ran before it set.
    ...[[0.5, 0.028], [2.3, 0.02], [4.1, 0.034]].map(([a, long]) => {
      const drip = lathe([[0, 0], [3.4, 2], [3.6, 6], [2.4, long * 1000], [0, long * 1000 + 2]], 6);
      return tinted(drip.rotateZ(Math.PI / 2).translate(0.326, BODY + Math.cos(a) * 0.0195, Math.sin(a) * 0.0195), '#571714', 0);
    }),
  ];
  const inside = new Mesh(mergeGeometries(parts)!, solid());
  parts.forEach((p) => p.dispose());
  const bottle = new Mesh(down(lathe(GLASS, 20)), glass(colour));
  bottle.renderOrder = 1;
  const group = new Group();
  // Turned and moved about its middle, not its base.
  for (const m of [inside, bottle]) m.position.x = -0.17;
  group.add(inside, bottle);
  return {
    group,
    triangles: count(inside.geometry) + count(bottle.geometry),
    dispose: () => {
      for (const m of [inside, bottle]) {
        m.geometry.dispose();
        (m.material as Material).dispose();
      }
    },
  };
}
