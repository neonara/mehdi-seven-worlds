/**
 * The Choir's hum, turned on by the owner on 28 December 2026: one held note for each figure, heard from where it stands.
 * Louder is nearer. Pure: no Web Audio, three or React. The files are made by scripts/audio/choir-hum.mjs.
 */
import type { LoopSpec, SoundDef } from '../../../core/audio/engine';
import { inPool } from '../pool';
import type { At } from './brain';
import type { Outfit } from './choir.config';

export type HumId = `choir.hum.${Outfit}`;

export const HUM = {
  volume: 0.7,
  /** Full within `ref` metres, then falling away. */
  spatial: { ref: 2.5, rolloff: 1.2, max: 60 },
  /** Two loudspeakers cannot say behind, so one behind the player is muffled, as by the back of the head. Hz. */
  front: 5000,
  behind: 480,
  /** Indoors all of them are dull and low. */
  roof: { lowpass: 420, volume: 0.45 },
  /** Where it comes from, above the ground. */
  mouth: 1.5,
} as const;

const file = (outfit: Outfit): SoundDef => ({
  // An effect, so that it stops with the game when the game is paused.
  bus: 'effects',
  volume: HUM.volume,
  spatial: HUM.spatial,
  files: [{ url: `${import.meta.env.BASE_URL}assets/harbour-audio/choir-hum-${outfit}.mp3`, loopStart: 0.5, loopEnd: 12.5, duration: 12 }],
});
export const HUMS: Record<HumId, SoundDef> = { 'choir.hum.coat': file('coat'), 'choir.hum.dress': file('dress'), 'choir.hum.cap': file('cap') };

export function humLoops(
  members: readonly (At & { id: string; outfit: Outfit; state: 'here' | 'gone'; y: number; turn?: number })[],
  ear: At & { yaw: number; roof: boolean },
): Record<string, LoopSpec & { id: HumId }> {
  const loops: Record<string, LoopSpec & { id: HumId }> = {};
  // Two of a kind are a hair apart in pitch, so that they are two voices and not one.
  const sung: Partial<Record<Outfit, number>> = {};
  for (const m of members) {
    if (m.state !== 'here') continue;
    const nth = (sung[m.outfit] = (sung[m.outfit] ?? 0) + 1) - 1;
    // Inside with the player, in the lighthouse or the cannery, nothing dulls it.
    const roof = ear.roof && m.turn === undefined && !(inPool(m.x, m.z) && inPool(ear.x, ear.z));
    const d = Math.hypot(m.x - ear.x, m.z - ear.z);
    // 1 straight ahead, 0 straight behind, turning over evenly as the player turns.
    const ahead = d < 1e-6 ? 1 : 0.5 + (-Math.sin(ear.yaw) * (m.x - ear.x) - Math.cos(ear.yaw) * (m.z - ear.z)) / d / 2;
    loops[`hum-${m.id}`] = {
      id: `choir.hum.${m.outfit}`,
      position: { x: m.x, y: m.y + HUM.mouth, z: m.z },
      rate: 1 - nth * 0.008,
      volume: roof ? HUM.roof.volume : 1,
      lowpass: roof ? HUM.roof.lowpass : Math.round(HUM.behind * (HUM.front / HUM.behind) ** Math.min(1, ahead * 1.6)),
      fade: 1.2,
    };
  }
  return loops;
}
