/** Every number that decides how survival plays. */
export const COMBAT = {
  maxHealth: 100,
  /** Invulnerable seconds after being hit, so one attack cannot land twice. */
  hitSafe: 0.8,
  healAmount: 40,
  maxStamina: 100,
  /** Per second of running: a full bar lasts about seven seconds. */
  sprintDrain: 14,
  regen: 22,
  /** Seconds without exertion before stamina starts coming back. */
  regenDelay: 0.8,
  /** After running dry, no running or dodging until the bar is back to this. */
  recover: 25,
  dodgeCost: 25,
  /** The dodge covers dodgeSpeed × dodgeTime metres: two. */
  dodgeTime: 0.2,
  dodgeSpeed: 10,
  /** Seconds from the start of a dodge during which a blow misses. */
  dodgeEvade: 0.35,
  dodgeCooldown: 0.55,
} as const;

/**
 * Swinging the pipe. `seconds` and `contact` match the arm clips
 * (scripts/assets/pipe/pipe_arms.py): the blow lands on the frame that shows it.
 */
export const MELEE = {
  light: { seconds: 17 / 30, contact: 0.26, range: 2, halfAngle: (45 * Math.PI) / 180, stamina: 8, stun: 1 },
  heavy: { seconds: 27 / 30, contact: 0.45, range: 2, halfAngle: (30 * Math.PI) / 180, stamina: 22, stun: 1.8 },
  /** A click this close to the end of a swing starts the next one. */
  buffer: 0.2,
  /** The arms stop this long when the pipe meets something, so it feels solid. */
  hitStop: 0.08,
} as const;
