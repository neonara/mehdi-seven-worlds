/**
 * How the eyes move with the body: head bob in step with the feet, a wider view
 * while running and a dip on landing. There is no visible character in first
 * person, so this is the walking, running, jumping and landing animation.
 */
import { createGait } from './gait';

/** Metres either side of eye height. */
const BOB = { walk: 0.03, run: 0.06 };
/** Extra degrees of view while running. */
const RUN_FOV = 7;
const LANDING = { depth: 0.09, seconds: 0.26 };

export function createViewMotion() {
  const gait = createGait();
  let bob = 0;
  let fov = 0;
  let sinceLanding: number = LANDING.seconds;
  return {
    update(x: number, z: number, dt: number, grounded: boolean, landed: boolean) {
      const stride = gait.update(x, z, dt, grounded);
      // Lowest as the foot lands, highest between steps.
      const swing = stride.moving ? -Math.cos(stride.phase * Math.PI * 2) * (stride.running ? BOB.run : BOB.walk) : 0;
      bob += (swing - bob) * (1 - Math.exp(-30 * dt));
      fov += ((stride.running ? RUN_FOV : 0) - fov) * (1 - Math.exp(-8 * dt));
      sinceLanding = landed ? 0 : Math.min(LANDING.seconds, sinceLanding + dt);
      const dip = -Math.sin((sinceLanding / LANDING.seconds) * Math.PI) * LANDING.depth;
      return { offset: bob + dip, fov };
    },
  };
}
