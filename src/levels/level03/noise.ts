/** Sound as a rule: what was made, how far it carries, and which of it a listener hears. Pure. */
import { segmentHitsBox, type Vec2 } from '../../core/collision';
import { NOISE, type Box } from './ward.config';

export interface Noise extends Vec2 {
  /** Metres it carries in the open. */
  loud: number;
  /** Made by the player himself, not by a tray he set. */
  own?: true;
}

/** The player's noise as the HUD shows it: 0 none, 1 crouching, 2 walking, 3 running or a blow, 4 a shot or the generator. */
export type Loudness = 0 | 1 | 2 | 3 | 4;
export const loudness = (loud: number): Loudness => (loud <= 0 ? 0 : loud <= NOISE.crouch ? 1 : loud <= NOISE.walk ? 2 : loud < NOISE.shot ? 3 : 4);

/** How far a sound carries to `at`: walls between muffle it once, however many there are. */
export function carries(n: Noise, at: Vec2, walls: readonly Box[]): boolean {
  const distance = Math.hypot(n.x - at.x, n.z - at.z);
  if (distance > n.loud) return false;
  return distance <= n.loud * NOISE.muffle || !walls.some((w) => segmentHitsBox(n, at, w));
}

/** The one a listener turns to: the sound with the most left of it by the time it arrives. */
export function heard(noises: readonly Noise[], at: Vec2, walls: readonly Box[]): Noise | null {
  let best: Noise | null = null;
  let most = -Infinity;
  for (const n of noises) {
    if (!carries(n, at, walls)) continue;
    const left = n.loud - Math.hypot(n.x - at.x, n.z - at.z);
    if (left > most) [best, most] = [n, left];
  }
  return best;
}

export const stepNoise = (speed: number, crouched: boolean) => (crouched ? NOISE.crouch : speed > 4.2 ? NOISE.sprint : NOISE.walk);
