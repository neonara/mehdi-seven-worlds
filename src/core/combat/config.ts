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
