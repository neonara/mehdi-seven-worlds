import { BUILDINGS } from './level01.config';
import { toWorld } from './structures';

/**
 * Where it lies: on the garage floor, inside the door. Mission 5 of the approved
 * sequence has Mehdi take the weapon in the garage; the exact spot is a proposal.
 */
export const PIPE_SPOT = (() => {
  const garage = BUILDINGS.find((b) => b.id === 'garage')!;
  return { ...toWorld(garage, 1.2, 1.4), y: 0.012, yaw: garage.rotation + 0.5 };
})();
