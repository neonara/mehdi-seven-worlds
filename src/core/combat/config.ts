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
 * The firearms the player may find (optional discoveries). Finding one gives its starting load once. All of it is
 * configurable; real numbers are for tuning against a playtest.
 *
 * `interval` is seconds between shots, `auto` whether holding the trigger keeps firing, `reload` seconds for a full
 * reload (the magazine fills when it ends, and a reload cut short by changing weapon loses nothing), `damage` per hit
 * on a bug or a breakable, `spread` the half-angle of the cone a shot may stray into, in radians, and `bloom` how much
 * more it strays per shot in a burst (decaying at `settle` per second). `recoil` is the pitch the view kicks up.
 * `ammoFind` is what a found magazine of ammunition adds.
 */
export const FIREARMS = {
  handgun: {
    name: 'Handgun',
    magazine: 12,
    spare: 12,
    carry: 36,
    interval: 0.3,
    auto: false,
    reload: 1.7,
    dry: 0.3,
    damage: 28,
    range: 45,
    spread: 0.008,
    bloom: 0.006,
    settle: 3,
    recoil: { pitch: 0.024, roll: 0.006 },
    ammoFind: 12,
  },
  rifle: {
    name: 'Assault rifle',
    magazine: 30,
    spare: 30,
    carry: 90,
    interval: 0.11,
    auto: true,
    reload: 2.4,
    dry: 0.3,
    damage: 16,
    range: 60,
    spread: 0.012,
    bloom: 0.004,
    settle: 4,
    recoil: { pitch: 0.012, roll: 0.004 },
    ammoFind: 30,
  },
  /** Bought, not found (BAZOOKA.price). One rocket in the tube; what it does is its blast, below. */
  bazooka: {
    name: 'Bazooka',
    magazine: 1,
    spare: 3,
    carry: 3,
    interval: 0.6,
    auto: false,
    reload: 2.2,
    dry: 0.3,
    damage: 0,
    range: 60,
    spread: 0,
    bloom: 0,
    settle: 4,
    recoil: { pitch: 0.06, roll: 0.012 },
    ammoFind: 0,
  },
} as const;

/**
 * The bazooka. `price` is in points, spent when it is bought. The rocket flies at `speed` metres a second. The blast
 * does `damage` to a bug or a breakable within `core` metres, down to `edge` of it at `radius`; walls stop it, and it
 * never hurts the player. The Watcher loses `resolve` to it, and a strike under way is stopped. A rocket that meets
 * its head takes `headshot` instead: all it has.
 *
 * `scope`: magnified `zoom` times after `seconds`, walking at `walk` of the usual pace. A rocket aimed through it flies
 * at `speed`, exactly where the reticle is.
 */
export const BAZOOKA = {
  price: 600,
  speed: 32,
  blast: { damage: 320, core: 1, radius: 3.5, edge: 0.35, resolve: 40 },
  headshot: 100,
  scope: { zoom: 4, seconds: 0.16, walk: 0.5, speed: 90 },
} as const;

/** What a bullet that finds nothing alive still does: how far a dry-fire click reaches the player's ears and so on is audio. */
export const BULLET = {
  /** The Watcher's flinch is shown at most this often, so a burst does not hold it in a loop. */
  flinchGap: 0.35,
  /** Tracer streak and impact marks: how long they last, in seconds. */
  tracer: 0.06,
  /** How tall the Watcher is for a shot, in metres. */
  watcherHeight: 2.2,
} as const;

/**
 * The two bugs. All numbers here are starting points, to be tuned in play. Seconds, metres, metres per second.
 * `reach` is how far from its own middle a strike lands; `windup` is the readable warning (the player's chance to
 * dodge); `stagger` is how long a hit stops it (0: it is too big to be stopped); `lunge` is the speed it covers
 * ground at during the strike. `armour` (large bug only): shots from the front arc do that share of damage, and its
 * belly shows (double damage) during the windup and the recovery.
 */
export const BUGS = {
  crawler: {
    name: 'Crawler',
    health: 30,
    speed: 3.4,
    turn: 9,
    sight: 14,
    reach: 1.0,
    windup: 0.35,
    strike: 0.25,
    recover: 0.7,
    damage: 10,
    radius: 0.3,
    height: 0.4,
    stagger: 0.25,
    lunge: 5.5,
    points: 50,
    armour: null,
  },
  shellback: {
    name: 'Shellback',
    health: 150,
    speed: 1.8,
    turn: 2.2,
    sight: 18,
    reach: 1.9,
    windup: 0.9,
    strike: 0.25,
    recover: 1.2,
    damage: 25,
    radius: 0.8,
    height: 0.95,
    stagger: 0,
    lunge: 3,
    points: 150,
    armour: { front: 0.5, arc: (70 * Math.PI) / 180, exposed: 2 },
  },
} as const;

/** How much a pipe blow does to a bug or something breakable. Guns are in FIREARMS. */
export const PIPE_DAMAGE = { light: 30, heavy: 70 } as const;

/** What can be broken and how much it takes. */
export const BREAKABLES = {
  crate: { name: 'Crate', health: 40 },
  barrel: { name: 'Barrel', health: 60 },
  barricade: { name: 'Barricade', health: 90 },
  glass: { name: 'Glass', health: 1 },
} as const;

/** How many of each may be alive at once. */
export const BUG_CAPS = { crawler: 8, shellback: 2 } as const;
