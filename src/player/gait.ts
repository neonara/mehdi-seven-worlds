/**
 * Where the player is in their stride, from the distance actually covered. The
 * camera and the footstep sounds both read it, so they agree with each other and
 * with the movement: walking into a wall does neither.
 */

/** Metres per footfall. */
export const STRIDE = { walk: 1.7, run: 2.3 };
/** Metres a second above which it counts as running. */
export const RUNNING = 4.2;
/** A move this long in one frame is a jump in position, not walking. */
const TELEPORT = 2;
const AT_REST = 0.5;

export interface Stride {
  moving: boolean;
  running: boolean;
  /** 0 to 1 between footfalls. */
  phase: number;
  /** A foot came down on this frame. */
  footfall: boolean;
}

export function createGait() {
  let last: { x: number; z: number } | null = null;
  let phase = AT_REST;
  return {
    reset() {
      last = null;
      phase = AT_REST;
    },
    update(x: number, z: number, dt: number, grounded = true): Stride {
      const moved = last ? Math.hypot(x - last.x, z - last.z) : 0;
      last = { x, z };
      const speed = dt > 0 ? moved / dt : 0;
      const running = speed > RUNNING;
      if (moved > TELEPORT || speed < 0.4) {
        phase = AT_REST;
        return { moving: false, running: false, phase, footfall: false };
      }
      // Feet off the ground: the stride waits for the landing.
      if (!grounded) return { moving: false, running, phase, footfall: false };
      phase += moved / (running ? STRIDE.run : STRIDE.walk);
      const footfall = phase >= 1;
      phase %= 1;
      return { moving: true, running, phase, footfall };
    },
  };
}
