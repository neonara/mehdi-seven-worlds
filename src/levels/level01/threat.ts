/** The warning the HUD shows. The Watcher's view writes it; it stays calm without one. */
import { create } from 'zustand';
import type { Face } from '../../ui/placeWarning';
import type { Threat } from './watcher/encounter';

/** `face` is where the Watcher's face is drawn, so that the warning can keep off it. */
export const useThreat = create<{ level: Threat; bearing: number; resolve: number; face: Face | null }>(() => ({
  level: 'calm',
  bearing: 0,
  resolve: 1,
  face: null,
}));
