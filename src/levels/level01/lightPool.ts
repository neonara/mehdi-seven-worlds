/**
 * A fixed number of real lights shared between many lamps. A constant light count
 * avoids shader recompiles, and the fade hides the hand-over between lamps.
 */
import type { LightSource } from './props';

export function assignLights(x: number, z: number, sources: readonly LightSource[], count: number) {
  const ranked = sources
    .map((source) => ({ source, distance: Math.hypot(source.x - x, source.z - z) }))
    .sort((a, b) => a.distance - b.distance);
  // The nearest lamp left without a light sets where the fade reaches zero.
  const cutoff = ranked[count]?.distance ?? Infinity;
  return ranked.slice(0, count).map(({ source, distance }) => ({
    source,
    intensity: source.intensity * Math.min(1, Math.max(0, (cutoff - distance) / 4)),
  }));
}
