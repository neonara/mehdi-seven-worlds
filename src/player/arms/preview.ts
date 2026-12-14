/** The first-person arms are part of the game. `?noarms` leaves them out, for comparison. */
const ON_BY_DEFAULT = true;

const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);

export const ARMS_ENABLED = params !== null && (params.has('arms') || (ON_BY_DEFAULT && !params.has('noarms')));

export const ARMS_URL = `${import.meta.env.BASE_URL}assets/characters/mehdi-arms.glb`;
