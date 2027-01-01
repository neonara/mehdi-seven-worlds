/**
 * The sounds turned on in World 3: everything World 1 has on, and these. World 1's own list (level01/audio/approved.ts) is
 * not changed by it. Add an id only once the owner has asked for it.
 */
import { APPROVED_SOUNDS } from '../../level01/audio/approved';
import type { SoundId } from '../../level01/audio/sounds';

/**
 * Doors, keys, pickups, the generator, the building and the music, turned on by the owner for World 3 on 31 December 2026;
 * the torch and paper on 1 January 2027.
 */
export const WARD_ONLY: readonly SoundId[] = [
  'door.open', 'door.close', 'door.locked', 'item.key', 'item.pickup', 'part.install', 'generator.run', 'generator.spark',
  'amb.drip', 'amb.creak', 'music.suspense', 'music.chase', 'music.ending',
  'torch.on', 'torch.off', 'journal.open', 'journal.close',
];
export const WARD_SOUNDS: ReadonlySet<string> = new Set([...APPROVED_SOUNDS, ...WARD_ONLY]);
