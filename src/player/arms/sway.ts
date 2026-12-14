/**
 * The small give in the arms that stops them looking bolted to the screen: they
 * trail a turn of the head, float as the body drops and dip on landing. The clips
 * do the walking and running; this is only what the body does to them.
 */

export interface SwayInput {
  yaw: number;
  pitch: number;
  /** Metres a second the feet are rising at. */
  vy: number;
  grounded: boolean;
}

export interface Sway {
  /** Radians about the eye: up and to the left are positive. */
  pitch: number;
  yaw: number;
  /** Metres up. */
  lift: number;
}

/** Radians of trail for a turn of one radian a second, and the most there is. */
const TRAIL = 0.012;
const MOST_TRAIL = 0.055;
const TRAIL_RATE = 10;
/** Metres of float for each metre a second of fall, and the most there is. */
const FLOAT = 0.005;
const MOST_FLOAT = 0.02;
/** The spring the height hangs on, and the kick a landing gives it. */
const STIFF = 140;
const DAMP = 16;
const LANDING = 0.22;
/** A turn this big in one frame is a new pose, not a turn of the head. */
const TELEPORT = 1;

const clamp = (v: number, most: number) => Math.min(most, Math.max(-most, v));

export function createSway() {
  let last: { yaw: number; pitch: number } | null = null;
  let yaw = 0;
  let pitch = 0;
  let lift = 0;
  let speed = 0;
  let wasGrounded = true;

  return {
    update(input: SwayInput, dt: number): Sway {
      if (dt > 0) {
        let turned = last ? input.yaw - last.yaw : 0;
        let nodded = last ? input.pitch - last.pitch : 0;
        if (Math.abs(turned) > TELEPORT || Math.abs(nodded) > TELEPORT) turned = nodded = 0;
        last = { yaw: input.yaw, pitch: input.pitch };
        const ease = 1 - Math.exp(-TRAIL_RATE * dt);
        yaw += (clamp((-turned / dt) * TRAIL, MOST_TRAIL) - yaw) * ease;
        pitch += (clamp((-nodded / dt) * TRAIL, MOST_TRAIL) - pitch) * ease;

        if (input.grounded && !wasGrounded) speed -= LANDING;
        wasGrounded = input.grounded;
        const rest = input.grounded ? 0 : clamp(-input.vy * FLOAT, MOST_FLOAT);
        // Small steps, so a slow frame cannot throw the spring.
        for (let left = dt; left > 1e-6; left -= 1 / 120) {
          const step = Math.min(left, 1 / 120);
          speed += ((rest - lift) * STIFF - speed * DAMP) * step;
          lift += speed * step;
        }
      }
      return { pitch, yaw, lift };
    },
  };
}
