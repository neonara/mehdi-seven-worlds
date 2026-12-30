/** Every number that shapes how the Watcher behaves. Tune here. */
export const WATCHER = {
  /** Kept this far from walls, so its shoulders stay out of them. */
  radius: 0.45,
  /** How much of it the player cannot walk through. */
  bodyRadius: 0.45,
  /** Seconds it stays away after a new start, so getting up is safe. */
  grace: 6,
  speed: { patrol: 1.3, investigate: 2.2, chase: 4.2, retreat: 3.4, return: 1.5 },
  /** Radians per second. */
  turnRate: 6,

  sight: {
    /** Half of the 110 degree cone. */
    halfAngle: (55 * Math.PI) / 180,
    range: 14,
    rangeFlashlight: 18,
    rangeCrouched: 8,
    /** Closer than this it senses you whichever way it faces. Walls still block. */
    touch: 1.5,
  },
  awareness: {
    /** Per second, from nose to nose out to the edge of its sight. */
    near: 1.6,
    far: 0.45,
    crouched: 0.6,
    flashlight: 1.4,
    sprinting: 1.25,
    /** Being lit up by your flashlight, even from behind. */
    exposed: 0.8,
    heard: 0.15,
    decay: 0.3,
    alertAt: 0.35,
  },
  beam: {
    exposure: { range: 12, halfAngle: (25 * Math.PI) / 180 },
    flare: { range: 9, halfAngle: (12 * Math.PI) / 180, hold: 0.8, stun: 3, cooldown: 25 },
  },
  push: { range: 1.8, stun: 1.5, cooldown: 40 },
  /**
   * The pipe. `range` is centre to centre: the swing's 2 m plus its body. Every blow that reaches it does
   * `blow` damage to its Resolve and shows. A light blow staggers it for `stagger` seconds (and cannot again
   * for `staggerLock` after); a heavy one staggers it for `heavyStagger`. Crossing a segment of Resolve breaks
   * it for `break` seconds; running out drives it off after `finish` seconds. `knock` is how far a blow
   * pushes it back, in metres.
   */
  melee: {
    range: 2.5,
    stagger: 0.6,
    heavyStagger: 1.2,
    staggerLock: 1,
    break: 1.5,
    finish: 1,
    /** After a heavy blow stops a strike, this many of its next strikes cannot be stopped: they have to be dodged. */
    brace: 2,
    knock: { light: 0.35, heavy: 0.9, break: 1.2, finish: 1.2 },
  },
  /**
   * Its Resolve, the Watcher's health: until every bug is dead it can only be driven off, and after that it is killed. It is cut into
   * segments of `segment`; it returns at `returnTo`. A blow in the counter window does `counter` times its damage;
   * one that only glances (on raised claws it was braced against, on a break, or inside a stagger lock) does `glancing` times.
   * Timing is what pays: a masher lands mostly glancing blows.
   */
  resolve: { max: 100, segment: 25, returnTo: 50 },
  blow: { light: 10, heavy: 16, counter: 2, glancing: 0.5 },
  /** After a strike that misses, for this long it is open: the window for a counter. */
  counter: { window: 1.6 },
  /**
   * The power earned by killing every bug: it holds the Watcher still for `seconds`, from up to `range` metres with
   * nothing in between, and is ready again after `cooldown`. While it is held every blow does its full damage.
   */
  freeze: { seconds: 5, cooldown: 25, range: 15 },
  /** Killed (only once every bug is dead): it reels for `reel` seconds, then goes down into the ground for `sink`. */
  death: { reel: 1, sink: 1.5 },
  /** Brought back by the third weapon: `after` this many seconds it comes for you, from wherever it is. */
  back: { after: 4 },
  flinch: 0.5,
  /**
   * What a blow looks like on it. `lean` is the most it is bent back (radians, shared out along the
   * hips, spine, chest and head) by a light blow; a heavy blow bends it `heavy` times as far and a
   * flinch `flinch` times. `rate` and `decay` shape the snap and settle. `freeze` is how long it
   * is held at a tenth of speed as the pipe lands, and `flash` is how bright, and for how long,
   * its cloth and skin light up.
   */
  react: {
    lean: 0.5,
    heavy: 1.5,
    flinch: 0.45,
    rate: 26,
    decay: 6.5,
    share: { hips: 0.2, spine: 0.25, chest: 0.25, head: 0.3 },
    freeze: { light: 0.06, heavy: 0.1, flinch: 0.04 },
    flash: { seconds: 0.12, heavy: 0.16, strength: 0.05 },
  },
  /**
   * How it is shaded in the game: 1 is as modelled. `skin` is its hands, left a
   * little lighter so that raised claws read; `face` is its face, nails and the
   * inside of the hood; `eyes` is how hard they glint.
   */
  look: { cloth: 0.22, skin: 0.4, face: 0.2, sheen: 0.15, eyes: 1.6 },
  /**
   * After any stun (not a stagger), it cannot be stunned again for this long. A heavy blow that
   * catches its claws raised stops it regardless.
   */
  stunImmunity: 2,
  /**
   * Once a stun wears off it pulls back to a dark edge of the village instead of
   * pressing on. It walks for at most `walk` seconds, then stands out of the way
   * for `hold` seconds, deaf and blind to you, before going back to its round.
   */
  withdraw: { walk: 12, hold: 9 },

  attack: { range: 1.3, reach: 1.6, windup: 0.8, recover: 1.2, damage: 35 },
  alertHold: 1.5,
  /** The first sighting stands until you have looked at it this long, or gives up waiting. */
  glimpse: {
    nearest: 18,
    farthest: 34,
    watched: 1.2,
    wait: 20,
    halfAngle: (40 * Math.PI) / 180,
    again: 10,
    /**
     * The distant first glimpse is only a glimpse until you walk up to it: within this many metres (and no wall
     * between) it stops retreating and hunts you, even before the second component. Once that fight is over (it is
     * driven off, or loses you) it goes, and the hunt proper starts with the second component as before.
     */
    provoke: 8,
  },
  /** Without sight of you for this long, a chase turns into a search. */
  loseAfter: 8,
  search: { duration: 20, radius: 6, points: 3, pause: 1.5, hidingChance: 0.5 },
  patrolPause: 2,
  /** It only enters the world this far from you, and out of your view. */
  spawnDistance: 20,

  path: { minInterval: 0.25, goalMoved: 1.5, stuckAfter: 1 },
} as const;

/** How far a sound carries, in metres. Walls halve it. */
export const NOISE = { crouchStep: 1.5, step: 6, sprintStep: 14, landing: 8, door: 8, thrown: 14 } as const;
