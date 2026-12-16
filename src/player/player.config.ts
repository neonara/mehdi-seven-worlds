export const PLAYER = {
  eyeHeight: 1.65,
  radius: 0.35,
  walkSpeed: 3.2,
  /**
   * Metres per second at a run: 8.1, 25% up from 6.5 (15 Dec). The Watcher chases at 4.2 (watcher.config.ts), so a
   * runner outpaces it while stamina lasts. Stamina drains per second (COMBAT.sprintDrain), so a full bar is the same
   * seven seconds of running and now carries you about 57 m instead of 45.
   */
  sprintSpeed: 8.1,
  /** Metres the eyes rise at the top of a jump. Doorways are 2.4 m: eyes stay under them. */
  jumpHeight: 0.55,
  /** Eye height and speed while crouched, and how quickly the body gets there. */
  crouchHeight: 1.1,
  crouchSpeed: 1.6,
  crouchRate: 12,
  /** Heavier than real gravity, so a jump feels quick rather than floaty. */
  gravity: 18,
  /** Higher reaches the target speed sooner. */
  acceleration: 12,
  mouseSensitivity: 0.0022,
  touchSensitivity: 0.005,
  stickRadiusPx: 56,
  maxPitch: (85 * Math.PI) / 180,
  fov: 70,
} as const;
