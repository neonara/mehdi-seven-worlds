/** Keeps a lamp from washing out what is right beside it: the carried lantern is an arm's length from every wall in a small room. */
import { ShaderChunk, type Material } from 'three';

const POINT = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
/** Metres. Nearer than this a lamp gets no stronger; from about 3 m on, its light is as it was. */
const NEAR = 2.2;
/** The falloff that is undone inside `NEAR`: the lantern's own (LIGHTING.lantern.decay). */
const DECAY = 1.2;

/** `lights_fragment_begin`, or a version of it already changed, with the point lights held back near the surface. */
export function softNear(lights: string = ShaderChunk.lights_fragment_begin): string {
  if (!lights.includes(POINT)) throw new Error('Harbour: the lighting shader has changed');
  return lights.replace(
    POINT,
    `${POINT}\n\t\tdirectLight.color *= pow(1. + pow(${NEAR.toFixed(1)} / max(distance(pointLight.position, geometryPosition), .05), 6.), ${(-DECAY / 6).toFixed(3)});`,
  );
}

/** The same for a model whose material is otherwise left alone. */
export function heldBack<T extends Material>(material: T): T {
  const m = material.clone() as T;
  m.onBeforeCompile = (s) => void (s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', softNear()));
  m.customProgramCacheKey = () => 'harbour-soft-near';
  return m;
}
