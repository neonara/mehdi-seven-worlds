/**
 * The body going with a reach: how far the eyes are from where standing puts them, how freely the feet move meanwhile,
 * and a step taken without being steered. Whoever reaches writes it; the player controller applies it.
 */
export const lean = {
  /** Metres, in the world. */
  x: 0,
  y: 0,
  z: 0,
  /** A share of normal speed. Below 1 there is no running. */
  pace: 1,
  /** Metres a second to walk at while the player steers nowhere themselves. */
  walk: null as { x: number; z: number } | null,
};

export const stand = () => void Object.assign(lean, { x: 0, y: 0, z: 0, pace: 1, walk: null });
