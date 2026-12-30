/** Mutable input state. Devices write it, the player controller reads it each frame. */
export const input = {
  keys: new Set<string>(),
  stickX: 0,
  /** +1 is forward. */
  stickY: 0,
  touchSprint: false,
  /** The touch Crouch button is on. A keyboard crouch is a held key instead. */
  touchCrouch: false,
  /** A jump asked for since the last frame. One press, one request. */
  jump: false,
  /** A dodge asked for since the last frame. */
  dodge: false,
  /** A swing asked for since the last frame. */
  attack: null as 'light' | 'heavy' | null,
  /** The trigger is held (the fire button, or the left mouse button). */
  fire: false,
  /** The trigger was pulled since the last frame, even if let go again before it: a quick tap at a low frame rate still fires. */
  pulled: false,
  /** The scope button (the right mouse button) is held, for a weapon that has one. */
  scope: false,
  /** The touch Scope button is on. */
  touchScope: false,
  /** A reload asked for since the last frame. */
  reload: false,
  /** The freeze power asked for since the last frame. */
  freeze: false,
  /** The use button is held down: the bell is rung by holding it. */
  use: false,
  /** Look rotation accumulated since the last frame, in radians. */
  yawDelta: 0,
  pitchDelta: 0,
};

export function resetInput() {
  input.keys.clear();
  input.jump = false;
  input.dodge = false;
  input.attack = null;
  input.fire = false;
  input.scope = false;
  input.touchScope = false;
  input.reload = false;
  input.freeze = false;
  input.pulled = false;
  input.use = false;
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

export const crouchHeld = () =>
  input.touchCrouch || input.keys.has('KeyC') || input.keys.has('ControlLeft') || input.keys.has('ControlRight');

export const sprintHeld = () =>
  input.touchSprint || input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
