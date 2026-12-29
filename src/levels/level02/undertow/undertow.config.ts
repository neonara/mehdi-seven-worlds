/**
 * The Undertow, as approved on 29 December 2026 (game_media/review/undertow-design-12-29): the Net-Hauler, fought with light alone.
 * Three parts, two lamps each. 1: the great lamp is jammed and lights one fixed strip of the yard. 2: its beam turns. 3: it is
 * drowned, and the lamps taken back are set on the yard's bronze posts instead.
 */
import { TOWER } from '../harbour.config';

const RAD = Math.PI / 180;

export const UNDERTOW = {
  /** Lamps it stole, and how many are taken back in each part. */
  lamps: 6,
  perPart: 2,
  /** In each part: metres a second, in the dark. Walking is 3.2, running 8.1. */
  speed: [3.4, 3.6, 4.4],
  /** In each part: seconds strong light holds it. */
  held: [4, 2.5, 3],
  /** Seconds the use key is held, within `reach` metres, to take a lamp. */
  take: 1.2,
  reach: 1.9,
  /** The arm's sweep: it drags the chain through the half circle before it. Jump it, dodge it, or be out of reach. */
  sweep: { reach: 4.5, tell: 1, hurt: 15 },
  /** Hands from the water where the player stood. Do not be there. */
  grasp: { reach: 1.1, tell: 0.7, hurt: 20, far: 14 },
  /** Parts 2 and 3: a ring of water from where it stands, `speed` metres a second out to `far`. Jump or dodge as it arrives. */
  wave: { tell: 1.2, hurt: 25, speed: 8, far: 13, share: 0.3 },
  /** Part 3: seconds, standing still within `reach`, to set a lamp on a post, and how far round it the light then holds. */
  post: { set: 3, reach: 1.6, light: 3 },
  /** In each part: seconds between two attacks. Then, before the first after it comes up. */
  gap: [3, 2.6, 1.6],
  first: 1.6,
  /** Seconds to come up, to go down, and below. */
  rise: 1.5,
  sink: 1.1,
  below: 1.4,
  /** Below for longer when a part has been won, and the player has at least this much health for the next. */
  between: 3.5,
  mercy: 50,
  /** It comes up in the dark, this far from the player. */
  clear: { min: 9, max: 16 },
  /** How solid it is, and how near it comes. */
  radius: 0.8,
  near: 1.7,
  /** Blocked for this long on its way, it goes down and comes up elsewhere. */
  stuck: 3,
  /** Feet this far off the ground clear the chain. */
  jump: 0.25,
  /** Where it first comes up: between the tower's door and the way back over the causeway. */
  from: { x: 0, z: -79.5 },
} as const;

/** The strip the jammed lamp lights: which way from the tower (x is cos, z is sin), half its width, and how far it carries. */
export const BEAM = { angle: 0.86 * Math.PI, half: 20 * RAD, reach: 24, /** Part 2: seconds for a full turn. */ turn: 12 } as const;

/** The closing scene, in seconds from the last lamp taken, and metres. */
export const CLOSING = {
  /** They come in out of the dark, from `far` off, and stand round it by `round`, `ring` from it, with a gap (radians) for the view. */
  come: 0.7,
  round: 6,
  far: 8,
  ring: 1.6,
  gap: 1.3,
  /** It starts to go under, and is gone when the great lamp lights itself again. */
  under: 6.4,
  lamp: 10.5,
  /** The beam swings this far round (radians) to rest, its middle `aside` metres past its own edge from where they stand. */
  swing: 2.2,
  aside: 2.8,
  /** The first of them walks into it, then one every `each`: `walk` to get there, gone over the last `fade`. */
  leave: 13.6,
  each: 0.6,
  walk: 1.7,
  fade: 0.9,
  total: 20.5,
  /** The player is taken back to this far from it, in this many seconds. */
  back: 5.6,
  step: 2.6,
} as const;

/** The yard round the tower, inside its low wall. It never leaves it, and does not trouble anyone who has. */
export const YARD = { x0: -25, x1: 25, z0: -111, z1: -77 } as const;

/** Its cage, in its own frame (y up, facing +z): as carved out of the model by scripts/assets/undertow/figure.glsl. */
export const CAGE = { x: 0, y: 1.95, z: 0.4, rx: 0.42, ry: 0.5, rz: 0.36 } as const;

export const inBeam = (x: number, z: number, margin = 0, angle: number = BEAM.angle) => {
  const d = Math.hypot(x - TOWER.x, z - TOWER.z);
  if (d < TOWER.radius || d > BEAM.reach + margin) return false;
  const off = Math.atan2(z - TOWER.z, x - TOWER.x) - angle;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < BEAM.half + Math.atan2(margin, d);
};
