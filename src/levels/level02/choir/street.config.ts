/**
 * The fight on the harbour street, as the owner asked for it on 30 December 2026: the drowned come in a group, the pipe brings
 * them to their knees, and the lantern sets them free. Tried in a copy first and
 * put into the level on their word the next day.
 */
import type { Outfit } from './choir.config';

export const STREET = {
  /** Metres a second as they come, and the share of it left to one in the lantern's light: here it slows them, it does not hold them. */
  speed: 3.8,
  lit: 0.55,
  /** Seconds one takes to come up out of the ground, and to sink once freed. */
  rise: 1.4,
  /** Only one reaches at a time: it starts from `from` metres, for `seconds`, and takes hold if the player is within `contact` at the end. */
  reach: { from: 1.7, seconds: 0.8, contact: 1.35, lunge: 1.1, half: 50 },
  /** Seconds one stands open after reaching, and after a dodge has slipped it. */
  spent: 0.9,
  slipped: 1.6,
  /** The least time between one's end of reaching and the next one's start, and after the player was held. */
  pause: 0.7,
  calm: 3.5,
  /** Those not reaching wait this far off. */
  wait: 2.6,
  /** What a hold costs: health, seconds under, metres thrown back. */
  hold: { damage: 20, under: 1.2, back: 2.2 },
  /** What each swing counts for, and how many bring one to its knees. */
  blow: { light: 1, heavy: 2 },
  blows: 3,
  /** Metres one is knocked back, over `reel` seconds. */
  knock: { light: 1, heavy: 1.7 },
  reel: 0.5,
  /** On its knees for this long, and this long to get up again. */
  down: 7,
  up: 0.9,
  /** Held in the lantern's light for `seconds`, from no further than `reach` metres and no more than `half` degrees off the middle of the view. */
  free: { seconds: 2, reach: 5, half: 24, fades: 0.15 },
  points: 100,
  /** Half a body's width, and how close two come to each other. */
  radius: 0.28,
  apart: 1.1,
  /** Seconds on the street before the first comes. */
  first: 2.5,
} as const;

/** Where they walk: the street and the lane behind it, never into a doorway. */
export const STREET_ZONE = { x0: -34, x1: 34, z0: 2.6, z1: 23.2 } as const;
/** The player is on the street here. */
export const STREET_STIR = { x0: -36, x1: 36, z0: 0.8, z1: 24 } as const;

/** The three, and seconds each comes after the first. */
export const PEOPLE: readonly { id: string; outfit: Outfit; comes: number }[] = [
  { id: 'street-coat', outfit: 'coat', comes: 0 },
  { id: 'street-cap', outfit: 'cap', comes: 1.2 },
  { id: 'street-dress', outfit: 'dress', comes: 9 },
];
