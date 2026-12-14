/** The player's volume sliders, remembered between visits. */
import { create } from 'zustand';
import type { Volumes } from './engine';

const KEY = 'mehdi.audio';
export const DEFAULT_VOLUMES: Volumes = { master: 0.8, music: 0.7, effects: 0.9, ambience: 0.8, muted: false };

export function parseVolumes(text: string | null): Volumes {
  const out = { ...DEFAULT_VOLUMES };
  try {
    const saved = JSON.parse(text ?? '{}') as Partial<Record<keyof Volumes, unknown>>;
    for (const key of ['master', 'music', 'effects', 'ambience'] as const) {
      const value = saved[key];
      if (typeof value === 'number' && value >= 0 && value <= 1) out[key] = value;
    }
    out.muted = saved.muted === true;
  } catch {
    // A damaged setting is just the default.
  }
  return out;
}

function read() {
  try {
    return parseVolumes(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}

export const useVolumes = create<Volumes & { change: (patch: Partial<Volumes>) => void }>((set, get) => ({
  ...read(),
  change: (patch) => {
    set(patch);
    const { master, music, effects, ambience, muted } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ master, music, effects, ambience, muted }));
    } catch {
      // Private browsing: the setting lasts until the page is closed.
    }
  },
}));
