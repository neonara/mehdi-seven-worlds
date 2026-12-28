/** The key fragment: the approved model World 1 and World 3 use, unchanged. Only how much of a very near light it takes is set here. */
import { Mesh, MeshStandardMaterial, ShaderChunk, type Object3D } from 'three';

export const FRAGMENT_URL = `${import.meta.env.BASE_URL}assets/props/PROP_KeyFragment.glb`;
/** It hangs a hand's breadth over the lamp's flame, or beside the lantern's light in the hand: at full strength either bleaches it. */
const NEAR_LIGHT = 0.22;

export function keyFragment(source: Object3D) {
  const model = source.clone(true);
  const made: MeshStandardMaterial[] = [];
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = (o.material as MeshStandardMaterial).clone();
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        ShaderChunk.lights_fragment_begin.replace(
          'getPointLightInfo( pointLight, geometryPosition, directLight );',
          `getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= ${NEAR_LIGHT.toFixed(2)};`,
        ),
      );
    };
    m.customProgramCacheKey = () => 'key-fragment-near';
    o.material = m;
    made.push(m);
  });
  // The shape and picture belong to the loaded file, which other worlds share: only the materials are ours to free.
  return { model, dispose: () => made.forEach((m) => m.dispose()) };
}
