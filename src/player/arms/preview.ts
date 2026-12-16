/** The first-person arms are part of the game. `?noarms` leaves them out, for comparison. */
const ON_BY_DEFAULT = true;

const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);

export const ARMS_ENABLED = params !== null && (params.has('arms') || (ON_BY_DEFAULT && !params.has('noarms')));

/**
 * Touch screens swing the pipe with the Strike and Heavy buttons (layout 2, approved on
 * 15 December). `?touchattack` is still accepted but no longer needed.
 */
export const TOUCH_ATTACK = true;

/** The steel pipe: on the garage floor, then in the left hand. `?nopipe` leaves it out, for comparison. */
export const PIPE_ENABLED = ARMS_ENABLED && !params!.has('nopipe');

const SHIPPED = `${import.meta.env.BASE_URL}assets/`;

export const ARMS_URL = `${SHIPPED}characters/${PIPE_ENABLED ? 'mehdi-arms-pipe' : 'mehdi-arms'}.glb`;

/** The pipe lying where it is found. */
export const PIPE_FLOOR_URL = `${SHIPPED}props/PROP_SteelPipe.glb`;

/** Weapon slots (keys 1, 2 and 3, a switch button on touch, the slot row): on with the pipe. A slot is empty until its weapon is found. */
export const SLOTS_ENABLED = PIPE_ENABLED;
