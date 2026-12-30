/** One drowned figure: its three stances, the water that runs from its hands, and the dark under its feet. */
import {
  BufferAttribute, CapsuleGeometry, CircleGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderChunk, Vector3,
  type BufferGeometry, type Object3D, type Texture,
} from 'three';
import { NOISE } from '../look/stormLantern';
import type { Outfit } from './choir.config';

export type Stance = 'stand' | 'left' | 'right';
export const STANCES: readonly Stance[] = ['stand', 'left', 'right'];

/** Where water runs from: the hands, or the fingertips of folded ones. Metres, in the figure's own frame. */
const RUNS: Record<Outfit, readonly [number, number, number][]> = {
  coat: [[0.262, 0.61, 0.05], [-0.262, 0.61, 0.05]],
  dress: [[0.045, 0.82, 0.21], [-0.045, 0.82, 0.21]],
  cap: [[0.222, 0.58, 0.05], [-0.222, 0.58, 0.05]],
};
const DROPS = 3;

/** The stride is the one the figures were built with (figures.glsl), here at any point of it. */
const WARP = `
{ float up = position.y;
  transformed.z += uWalk * tanh(position.x / .07) * .21 * clamp(1. - up / .95, 0., 1.) + abs(uWalk) * .1 * max(up - .9, 0.);
  transformed.x += uWalk * .02 * max(up - .9, 0.);
  float back = max(up - .45, 0.); transformed.z -= uReel * (.34 * back + .2 * back * back); transformed.y -= uReel * .16 * back * back;
  // The pipe comes from the player's left: they are thrown to the right of it.
  transformed.x += uReel * (.3 * back + .28 * back * back); }`;

/** Soaked cloth and skin. Given the two textures, the fine shape comes from the baked view of the figure, front or back. */
export interface SoakedOptions {
  /** How deep the figure is, front to back: the span its detail texture was baked over (scripts/assets/field-figure.mjs). */
  depth?: readonly [number, number];
  /** A strong light on it, 0 to 1, and where from: the lighthouse's lamp, which is no light of the scene's own. */
  lamp?: { on: { value: number }; from: Vector3 };
  /** The standing figure bent: into a stride (-1 to 1) and thrown back (0 to 1). */
  warp?: { walk: { value: number }; reel: { value: number } };
}
export function soaked(colour: Texture | null, detail: Texture | null, { depth = [-0.42, 0.5], lamp, warp }: SoakedOptions = {}) {
  const fine = !!colour && !!detail;
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = (s) => {
    if (fine) Object.assign(s.uniforms, { uColour: { value: colour }, uDetail: { value: detail } });
    if (lamp) Object.assign(s.uniforms, { uLamp: lamp.on, uFrom: { value: lamp.from } });
    if (warp) Object.assign(s.uniforms, { uWalk: warp.walk, uReel: warp.reel });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 view; varying vec2 vView; varying vec3 vBody, vShape; varying mat3 vTurn;' + (warp ? '\nuniform float uWalk, uReel;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvView = view; vBody = position; vShape = normal; vTurn = normalMatrix;' + (warp ? WARP : ''));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vView; varying vec3 vBody, vShape; varying mat3 vTurn; ${fine ? 'uniform sampler2D uColour, uDetail;' : ''} ${lamp ? 'uniform float uLamp; uniform vec3 uFrom;' : ''}\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        `vec3 shape = normalize(vShape); vec3 cloth = vColor.rgb;
        ${fine ? `{ vec3 d = texture2D(uDetail, vView).xyz; float side = vView.x < .5 ? 1. : -1.; vec2 flat_ = d.xy * 2. - 1.;
          vec3 close = vec3(flat_, side * sqrt(max(0., 1. - dot(flat_, flat_))));
          // Only where that view really saw this part of the body, and not edge on.
          float use = smoothstep(.12, .38, side * shape.z) * (1. - smoothstep(.03, .06, abs(mix(${depth[0].toFixed(2)}, ${depth[1].toFixed(2)}, d.z) - vBody.z)));
          shape = normalize(mix(shape, close, use)); cloth = mix(cloth, texture2D(uColour, vView).rgb, use); }` : ''}
        diffuseColor.rgb *= cloth;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float skin = smoothstep(.14, .3, cloth.g), hair = 1. - smoothstep(.02, .05, cloth.g);
        float rivulet = smoothstep(.5, .8, lf(vec3(vBody.x * 70., vBody.y * 5., vBody.z * 70.)));
        float roughnessFactor = ${lamp ? 'mix(.78, .45, skin)' : 'mix(mix(.56, .4, skin), .3, hair)'} - rivulet * .16;`,
      )
      // The moon behind them, on the wet edge of the shape: what is seen of one that no lamp reaches.
      .replace(
        '#include <emissivemap_fragment>',
        `float edge = pow(clamp(1. - dot(normal, normalize(vViewPosition)), 0., 1.), 2.6);
        totalEmissiveRadiance += vec3(.05, .083, .134) * (edge * (.45 + .55 * clamp(shape.y + .6, 0., 1.)) + .035 + cloth * .12);
        ${lamp ? 'totalEmissiveRadiance += cloth * vec3(1., .8, .5) * uLamp * (.12 + 2.6 * max(dot(normal, normalize((viewMatrix * vec4(uFrom, 0.)).xyz)), 0.));' : ''}`,
      )
      // The lantern hangs by the player's head: an arm's length off it would bleach the face it is there to show.
      .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace(
        'getPointLightInfo( pointLight, geometryPosition, directLight );',
        'getPointLightInfo( pointLight, geometryPosition, directLight );\ndirectLight.color *= mix(.26, 1., smoothstep(.5, 4.5, length(pointLight.position - geometryPosition)));',
      ))
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vTurn * shape);');
  };
  m.customProgramCacheKey = () => `choir-${fine}-${depth}-${!!lamp}-${!!warp}`;
  return m;
}

/** A soft dark round under the feet. */
function shade() {
  const g = new CircleGeometry(0.62, 24).rotateX(-Math.PI / 2);
  const c = new Float32Array(g.getAttribute('position').count * 4);
  c[3] = 0.6;
  g.setAttribute('color', new BufferAttribute(c, 4));
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  m.position.y = 0.012;
  return m;
}

/** The nine shapes, once each: every figure in the same clothes shares them. */
export function figureBodies(models: Object3D) {
  const made = new Map<string, BufferGeometry>();
  return {
    of(outfit: Outfit, stance: Stance | 'reach' | 'kneel') {
      const name = `${outfit}-${stance}`;
      let g = made.get(name);
      if (!g) {
        const from = models.getObjectByName(name) as Mesh | undefined;
        if (!from) throw new Error(`choir.glb has no ${name}`);
        g = (from.geometry as BufferGeometry).clone();
        g.setAttribute('view', g.getAttribute('uv'));
        g.computeBoundingBox();
        made.set(name, g);
      }
      return g;
    },
    dispose: () => made.forEach((g) => g.dispose()),
  };
}

export function drownedFigure(bodies: ReturnType<typeof figureBodies>, outfit: Outfit, near: MeshStandardMaterial, far: MeshStandardMaterial) {
  const group = new Group();
  group.name = `choir-${outfit}`;
  const stances = {} as Record<Stance, Mesh>;
  for (const stance of STANCES) {
    const g = bodies.of(outfit, stance);
    const mesh = new Mesh(g, stance === 'stand' ? near : far);
    // Hems hang unevenly: whatever the shape, its lowest point touches the ground.
    mesh.position.y = -g.boundingBox!.min.y - 0.005;
    mesh.visible = stance === 'stand';
    stances[stance] = mesh;
    group.add(mesh);
  }
  const more: Mesh[] = [];
  const ground = shade();
  group.add(ground);
  const runs = RUNS[outfit];
  const drops = new InstancedMesh(new CapsuleGeometry(0.0032, 0.03, 2, 5), new MeshStandardMaterial({ color: '#b9ccd2', roughness: 0.12 }), runs.length * DROPS);
  drops.frustumCulled = false;
  group.add(drops);
  const at = new Matrix4();

  return {
    group,
    /** Another shape of the same figure, and the only one seen while it is shown. */
    add(g: BufferGeometry, m: MeshStandardMaterial) {
      const mesh = new Mesh(g, m);
      mesh.visible = false;
      more.push(mesh);
      group.add(mesh);
      return mesh;
    },
    show(one: Mesh | null) {
      for (const m of more) m.visible = m === one;
      if (one) for (const s of STANCES) stances[s].visible = false;
    },
    pose(stance: Stance) {
      for (const s of STANCES) stances[s].visible = s === stance;
    },
    /** 1 there, 0 gone: what goes with the body. The body itself fades by its own material, if that is see-through. */
    fade(k: number) {
      (ground.material as MeshBasicMaterial).opacity = k;
      drops.visible = k > 0.6;
    },
    /** The water that never stops: each drop gathers at the hand, falls, and is followed by the next. */
    run(t: number) {
      runs.forEach(([x, y, z], i) => {
        for (let k = 0; k < DROPS; k++) {
          const p = (t * 0.9 + k / DROPS + i * 0.41) % 1;
          const fallen = p < 0.25 ? 0 : 0.5 * 9.8 * ((p - 0.25) / 0.9) ** 2;
          const size = p < 0.25 ? p * 4 : fallen > y - 0.03 ? 0 : 1;
          at.makeScale(size, size, size).setPosition(x, y - Math.min(fallen, y), z);
          drops.setMatrixAt(i * DROPS + k, at);
        }
      });
      drops.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of [ground, drops]) {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      }
      drops.dispose();
    },
  };
}
