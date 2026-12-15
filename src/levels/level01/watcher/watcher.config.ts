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
   * The pipe. `range` is centre to centre: the swing's 2 m plus its body. A light blow
   * only staggers it for `stagger` seconds; a second light blow within `followUp`
   * seconds, or one heavy blow, stuns it and drives it off (`withdraw`).
   */
  melee: { range: 2.5, stun: 1, stagger: 0.6, followUp: 4 },
  flinch: 0.5,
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
  glimpse: { nearest: 18, farthest: 34, watched: 1.2, wait: 20, halfAngle: (40 * Math.PI) / 180, again: 10 },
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
