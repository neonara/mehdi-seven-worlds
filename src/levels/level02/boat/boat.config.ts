/** The lifeboat: where it lies, what it costs, and its way to the island. */
import { LEVEL } from '../harbour.config';

export const BOAT = {
  /** Points. Seven of the ten freed are enough. */
  price: 700,
  /** Metres its keel is under the water, and how far it lifts and falls on the swell, over `swell` seconds. */
  draught: 0.12,
  heave: 0.03,
  swell: 3.7,
  length: 7.2,
  beam: 2.1,
  /** Seconds to step in, to cross, and to step out. */
  board: 1.7,
  cross: 21,
  land: 1.7,
  /** The share of the crossing spent getting under way, and again coming to rest. */
  ease: 0.2,
  /** Where the passenger's eyes are, from the middle of the keel: seated, looking over the bow (-Z). */
  seat: { y: 1.36, z: 1.05 },
} as const;

/** The gap in the quay wall behind the chapel, roped off: he steps over it. Between these x, on the wall at z = -14. */
export const MOORING = { x: -52, x0: -53.3, x1: -50.7, z: -14, level: LEVEL.harbour } as const;

/** Where it is bought and boarded from, and where it sets him down: on the island's jetty. */
export const LANDING = { x: -20, z: -67.3, level: LEVEL.island } as const;

/**
 * The middle of the boat, from the quay to the jetty's end: round the west and north of the sands, over water that is deep at
 * every tide, and short of the causeway.
 */
export const COURSE: readonly { x: number; z: number }[] = [
  { x: -52, z: -18.1 },
  { x: -52, z: -27 },
  { x: -52.4, z: -40 },
  { x: -53.2, z: -53 },
  { x: -48.4, z: -62.6 },
  { x: -38, z: -65 },
  { x: -28, z: -64.7 },
  { x: -20.5, z: -64.7 },
];
