/** How World 2 looks on each graphics tier. Night stays night: what lights the harbour is still set by LIGHTING. */
import type { Quality } from '../../../core/quality';

export interface Look {
  /** Pixels across one baked surface. */
  texture: number;
  normals: boolean;
  /** The moon's shadow map, 0 for none. The moon never moves, so it is drawn once. */
  shadow: number;
  /** The sea mirrors what stands over it, at this share of the screen. 0 mirrors only the sky, which costs nothing. */
  mirror: number;
  /** Light patterns on whatever is under water. */
  caustics: boolean;
}

export const LOOK: Record<Quality, Look> = {
  high: { texture: 1024, normals: true, shadow: 4096, mirror: 0.5, caustics: true },
  medium: { texture: 512, normals: true, shadow: 2048, mirror: 0, caustics: true },
  low: { texture: 256, normals: false, shadow: 0, mirror: 0, caustics: false },
};

export const NIGHT_SKY = { zenith: '#070b14', mid: '#0e1828', low: '#182638', horizon: '#263a50', stars: 0.8, cloud: 0.5 } as const;

export const SEA = {
  deep: '#04121a',
  /** How fast water hides what is under it, per metre looked through. */
  murk: 0.55,
  /** How much of the surface is there even looked at from straight above. */
  body: 0.38,
  glow: '#0dd9ff',
} as const;
