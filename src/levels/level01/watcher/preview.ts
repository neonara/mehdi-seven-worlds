/**
 * The Watcher is in the normal game (its look was approved on 14 Dec 2026). It appears
 * as the story calls for it: a glimpse once the first component is found, the hunt once
 * the second is. `?watcher` is still accepted, and `?nowatcher` leaves it out, for tests.
 */
const ON_BY_DEFAULT = true;

const params = typeof location === 'undefined' ? null : new URLSearchParams(location.search);

export const WATCHER_ENABLED = params !== null && !params.has('nowatcher') && (ON_BY_DEFAULT || params.has('watcher'));

export const WATCHER_URL = `${import.meta.env.BASE_URL}assets/characters/watcher.glb`;
