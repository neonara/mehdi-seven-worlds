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
