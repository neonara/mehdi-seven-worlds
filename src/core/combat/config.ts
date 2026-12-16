/** Every number that decides how survival plays. */
export const COMBAT = {
  maxHealth: 100,
  /** Invulnerable seconds after being hit, so one attack cannot land twice. */
  hitSafe: 0.8,
  healAmount: 40,
  /** At or below this much health the bar warns and the screen pulses. */
  lowHealth: 30,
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
  light: { seconds: 17 / 30, contact: 0.26, range: 2, halfAngle: (45 * Math.PI) / 180, stamina: 8 },
  heavy: { seconds: 27 / 30, contact: 0.45, range: 2, halfAngle: (30 * Math.PI) / 180, stamina: 22 },
  /** A click this close to the end of a swing starts the next one. */
  buffer: 0.2,
  /** The arms stop this long when the pipe meets something, so it feels solid. */
  hitStop: 0.08,
  /** A swing can land this long after its mark: a Watcher that steps into reach a frame late is still hit. */
  window: 0.1,
} as const;

/**
 * The view kicks when a blow lands or is taken: a quick dip of the pitch and a tilt, gone in a
 * fifth of a second. Radians. `shake` is a fast tremble that dies with it, `zoom` is a narrowing
 * of the field of view in degrees (a punch in), and `slow` is a beat in which what is drawn runs
 * at `scale` of its speed for `seconds` (the rules keep real time). All zero for people who ask
 * for less motion.
 */
export const KICK = {
  /** A blow landed: a small dip, as the pipe meets something. `break` and `finish` are the big ones. */
  landed: {
    light: { pitch: 0.012, shake: 0, zoom: 0 },
    heavy: { pitch: 0.026, shake: 0.004, zoom: 1.2 },
    flinch: { pitch: 0.006, shake: 0, zoom: 0 },
    break: { pitch: 0.034, shake: 0.008, zoom: 2.2 },
    finish: { pitch: 0.04, shake: 0.012, zoom: 3 },
    roll: 0.006,
  },
  /** A blow taken: a hard jolt. */
  taken: { pitch: 0.06, roll: 0.04, shake: 0.01, zoom: 2 },
  /** Per second, and radians per second. */
  decay: 11,
  rate: 38,
  shakeRate: 90,
  /** The slow-motion beat on a break and on a drive-off. */
  slow: { break: { seconds: 0.18, scale: 0.3 }, finish: { seconds: 0.35, scale: 0.2 } },
} as const;

/** The sparks where the pipe meets it: how many a blow throws, how fast and how long they fly. */
export const SPARKS = {
  count: { light: 8, flinch: 4, heavy: 16, break: 26, finish: 36 },
  speed: { min: 1.2, max: 3.6 },
  /** Seconds a spark lives. */
  life: { min: 0.22, max: 0.45 },
  gravity: 7,
  /** How many it can hold at once. */
  pool: 96,
  /** Metres across, as drawn at any distance (they shrink with it). */
  size: 0.035,
  /** A spark closer to the eye than `near` is not drawn, and is full strength by `far`: none fills the view. */
  fade: { near: 0.5, far: 1.4 },
  /** Left out for people who ask for less motion: a third as many. */
  stillShare: 0.34,
} as const;

/**
 * The firearms the player may find (optional discoveries). Finding one gives its starting load once; the rest of
 * their numbers (damage, rate, reload, recoil, range) come with the firing rules. All of it is configurable.
 */
export const FIREARMS = {
  handgun: { name: 'Handgun', magazine: 12, spare: 12, carry: 36 },
  rifle: { name: 'Assault rifle', magazine: 30, spare: 30, carry: 90 },
} as const;
