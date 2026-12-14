/**
 * How wound up the village is, 0 to 100. It rises slowly while the player walks
 * in the open, faster in the dark, and falls in a lit room or after something
 * has happened. Events are allowed to start only when it suits them, so the
 * village is quiet at first and tightens as the player stays out in it.
 */
export const TENSION = {
  max: 100,
  /** Per second, walking outdoors. */
  outdoors: 0.5,
  /** Extra per second where no lamp is burning close by. */
  dark: 0.9,
  /** Per second, standing still outdoors: slower, not zero. */
  still: 0.15,
  /** Per second, indoors with a light on. */
  lit: -1.5,
  /** Per second, indoors in the dark: neither rising nor falling. */
  litRoomless: 0,
  /** Metres from a burning lamp that count as lit. */
  lampReach: 9,
  /** What an event takes off when it ends, per point of intensity. */
  relief: 8,
};

export interface TensionInput {
  indoors: boolean;
  moving: boolean;
  /** Metres to the nearest burning lamp. */
  lampDistance: number;
}

/** The change in tension over `dt` seconds. */
export function tensionRate({ indoors, moving, lampDistance }: TensionInput): number {
  if (indoors) return lampDistance < TENSION.lampReach ? TENSION.lit : TENSION.litRoomless;
  const base = moving ? TENSION.outdoors : TENSION.still;
  return base + (lampDistance > TENSION.lampReach ? TENSION.dark : 0);
}

export const stepTension = (tension: number, input: TensionInput, dt: number) =>
  Math.min(TENSION.max, Math.max(0, tension + tensionRate(input) * dt));

/** Tension after an event of this intensity has ended. */
export const afterEvent = (tension: number, intensity: number) =>
  Math.max(0, tension - TENSION.relief * intensity);
