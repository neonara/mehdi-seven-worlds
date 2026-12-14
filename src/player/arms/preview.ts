/** The first-person arms are part of the game. `?noarms` leaves them out, for comparison. */
const ON_BY_DEFAULT = true;

const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);

export const ARMS_ENABLED = params !== null && (params.has('arms') || (ON_BY_DEFAULT && !params.has('noarms')));

const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/**
 * Touch attack buttons are a prototype awaiting approval: `?touchattack` turns
 * them on. Until then a touch screen has no way to swing, so it is not offered
 * the pipe at all.
 */
export const TOUCH_ATTACK = params !== null && params.has('touchattack');

/** The steel pipe: on the garage floor, then in the left hand. `?nopipe` leaves it out, for comparison. */
export const PIPE_ENABLED = ARMS_ENABLED && !params!.has('nopipe') && (!coarse || TOUCH_ATTACK);

const SHIPPED = `${import.meta.env.BASE_URL}assets/`;

export const ARMS_URL = `${SHIPPED}characters/${PIPE_ENABLED ? 'mehdi-arms-pipe' : 'mehdi-arms'}.glb`;

/** The pipe lying where it is found. */
export const PIPE_FLOOR_URL = `${SHIPPED}props/PROP_SteelPipe.glb`;
