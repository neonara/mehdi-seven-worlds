/** Mutable input state. Devices write it, the player controller reads it each frame. */
export const input = {
  keys: new Set<string>(),
  stickX: 0,
  /** +1 is forward. */
  stickY: 0,
  touchSprint: false,
  /** Look rotation accumulated since the last frame, in radians. */
  yawDelta: 0,
  pitchDelta: 0,
};

export function resetInput() {
  input.keys.clear();
  input.stickX = 0;
  input.stickY = 0;
  input.yawDelta = 0;
  input.pitchDelta = 0;
}

export function addLook(dxPixels: number, dyPixels: number, radiansPerPixel: number) {
  input.yawDelta -= dxPixels * radiansPerPixel;
  input.pitchDelta -= dyPixels * radiansPerPixel;
}

/**
 * Movement intent with magnitude at most 1. `KeyboardEvent.code` is positional,
 * so the WASD entries are ZQSD on an AZERTY keyboard.
 */
export function moveAxes(state: Pick<typeof input, 'keys' | 'stickX' | 'stickY'> = input) {
  const held = (...codes: string[]) => (codes.some((c) => state.keys.has(c)) ? 1 : 0);
  let right = state.stickX + held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
  let forward = state.stickY + held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
  const length = Math.hypot(right, forward);
  if (length > 1) {
    right /= length;
    forward /= length;
  }
  return { right, forward };
}

export const sprintHeld = () =>
  input.touchSprint || input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
