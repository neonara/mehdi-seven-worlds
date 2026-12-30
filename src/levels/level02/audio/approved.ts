/**
 * The sounds turned on in World 2. World 1 has its own list (level01/audio/approved.ts): the wind is on here and still off
 * there. Add an id only once the owner has asked for it.
 */
import type { SoundId } from '../../level01/audio/sounds';
import type { HumId } from '../choir/hum';
import { UNDERTOW_IDS, type UndertowSoundId } from '../undertow/sound';
import { PLACE_IDS, type PlaceSoundId } from './place';

export const HARBOUR_SOUNDS: readonly (SoundId | HumId | UndertowSoundId | PlaceSoundId)[] = [
  // Mehdi's own movement, 23 and 28 December 2026.
  'step.cobble',
  'step.stone',
  'step.wood',
  'step.mud',
  'player.land',
  'player.cloth',
  'player.breath',
  // The World 1 recordings the listening sheet reuses, turned on by the owner on 28 December 2026 without marking the sheet.
  'amb.wind',
  'amb.creak',
  'amb.drip',
  'item.pickup',
  'journal.open',
  'journal.close',
  // The pipe's two sounds from World 1, with the fight on the street, 31 December 2026.
  'action.swing',
  'action.impact',
  'player.hurt',
  'player.death',
  // The Drowned Choir's hum, asked for by the owner on 28 December 2026.
  'choir.hum.coat',
  'choir.hum.dress',
  'choir.hum.cap',
  // The Undertow's fight and closing scene: version A of all thirteen, picked by the owner on 29 December 2026.
  ...UNDERTOW_IDS.map((id) => `undertow.${id}` as const),
  // The sea, the puzzles and the lights: version A of all fifteen, picked by the owner on 29 December 2026.
  ...PLACE_IDS.map((id) => `harbour.${id}` as const),
];
