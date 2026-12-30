/**
 * The harbour's sea, puzzle and light sounds: version A of each on the listening sheet, picked by the owner on 29 December 2026.
 * Pure: no Web Audio, three or React. The files are made by scripts/audio/harbour.mjs.
 */
import type { LoopSpec, PlayOptions, Position, SoundDef } from '../../../core/audio/engine';
import type { TidePhase } from '../../../core/tide';
import { BEACON, DROWN, LEVEL, POOL, underRoof } from '../harbour.config';
import { trapped, type Pool } from '../pool';
import type { Quest, SpotId } from '../quest/quest';
import type { Wet } from '../water';

export const PLACE_IDS = ['surf', 'wet', 'wade', 'current', 'sink', 'buoy', 'wheel', 'flood', 'drain', 'valve', 'pour', 'lantern', 'beacon', 'burn', 'lamp'] as const;
type Name = (typeof PLACE_IDS)[number];
export type PlaceSoundId = `harbour.${Name}`;

const url = (file: string) => `${import.meta.env.BASE_URL}assets/harbour-audio/harbour-${file}.mp3`;
/** The files are levelled against each other; these numbers set them beside the steps and the wind the game already has. */
const [QUIET, CLEAR] = [0.36, 0.7];
const once = (name: Name, more: Partial<SoundDef> = {}): SoundDef => ({ bus: 'effects', volume: CLEAR, voices: 1, files: [{ url: url(name), duration: 5 }], ...more });
const step = (name: Name): SoundDef => once(name, { volume: QUIET, voices: 3, vary: 0.08, files: [1, 2, 3].map((n) => ({ url: url(`${name}-${n}`), duration: 1 })) });
/** Padded by half a second at both ends, so that what the mp3 adds there is never played. */
const round = (name: Name, seconds: number, more: Partial<SoundDef> = {}): SoundDef =>
  once(name, { files: [{ url: url(name), duration: seconds, loopStart: 0.5, loopEnd: 0.5 + seconds }], ...more });

export const PLACE_SOUNDS: Record<PlaceSoundId, SoundDef> = {
  'harbour.surf': round('surf', 16, { bus: 'ambience', volume: QUIET }),
  'harbour.wet': step('wet'),
  'harbour.wade': step('wade'),
  'harbour.current': round('current', 8),
  'harbour.sink': once('sink'),
  'harbour.buoy': once('buoy', { bus: 'ambience', spatial: { ref: 120, rolloff: 1, max: 400 } }),
  'harbour.wheel': once('wheel'),
  'harbour.flood': once('flood', { spatial: { ref: 14, rolloff: 1, max: 80 } }),
  'harbour.drain': round('drain', 8, { spatial: { ref: 9, rolloff: 1.2, max: 60 } }),
  'harbour.valve': once('valve', { voices: 2 }),
  'harbour.pour': once('pour'),
  'harbour.lantern': once('lantern'),
  'harbour.beacon': once('beacon', { spatial: { ref: 8, rolloff: 1, max: 60 } }),
  'harbour.burn': round('burn', 9, { spatial: { ref: 3, rolloff: 1.8, max: 40 } }),
  'harbour.lamp': once('lamp', { volume: 1 }),
};

const FIRE: Position = { x: BEACON.x, y: LEVEL.harbour + 1.6, z: BEACON.z };
const CANNERY: Position = { x: (POOL.x0 + POOL.x1) / 2, y: LEVEL.harbour, z: (POOL.z0 + POOL.z1) / 2 };
/** The bell is far out, past the wreck. */
const BELL: Position = { x: -70, y: 2, z: -170 };
/** The fire is not worth playing from further off than this, metres. */
const FIRE_REACH = 32;
/** The can is tipped once the valve has turned; the lantern lights once it has been picked up. Seconds. */
const [POUR_AFTER, LIGHT_AFTER] = [0.9, 0.3];
/** Going under is heard for this long before it starts to hurt. */
const SINKING = 3;
const VALVES: readonly (SpotId | null)[] = ['air', 'feed', 'vaporiser'];

export interface PlaceNow {
  q: Quest;
  /** What the use key would act on, how far it has been held (0 to 1), and whether the sluice is shut. */
  target: SpotId | null;
  hold: number;
  sluiceShut: boolean;
  pool: Pool;
  tide: TidePhase;
  wet: Wet;
}
export interface PlaceHeard {
  play: (PlayOptions & { id: PlaceSoundId })[];
  stop: PlaceSoundId[];
}

/** The sounds that start this frame, from what has changed since the last. */
export function createPlaceSound() {
  let then: PlaceNow | null = null;
  /** Seconds out of his depth, counted as the drowning is (HarbourPlayer). */
  let under = 0;
  return {
    /** After a death, a restart or a reload nothing that was is heard again. */
    reset() {
      then = null;
      under = 0;
    },
    update(now: PlaceNow, dt: number, roof = false): PlaceHeard {
      const was = then;
      then = { ...now };
      const out: PlaceHeard = { play: [], stop: [] };
      if (!was) return out;

      if (now.wet === 'deep') {
        const from = DROWN.after - SINKING;
        if (under < from && under + dt >= from) out.play.push({ id: 'harbour.sink' });
        under += dt;
      } else {
        if (was.wet === 'deep') out.stop.push('harbour.sink');
        under = Math.max(0, under - dt * 2);
      }

      if (now.tide !== was.tide && (now.tide === 'rising' || now.tide === 'falling')) {
        out.play.push({ id: 'harbour.buoy', position: BELL, ...(roof && { lowpass: 700, volume: 0.6 }) });
      }

      const turned = now.sluiceShut !== was.sluiceShut;
      if (now.target === 'wheel' && now.hold > 0 && was.hold === 0) out.play.push({ id: 'harbour.wheel' });
      // Let go before it locked.
      if (was.hold > 0 && now.hold === 0 && was.target === 'wheel' && !turned) out.stop.push('harbour.wheel');
      if ((turned && trapped(now.pool)) || (now.pool.rush && !was.pool.rush)) out.play.push({ id: 'harbour.flood', position: CANNERY });

      // A valve turned out of its order turns all the same: they all go back.
      if (now.q.valves !== was.q.valves && VALVES.includes(was.target)) {
        out.play.push({ id: 'harbour.valve' });
        if (was.target === 'feed' && now.q.valves.length > was.q.valves.length) out.play.push({ id: 'harbour.pour', delay: POUR_AFTER });
      }
      if (now.q.lantern && !was.q.lantern) out.play.push({ id: 'harbour.lantern', delay: LIGHT_AFTER });
      if (now.q.beacon && !was.q.beacon) out.play.push({ id: 'harbour.beacon', position: FIRE });
      if (now.q.lamp && !was.q.lamp) out.play.push({ id: 'harbour.lamp' });
      return out;
    },
  };
}

/** What goes on sounding, for ears at (x, z). */
export function placeLoops(now: Pick<PlaceNow, 'q' | 'pool' | 'wet'>, x: number, z: number): Record<string, LoopSpec & { id: PlaceSoundId }> {
  const roof = underRoof(x, z);
  // Up on the cliff road the sea is further off.
  const near = Math.min(1, Math.max(0, (44 - z) / 34));
  const loops: Record<string, LoopSpec & { id: PlaceSoundId }> = {
    surf: { id: 'harbour.surf', volume: (roof ? 0.35 : 1) * (0.55 + 0.45 * near), lowpass: roof ? 600 : 20_000, fade: 3 },
  };
  if (now.wet === 'deep') loops.current = { id: 'harbour.current', fade: 0.7 };
  if (now.pool.shut && now.pool.drain > 0 && now.pool.level > LEVEL.pool) loops.drain = { id: 'harbour.drain', position: CANNERY, fade: 1.5 };
  if (now.q.beacon && Math.hypot(FIRE.x - x, FIRE.z - z) < FIRE_REACH) loops.burn = { id: 'harbour.burn', position: FIRE, fade: 1.5 };
  return loops;
}
