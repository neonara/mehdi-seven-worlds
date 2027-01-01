/**
 * Three ways of not working out what will not be seen. None changes the picture; on a full screen they are what keeps the
 * theatre smooth. The ward's rooms share a few big meshes, and its lamps a pool of lights that is always the same size.
 */
import { DoubleSide, Material, Mesh, MeshBasicMaterial, ShaderChunk, type Object3D } from 'three';

const DIRECT = 'RE_Direct( directLight,';
const LAMP = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
/** Out, out of reach, or behind the surface: such a lamp adds nothing, and is not worth measuring. */
const REACHES = `directLight.visible = false;
		if ( pointLight.color != vec3( 0.0 ) && dot( geometryNormal, pointLight.position - geometryPosition ) > 0.0 && ( pointLight.distance <= 0.0 || dot( pointLight.position - geometryPosition, pointLight.position - geometryPosition ) < pointLight.distance * pointLight.distance ) ) ${LAMP}`;
const thrifty = (glsl: string) =>
  glsl.replaceAll(DIRECT, `if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) ${DIRECT}`).replaceAll(LAMP, REACHES);

/** three works every light out in full for every pixel, even one that adds nothing. This skips those. */
export function skipDarkLights<M extends Material>(material: M): M {
  const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = thrifty(shader.fragmentShader.replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin));
  };
  material.customProgramCacheKey = () => `thrifty ${key}`;
  return material;
}

let depth: MeshBasicMaterial | null = null;
/** Draws only how far away `mesh` is, before everything else, so that what it hides is never lit. */
export function depthFirst(mesh: Mesh): Mesh {
  depth ??= new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, fog: false });
  const first = new Mesh(mesh.geometry, depth);
  first.renderOrder = -10;
  first.raycast = () => {};
  mesh.add(first);
  return mesh;
}

/** His arms and what they hold lie over a quarter of the screen: drawn before the room, the room behind them is never lit. */
export function armsFirst(scene: Object3D) {
  scene.traverse((o) => {
    if (!(o instanceof Mesh) || o.material instanceof Array || o.material.customProgramCacheKey() !== 'arms') return;
    o.renderOrder = -20;
    skipDarkLights(o.material);
  });
}
