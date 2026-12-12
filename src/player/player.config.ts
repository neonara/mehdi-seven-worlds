export const PLAYER = {
  eyeHeight: 1.65,
  radius: 0.35,
  walkSpeed: 3.2,
  sprintSpeed: 5.4,
  /** Higher reaches the target speed sooner. */
  acceleration: 12,
  mouseSensitivity: 0.0022,
  touchSensitivity: 0.005,
  stickRadiusPx: 56,
  maxPitch: (85 * Math.PI) / 180,
  fov: 70,
} as const;
