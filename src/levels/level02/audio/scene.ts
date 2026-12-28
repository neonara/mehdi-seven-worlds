/** What the harbour should sound like right now, from plain facts. No Web Audio, three or React: tested in Node. */
import type { LoopSpec } from '../../../core/audio/engine';
import type { SoundId } from '../../level01/audio/sounds';
import { CREAKS, DRIPS, underRoof } from '../harbour.config';
import type { Quest } from '../quest/quest';

/** How far away a drip is still worth playing, and a creak worth asking for. Metres. */
const DRIP_REACH = 16;
const CREAK_REACH = 30;
/** Seconds between cries while the health is going. */
const HURT_EVERY = 2.5;

export interface HarbourNow {
  x: number;
  z: number;
  /** Height of the ears. */
  y: number;
  /** Seconds played, for the gusting of the wind. */
  time: number;
  /** 0 to 1: how out of breath he is. */
  breath: number;
}

export function harbourLoops(s: HarbourNow): Record<string, LoopSpec & { id: SoundId }> {
  const roof = underRoof(s.x, s.z);
  // World 1's wind: gusting, and dull and low from indoors.
  const gust = 0.7 + 0.3 * Math.sin(s.time * 0.21) * Math.sin(s.time * 0.077 + 1);
  const loops: Record<string, LoopSpec & { id: SoundId }> = {
    wind: { id: 'amb.wind', volume: (roof ? 0.3 : 1) * gust, lowpass: roof ? 600 : 20_000, fade: 3 },
  };
  DRIPS.forEach((p, i) => {
    if (Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < DRIP_REACH) loops[`drip-${i}`] = { id: 'amb.drip', position: { ...p } };
  });
  if (s.breath > 0) loops.breath = { id: 'player.breath', volume: s.breath, fade: 0.8 };
  return loops;
}

/** The nearest timber close enough to be heard creaking, or null. */
export function creakNear(x: number, z: number) {
  const near = CREAKS.map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => a.d - b.d)[0];
  return near.d < CREAK_REACH ? { ...near.p } : null;
}

/** Whether something was just picked up: anything carried away, a message included. Valves and lights are not. */
export const pickedUp = (now: Quest, then: Quest) =>
  (['lantern', 'paraffin', 'fragment'] as const).some((k) => now[k] && !then[k]) ||
  now.shelves.length > then.shelves.length ||
  now.bottles.length > then.bottles.length;

/** Health lost to drowning runs down steadily: a cry when it starts, and again every few seconds while it goes on. */
export function createHurt() {
  let last: number | null = null;
  let quiet = 0;
  return {
    reset() {
      last = null;
      quiet = 0;
    },
    update(health: number, dt: number) {
      const losing = last !== null && health < last && health > 0;
      last = health;
      quiet = Math.max(0, quiet - dt);
      if (!losing || quiet > 0) return false;
      quiet = HURT_EVERY;
      return true;
    },
  };
}
