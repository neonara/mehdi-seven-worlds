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

/** The materials it is made of, with the colour each glows without a flash. Kept so that a flash can be undone exactly. */
const resting = new WeakMap<MeshStandardMaterial, { r: number; g: number; b: number; intensity: number }>();

/**
 * Lights the Watcher up for a moment when the pipe lands: its cloth and skin glow, and its eyes flare.
 * `amount` is 0 to 1; 0 puts everything back exactly as it was. Brightness only, never a change of look.
 */
export function flashLook(model: Object3D, amount: number, strength: number = WATCHER.react.flash.strength) {
  model.traverse((o) => {
    const material = o instanceof Mesh ? o.material : null;
    if (!(material instanceof MeshStandardMaterial)) return;
    let was = resting.get(material);
    if (!was) {
      was = { r: material.emissive.r, g: material.emissive.g, b: material.emissive.b, intensity: material.emissiveIntensity };
      resting.set(material, was);
    }
    if (material.name.endsWith('_glint')) {
      material.emissiveIntensity = was.intensity * (1 + amount * 2.5);
      return;
    }
    material.emissive.setRGB(was.r + amount * strength, was.g + amount * strength, was.b + amount * strength * 1.05);
  });
}
