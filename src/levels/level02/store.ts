/** World 2's live state: the clock that drives the tide, and what the HUD shows. Discrete values only go through React. */
import { create } from 'zustand';
import { tideAt, type TidePhase } from '../../core/tide';
import { placePlayer } from '../../player/body';
import { useVitals } from '../../player/vitals';
import { SPAWN, TIDE } from './harbour.config';
import type { Wet } from './water';

/**
 * Seconds played in this run of World 2, advanced by the player's frame only while playing. It starts running when the player
 * first comes down into the harbour (CLOCK_STARTS_AT_Z), so the first low tide is not lost on the cliff road.
 */
export const harbourClock = { played: 0, running: false };

interface Harbour {
  wet: Wet;
  tide: TidePhase;
  /** Counts runs, so per-run memory (the last safe place) starts again. */
  run: number;
  set: (patch: Partial<Pick<Harbour, 'wet' | 'tide'>>) => void;
}

export const useHarbour = create<Harbour>((set) => ({
  wet: 'dry',
  tide: tideAt(TIDE, 0).phase,
  run: 0,
  set: (patch) => set(patch),
}));

/** A new run of World 2 from the gate: full health, low tide, nothing remembered. */
export function startHarbour() {
  harbourClock.played = 0;
  harbourClock.running = false;
  placePlayer(SPAWN.x, SPAWN.z, SPAWN.yaw, 0, SPAWN.ground);
  useVitals.getState().reset();
  useHarbour.setState((s) => ({ wet: 'dry', tide: tideAt(TIDE, 0).phase, run: s.run + 1 }));
}
