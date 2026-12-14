/** Graphics tiers and how one is chosen. No three.js or React. */

export type Quality = 'high' | 'medium' | 'low';
export type QualitySetting = Quality | 'auto';

export interface QualityProfile {
  /** Upper limit on the render scale (device pixels per CSS pixel). Cost follows its square. */
  pixelRatio: number;
  antialias: boolean;
  /** Normal, roughness and occlusion maps. Without them surfaces use a cheaper material. */
  detailMaps: boolean;
  /** Real point lights shared between the lamps. */
  lights: number;
  rain: number;
  splashes: number;
  mist: number;
  trees: number;
  ferns: number;
}

export const QUALITY: Record<Quality, QualityProfile> = {
  high: { pixelRatio: 2, antialias: true, detailMaps: true, lights: 6, rain: 5000, splashes: 420, mist: 44, trees: 270, ferns: 160 },
  medium: { pixelRatio: 1.25, antialias: false, detailMaps: true, lights: 4, rain: 2500, splashes: 180, mist: 22, trees: 220, ferns: 90 },
  low: { pixelRatio: 0.6, antialias: false, detailMaps: false, lights: 2, rain: 700, splashes: 0, mist: 0, trees: 150, ferns: 30 },
};

export interface Device {
  /** WebGL renderer string. */
  gpu: string;
  touch: boolean;
  /** GiB as the browser reports it, when it does. */
  memory?: number;
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function detectQuality({ gpu, touch, memory }: Device): Quality {
  if (SOFTWARE_GPU.test(gpu) || (memory !== undefined && memory <= 2)) return 'low';
  return touch ? 'medium' : 'high';
}

export const lowerQuality = (quality: Quality): Quality => (quality === 'high' ? 'medium' : 'low');

/** Below this, averaged over a whole window, "auto" steps down a tier. */
export const MIN_FPS = 28;

export const isSetting = (value: unknown): value is QualitySetting =>
  value === 'auto' || value === 'high' || value === 'medium' || value === 'low';
