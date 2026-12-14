import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { useApp } from '../core/appStore';
import { MIN_FPS } from '../core/quality';
import { useQuality } from '../core/qualityStore';

/** Seconds ignored after start or a tier change, while shaders compile. */
const SETTLE = 2;
const WINDOW = 3;

/** With graphics on "auto", drops a tier when the frame rate stays low. Never steps back up. */
export function AutoQuality() {
  const sample = useRef({ wait: SETTLE, time: 0, frames: 0, quality: '' });

  useFrame((_, delta) => {
    const s = sample.current;
    const { quality, setting, stepDown } = useQuality.getState();
    if (setting !== 'auto' || quality === 'low' || useApp.getState().phase !== 'playing') return;
    if (s.quality !== quality) Object.assign(s, { quality, wait: SETTLE, time: 0, frames: 0 });
    // A delta this large is a hidden tab or a stall, not the device's frame rate.
    if (delta > 1) return;
    if (s.wait > 0) {
      s.wait -= delta;
      return;
    }
    s.time += delta;
    s.frames++;
    if (s.time < WINDOW) return;
    if (s.frames / s.time < MIN_FPS) stepDown();
    s.time = s.frames = 0;
  });
  return null;
}
