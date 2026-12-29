/**
 * Age and weather for World 1's materials: uneven colour that hides the texture repeat, rain streaks and rising damp on
 * walls, wet patches on the ground, moss, and old plaster fallen away to the stone behind it. It is worked out in the
 * shader from the place in the world, so it never repeats with the texture and costs no extra geometry or downloads.
 *
 * Looks only. The materials are copies that belong to World 1: World 3 borrows the same textures and is not touched.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, type Material, type MeshStandardMaterial, type Texture } from 'three';
import type { TextureSet } from '../../core/assets';

export interface Weather {
  /** Multiplies the texture's colour; above 1 brings a very dark texture back up to where its detail can be seen. */
  lift: number;
  /** Large, slow changes of lightness across the surface, 0 to 1. */
  mottle: number;
  /** Rain stains running down walls, 0 to 1. */
  streak: number;
  /** Damp: rising from the foot of a wall, lying in patches on the flat, 0 to 1. */
  damp: number;
  /** Moss in the damp places, 0 to 1. */
  moss: number;
  /** How much of the plaster has fallen, 0 to 1. Only plaster has stone behind it. */
  bare: number;
  /** Strength of the texture's own relief; 1 is as authored. */
  relief: number;
}

const base: Weather = { lift: 1, mottle: 0.3, streak: 0, damp: 0, moss: 0, bare: 0, relief: 1 };

export const WEATHER: Record<TextureSet, Weather> = {
  Cobble: { ...base, mottle: 0.34, damp: 0.85, moss: 0.25, relief: 1.05 },
  StoneWall: { ...base, lift: 1.15, mottle: 0.4, streak: 0.55, damp: 0.8, moss: 0.6, relief: 1.2 },
  StoneBlock: { ...base, lift: 1.6, mottle: 0.4, streak: 0.6, damp: 0.7, moss: 0.5, relief: 1.1 },
  Plaster: { ...base, lift: 2.6, mottle: 0.45, streak: 0.95, damp: 0.6, moss: 0.25, bare: 0.5, relief: 1.5 },
  Slate: { ...base, mottle: 0.45, moss: 0.55, relief: 1.6 },
  Planks: { ...base, lift: 1.5, mottle: 0.5, streak: 0.5, damp: 0.5, moss: 0.2, relief: 1.5 },
  Mud: { ...base, mottle: 0.4, damp: 0.9, relief: 1.3 },
  Flagstone: { ...base, mottle: 0.35, damp: 0.4, relief: 1.2 },
};

export const NOISE_SIZE = 128;

/** Four seamless noises, from broad to fine, as bytes: R 4 cells across, G 8, B 16, A 32; each with two finer octaves. */
export function noiseBytes(size = NOISE_SIZE, seed = 20261217): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * size * 4);
  let s = seed;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lattice = (cells: number) => {
    const v = Float32Array.from({ length: cells * cells }, random);
    return (x: number, y: number) => {
      const [fx, fy] = [(x / size) * cells, (y / size) * cells];
      const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
      const ease = (t: number) => t * t * (3 - 2 * t);
      const [tx, ty] = [ease(fx - ix), ease(fy - iy)];
      const at = (i: number, j: number) => v[(j % cells) * cells + (i % cells)];
      return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
    };
  };
  [4, 8, 16, 32].forEach((cells, channel) => {
    const octaves = [lattice(cells), lattice(cells * 2), lattice(Math.min(size / 2, cells * 4))];
    const value = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) value[y * size + x] = octaves[0](x, y) * 0.55 + octaves[1](x, y) * 0.29 + octaves[2](x, y) * 0.16;
    // Stretched to the whole range, so a threshold means the same share of the surface on every channel.
    const low = value.reduce((a, b) => Math.min(a, b));
    const high = value.reduce((a, b) => Math.max(a, b));
    value.forEach((v, i) => (out[i * 4 + channel] = Math.round(((v - low) / (high - low)) * 255)));
  });
  return out;
}

export function noiseTexture() {
  const t = new DataTexture(noiseBytes(), NOISE_SIZE, NOISE_SIZE, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const VERTEX_HEAD = /* glsl */ `
varying vec3 vAgePlace;
varying vec3 vAgeNormal;
`;

const VERTEX = /* glsl */ `
{
  vec4 agePlace = vec4( transformed, 1.0 );
  vec3 ageNormal = normal;
  #ifdef USE_INSTANCING
    agePlace = instanceMatrix * agePlace;
    ageNormal = mat3( instanceMatrix ) * ageNormal;
  #endif
  vAgePlace = ( modelMatrix * agePlace ).xyz;
  vAgeNormal = mat3( modelMatrix ) * ageNormal;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vAgePlace;
varying vec3 vAgeNormal;
uniform sampler2D uAgeNoise;
uniform vec4 uAge; // lift, mottle, streak, damp
uniform vec2 uAgeMore; // moss, bare
#ifdef AGE_BARE
  uniform sampler2D uAgeStone;
  uniform sampler2D uAgeStoneNormal;
#endif
float ageWet = 0.0;
float ageBare = 0.0;
`;

const COLOUR = /* glsl */ `
{
  vec3 n = normalize( vAgeNormal );
  float flatness = smoothstep( 0.45, 0.85, abs( n.y ) );
  float wall = 1.0 - flatness;
  // Metres along the wall and up it, or across the ground.
  vec2 along = normalize( vec2( - n.z, n.x ) + 1e-5 );
  vec2 place = mix( vec2( dot( vAgePlace.xz, along ), vAgePlace.y ), vAgePlace.xz, step( 0.7, abs( n.y ) ) );
  vec4 broad = texture2D( uAgeNoise, place * 0.043 );
  vec4 near = texture2D( uAgeNoise, place * 0.19 + vec2( 0.37, 0.71 ) );

  #ifdef AGE_BARE
    // Plaster falls first low down and where the damp gets in.
    float loss = near.r * 0.6 + broad.b * 0.4 + ( near.a - 0.5 ) * 0.16;
    float edge = 1.0 - uAgeMore.y * 0.62;
    ageBare = smoothstep( edge, edge + 0.018, loss );
    vec3 behind = texture2D( uAgeStone, vMapUv ).rgb * 0.62;
    // The broken edge: a dark line under the lip, a pale one of fresh lime on it.
    float lip = smoothstep( edge - 0.03, edge, loss ) * ( 1.0 - ageBare );
    diffuseColor.rgb = mix( diffuseColor.rgb * uAge.x * ( 1.0 + lip * 0.35 ), behind, ageBare );
    diffuseColor.rgb *= 1.0 - 0.55 * ageBare * ( 1.0 - smoothstep( edge + 0.018, edge + 0.07, loss ) );
  #else
    diffuseColor.rgb *= uAge.x;
  #endif

  float mottle = ( broad.r - 0.5 ) * 0.9 + ( near.g - 0.5 ) * 0.7;
  diffuseColor.rgb *= max( 0.25, 1.0 + mottle * 1.5 * uAge.y );
  // Warm where it is dry, cold where it is not: a small change of hue, never a change of colour.
  diffuseColor.rgb *= mix( vec3( 1.05, 1.0, 0.94 ), vec3( 0.95, 1.0, 1.05 ), broad.g );

  // Rain stains: narrow across, long down.
  float run = texture2D( uAgeNoise, vec2( place.x * 0.16, place.y * 0.012 + 0.2 ) ).a;
  float streak = smoothstep( 0.52, 0.82, run ) * ( 0.45 + 0.55 * near.g ) * wall * uAge.z;
  // Damp creeping up from the ground, with an uneven tide line.
  float tide = 0.25 + near.r * 1.1;
  float rising = ( 1.0 - smoothstep( tide * 0.55, tide, vAgePlace.y ) ) * wall;
  float lying = smoothstep( 0.4, 0.66, broad.b * 0.55 + near.r * 0.45 ) * flatness;
  float damp = max( rising, lying ) * uAge.w;
  ageWet = clamp( max( damp, streak * 0.7 ), 0.0, 1.0 );
  diffuseColor.rgb *= 1.0 - 0.42 * damp;
  diffuseColor.rgb *= 1.0 - 0.5 * streak;

  float mossy = smoothstep( 0.5, 0.74, near.b * 0.6 + broad.a * 0.4 ) * uAgeMore.x;
  mossy *= mix( 1.0 - smoothstep( 0.2, 1.9, vAgePlace.y ), 1.0, max( flatness, smoothstep( 0.35, 0.6, n.y ) ) );
  float grain = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.86, 0.36 ) * ( grain * 0.75 + 0.012 ), mossy * 0.8 );
}
`;

const ROUGHNESS = /* glsl */ `
// Wet is smoother, but never mirror-smooth on a bumpy surface: that sparkles. Far away the bumps are smaller than a pixel, so
// what they would scatter is added back as roughness.
// The rough parts, moss and mortar, soak the water up: only the stone itself shines.
roughnessFactor = clamp( mix( roughnessFactor, roughnessFactor * 0.55, ageWet * ( 1.0 - smoothstep( 0.36, 0.5, roughnessFactor ) ) ), 0.3, 1.0 );
roughnessFactor = max( roughnessFactor, 0.62 * smoothstep( 0.4, 0.52, roughnessFactor ) );
roughnessFactor = min( 1.0, roughnessFactor + 0.22 * smoothstep( 4.0, 22.0, length( vViewPosition ) ) );
`;

const NORMAL = /* glsl */ `
#ifdef AGE_BARE
  normal = normalize( mix( normal, normalize( tbn * ( texture2D( uAgeStoneNormal, vNormalMapUv ).xyz * 2.0 - 1.0 ) ), ageBare ) );
#endif
`;

/** What the shader needs from three's own chunks. A new three.js that renames one is caught by the unit test. */
export const HOOKS = {
  vertex: ['#include <common>', '#include <project_vertex>'],
  fragment: ['#include <common>', '#include <map_fragment>'],
  detail: ['#include <roughnessmap_fragment>', '#include <normal_fragment_maps>'],
} as const;

const after = (source: string, hook: string, extra: string) => source.replace(hook, `${hook}\n${extra}`);

/** Ages `material` in place. `stone` is what shows where plaster has fallen, and is only used by plaster. */
export function weather(material: Material, set: TextureSet, noise: Texture, stone?: Material) {
  const w = WEATHER[set];
  const m = material as MeshStandardMaterial;
  const behind = stone as MeshStandardMaterial | undefined;
  // The low tier has no relief maps, and no spare time for a second texture.
  const bare = w.bare > 0 && !!m.normalMap && !!behind?.map && !!behind.normalMap;
  if (m.normalMap) m.normalScale.setScalar(w.relief);
  if (bare) m.defines = { ...m.defines, AGE_BARE: '' };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uAgeNoise = { value: noise };
    shader.uniforms.uAge = { value: [w.lift, w.mottle, w.streak, w.damp] };
    shader.uniforms.uAgeMore = { value: [w.moss, w.bare] };
    if (bare) {
      shader.uniforms.uAgeStone = { value: behind!.map };
      shader.uniforms.uAgeStoneNormal = { value: behind!.normalMap };
    }
    shader.vertexShader = after(after(shader.vertexShader, HOOKS.vertex[0], VERTEX_HEAD), HOOKS.vertex[1], VERTEX);
    let f = after(after(shader.fragmentShader, HOOKS.fragment[0], FRAGMENT_HEAD), HOOKS.fragment[1], COLOUR);
    f = after(after(f, HOOKS.detail[0], ROUGHNESS), HOOKS.detail[1], NORMAL);
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `aged${bare ? '-bare' : ''}`;
  m.needsUpdate = true;
  return material;
}

const GLASS = /* glsl */ `
{
  vec3 n = normalize( vAgeNormal );
  vec2 place = vec2( dot( vAgePlace.xz, normalize( vec2( - n.z, n.x ) + 1e-5 ) ), vAgePlace.y );
  vec4 dirt = texture2D( uAgeNoise, place * 0.31 );
  float run = texture2D( uAgeNoise, vec2( place.x * 0.5, place.y * 0.05 ) ).a;
  // Old panes: dusty, unevenly clear, streaked by the rain.
  diffuseColor.rgb *= 0.62 + 0.5 * dirt.g - 0.3 * smoothstep( 0.5, 0.85, run );
}
`;

/** Dirt on a window. Its colour stays the owner's to set: the church's windows are recoloured when the power returns. */
export function dirtyGlass(material: Material, noise: Texture) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAgeNoise = { value: noise };
    shader.uniforms.uAge = { value: [1, 0, 0, 0] };
    shader.uniforms.uAgeMore = { value: [0, 0] };
    shader.vertexShader = after(after(shader.vertexShader, HOOKS.vertex[0], VERTEX_HEAD), HOOKS.vertex[1], VERTEX);
    shader.fragmentShader = after(after(shader.fragmentShader, HOOKS.fragment[0], FRAGMENT_HEAD), HOOKS.fragment[1], GLASS);
  };
  material.customProgramCacheKey = () => 'old-glass';
  material.needsUpdate = true;
  return material;
}
