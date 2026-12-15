/**
 * Cinematic post-processing, V1: bloom, a cold grade, a soft vignette and faint film grain.
 * No three.js or React here, so tests can read it.
 */
import type { Quality } from '../../core/quality';

/** full: every effect. reduced: half-size bloom, no grain. off: the plain renderer, as before. */
export type PostLevel = 'full' | 'reduced' | 'off';

export const POST = {
  /** Master switch. false renders exactly as before post-processing existed. */
  enabled: true,
  /** Per graphics tier. Low is off: it is the tier for software rendering and weak phones. */
  byQuality: { high: 'full', medium: 'reduced', low: 'off' } as Record<Quality, PostLevel>,
  bloom: {
    /**
     * Only light above this survives into the glow, measured before tone mapping. Lamp
     * bulbs are emissive 3 and the torch lens glow is additive white; lit walls and the
     * torch-lit ground stay below it.
     */
    threshold: 1.0,
    smoothing: 0.2,
    intensity: 0.4,
    radius: 0.5,
    /** Bloom buffer size against the screen on the reduced level. */
    reducedScale: 0.5,
  },
  grade: {
    /** Shadows lean this colour. It is scaled to keep brightness, so it never darkens. */
    shadowTint: [0.86, 0.97, 1.2] as const,
    /** How far into the shadows the tint goes (0..1). */
    shadowAmount: 0.45,
    /** Colour left in cool and neutral areas; warm lamplight keeps its full colour. */
    saturation: 0.88,
  },
  vignette: { offset: 0.32, darkness: 0.42 },
  /** Film grain, scaled by brightness so the dark stays clean. */
  noise: { opacity: 0.035 },
} as const;

/** `?post=off` or `?post=on` wins over the tier; for screenshots and tests. */
export function postLevel(quality: Quality, search = location.search): PostLevel {
  const forced = new URLSearchParams(search).get('post');
  if (forced === 'off') return 'off';
  if (forced === 'on') return 'full';
  if (forced === 'reduced') return 'reduced';
  return POST.enabled ? POST.byQuality[quality] : 'off';
}
