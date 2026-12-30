/** The harbour's materials: baked surfaces, and what the sea does to anything that is under it. */
import { Color, DoubleSide, MeshStandardMaterial, Vector3, type Texture } from 'three';
import { BUILDINGS, LIGHTING, POOL, TOWER } from '../harbour.config';
import { NIGHT_SKY, SEA, type Look } from './look.config';
import { softNear } from './nearLight';
import { COLOUR_RANGE, type Surface, type Surfaces } from './surfaces';

/** Shared by every material and the water. `uSea` and `uPool` follow the tide and the cannery's own level. */
export const seaUniforms = {
  uTime: { value: 0 },
  uSea: { value: -0.4 },
  uPool: { value: -0.4 },
  uMoon: { value: new Vector3(...LIGHTING.moon.position).normalize() },
  uDeep: { value: new Color(SEA.deep) },
  uHaze: { value: new Color(NIGHT_SKY.horizon) },
};

const PARS = /* glsl */ `
varying vec3 vWp;
uniform float uTime, uSea, uPool; uniform vec3 uMoon, uDeep, uHaze;
float seaOver(vec3 p){
  bool pool = p.x > ${POOL.x0.toFixed(1)} && p.x < ${POOL.x1.toFixed(1)} && p.z > ${POOL.z0.toFixed(1)} && p.z < ${POOL.z1.toFixed(1)};
  return (pool ? uPool : uSea) - p.y;
}
float caustic(vec2 p){
  p = mod(p * 1.55, 6.28318) - 250.; vec2 i = p; float c = 1.; float t = uTime * .55 + 23.;
  for (int n = 0; n < 4; n++) {
    float k = t * (1. - 3.5 / float(n + 1));
    i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + k) / .005), p.y / (cos(i.y + k) / .005)));
  }
  c = 1.17 - pow(c / 4., 1.4); return min(pow(abs(c), 8.), 2.);
}`;

/** 1 in the open, 0 under a roof: rain leaves no puddles indoors, and the moon must not shine in one. */
const OPEN_AIR = `float openAir(vec2 p){
${[...BUILDINGS, { x0: TOWER.x - 3, x1: TOWER.x + 3, z0: TOWER.z - 3, z1: TOWER.z + 3 }]
  .map((b) => `  if (p.x > ${b.x0.toFixed(1)} && p.x < ${b.x1.toFixed(1)} && p.y > ${b.z0.toFixed(1)} && p.y < ${b.z1.toFixed(1)}) return 0.;`)
  .join('\n')}
  return 1.;
}`;

type Kind = 'plain' | 'rock' | 'street';

function patch(m: MeshStandardMaterial, kind: Kind, look: Look, surfaces: Surfaces) {
  const extra = { tMoss: { value: surfaces.moss }, tWet: { value: surfaces.wet } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, seaUniforms, extra);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\n${OPEN_AIR}\nuniform sampler2D tMoss, tWet;`);
    let lights = softNear();
    if (look.caustics)
      // On the moon's own light, along its own direction, so patterns bend over steps and stop in shadow.
      lights = lights.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        `getDirectionalLightInfo( directionalLight, directLight );
          float under = seaOver(vWp);
          if (under > 0.) directLight.color *= mix(1., .5 + caustic(vWp.xz + uMoon.xz / uMoon.y * under * .55) * 7., smoothstep(0., .12, under));`,
      );
    f = f.replace('#include <lights_fragment_begin>', lights);
    if (kind === 'rock')
      f = f.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); vec3 tw = pow(abs(wn), vec3(4.)); tw /= tw.x + tw.y + tw.z;
          vec3 mo = texture2D(tMoss, vWp.zy * .4).rgb * tw.x + texture2D(tMoss, vWp.xz * .4).rgb * tw.y + texture2D(tMoss, vWp.xy * .4).rgb * tw.z;
          float patchy = texture2D(tWet, vWp.xz * .11 + vWp.y * .07).g;
          float k = smoothstep(.5, .72, wn.y + patchy * .3) * smoothstep(1.4, 2.4, vWp.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, mo, k); }`,
      );
    if (kind === 'street')
      f = f.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec4 w = texture2D(tWet, vWp.xz / 23.) * openAir(vWp.xz); float up = smoothstep(.9, .99, inverseTransformDirection(nonPerturbedNormal, viewMatrix).y);
          float pud = w.r * up; normal = normalize(mix(normal, nonPerturbedNormal, pud * .98));
          roughnessFactor = mix(mix(roughnessFactor, .6, w.g * up * .6), .06, pud); diffuseColor.rgb *= mix(1., .55, max(w.g * .5, pud) * up); }`,
      );
    // Fog before the tone curve, not after it, so that far things meet the sky's colour with or without the cinematic pass.
    // Its own colour is used because three hands over one already converted for the screen when there is no such pass.
    f = f
      .replace('#include <fog_fragment>', '')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));\n#include <tonemapping_fragment>');
    s.fragmentShader = f.replace(
      '#include <opaque_fragment>',
      `{ float d = seaOver(vWp);
        /* A dark line of wet just above the water, then the water's own colour below it. */
        outgoingLight *= mix(.62, 1., smoothstep(-.03, -.3, d));
        if (d > 0.) { float path = d / max(.16, normalize(cameraPosition - vWp).y); outgoingLight = mix(uDeep, outgoingLight * vec3(.7, .95, 1.), exp(-path * ${SEA.murk.toFixed(2)})); } }
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => `harbour-${kind}-${look.caustics}`;
  return m;
}

export type MaterialName =
  | 'street' | 'ashlar' | 'tower' | 'plaster' | 'roof' | 'planks' | 'timber' | 'crate' | 'barrel' | 'hull' | 'rock' | 'mud' | 'sand' | 'iron' | 'glass' | 'trunk' | 'leaf' | 'rope';

export function harbourMaterials(surfaces: Surfaces, look: Look): Record<MaterialName, MeshStandardMaterial> {
  const make = (color: string, surface: Surface | null, roughness: number, { kind = 'plain' as Kind, metalness = 0, bump = 1 } = {}) => {
    const m = new MeshStandardMaterial({ roughness, metalness, side: DoubleSide, vertexColors: true });
    m.color.set(color).multiplyScalar(surface ? COLOUR_RANGE : 1);
    m.map = surface?.map ?? (null as Texture | null);
    m.normalMap = surface?.normalMap ?? null;
    m.normalScale.setScalar(bump);
    return patch(m, kind, look, surfaces);
  };
  return {
    street: make('#77736b', surfaces.flags, 0.92, { kind: 'street' }),
    ashlar: make('#827c71', surfaces.ashlar, 0.92, { kind: 'rock' }),
    tower: make('#a39d90', surfaces.ashlar, 0.9),
    plaster: make('#ffffff', surfaces.plaster, 0.95),
    roof: make('#8d4a30', surfaces.roof, 0.85),
    planks: make('#7a5c3e', surfaces.planks, 0.8),
    timber: make('#54392a', surfaces.timber, 0.85),
    crate: make('#96693f', surfaces.timber, 0.85),
    barrel: make('#6f4a2c', surfaces.planks, 0.75),
    hull: make('#513522', surfaces.planks, 0.75),
    rock: make('#79736a', surfaces.rock, 0.95, { kind: 'rock' }),
    mud: make('#4a443a', surfaces.silt, 0.55),
    sand: make('#6d6350', surfaces.silt, 0.8),
    iron: make('#35363a', null, 0.45, { metalness: 0.7 }),
    glass: make('#0f1a22', null, 0.12),
    trunk: make('#6d5740', surfaces.timber, 0.95),
    leaf: make('#3d5a2a', null, 0.6),
    rope: make('#8f7a54', null, 1),
  };
}
