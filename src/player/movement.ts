import type { Vec2 } from '../core/collision';

/** World-space velocity the input asks for. Yaw 0 faces -Z, as a three.js camera does. */
export function targetVelocity(right: number, forward: number, yaw: number, speed: number): Vec2 {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return {
    x: (-sin * forward + cos * right) * speed,
    z: (-cos * forward - sin * right) * speed,
  };
}

/** Frame-rate independent exponential approach. */
export function approach(current: Vec2, target: Vec2, rate: number, dt: number): Vec2 {
  const t = 1 - Math.exp(-rate * dt);
  return { x: current.x + (target.x - current.x) * t, z: current.z + (target.z - current.z) * t };
}

/** Take-off speed that reaches `height` under `gravity`. */
export const jumpSpeed = (height: number, gravity: number) => Math.sqrt(2 * gravity * height);

/**
 * One step of the jump arc over flat ground. Exact for constant gravity, so the
 * height does not depend on the frame rate. `landed` is true on the step that
 * touches down.
 */
export function fall(y: number, vy: number, gravity: number, dt: number) {
  if (y <= 0 && vy <= 0) return { y: 0, vy: 0, landed: false };
  const next = y + vy * dt - 0.5 * gravity * dt * dt;
  if (next <= 0) return { y: 0, vy: 0, landed: true };
  return { y: next, vy: vy - gravity * dt, landed: false };
}

/** How far down the player is after `dt`: 0 standing, 1 crouched. */
export const crouchAmount = (current: number, held: boolean, rate: number, dt: number) =>
  current + ((held ? 1 : 0) - current) * (1 - Math.exp(-rate * dt));

export const eyeAt = (crouch: number, standing: number, crouched: number) => standing - (standing - crouched) * crouch;
