/** Every number that shapes how the Watcher behaves. Tune here. */
export const WATCHER = {
  radius: 0.35,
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
  melee: { range: 2, stun: 1 },
  flinch: 0.5,
  /** After any stun, it cannot be stunned again for this long. */
  stunImmunity: 4,

  attack: { range: 1.3, reach: 1.6, windup: 0.6, recover: 1.2 },
  alertHold: 1.5,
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
