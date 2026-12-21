/** Where the player is. The controller moves it; checkpoints and tests place it. */
/** `y` is the height of the feet above the ground, `vy` the speed they are rising at. */
/** `ground` is the height of what they stand on: always 0 in a flat world (World 1), a floor or stair elsewhere. */
/** `crouch` runs from 0, standing, to 1, fully down. */
/** `dash` is the dodge in progress: seconds left and which way. */
export const body = { x: 0, y: 0, z: 0, ground: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, crouch: 0, dash: { left: 0, x: 0, z: 0 } };

export function placePlayer(x: number, z: number, yaw: number, pitch = 0, ground = 0) {
  Object.assign(body, { x, y: 0, z, ground, yaw, pitch, vx: 0, vy: 0, vz: 0, crouch: 0, dash: { left: 0, x: 0, z: 0 } });
}
