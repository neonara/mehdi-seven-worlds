/**
 * How dark the Watcher is drawn. Its textures were made to read in daylight
 * renders; under the flashlight that turned it khaki, so the game holds them back.
 */
import { Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D } from 'three';
import { WATCHER } from './watcher.config';

export function applyLook(model: Object3D) {
  const { cloth, skin, face, sheen, eyes } = WATCHER.look;
  model.traverse((o) => {
    const material = o instanceof Mesh ? o.material : null;
    if (!(material instanceof MeshStandardMaterial)) return;
    // Set outright, never scaled: the loaded model is shared and this runs again on each restart.
    if (material.name.endsWith('_glint')) {
      material.emissiveIntensity = eyes;
      return;
    }
    material.color.setScalar(material.name.endsWith('_cloth') ? cloth : material.name.endsWith('_matte') ? face : skin);
    // No wet highlights: they read as pale cloth and break up the silhouette.
    material.roughnessMap = null;
    material.roughness = 1;
    if (material instanceof MeshPhysicalMaterial) material.specularIntensity = Math.min(material.specularIntensity, sheen);
    material.needsUpdate = true;
  });
}
