/**
 * The large monster of the approved church sequence (Option B): after the bell
 * drives the Watcher away it emerges from the collapsed side of the church, and
 * the fragment can be taken only once it is defeated.
 *
 * It does not exist yet: its design and model wait for approval (Stage E).
 * While `enabled` is false the story goes from the bell straight to the
 * fragment, so that World 1 can be finished. Turn it on when the fight exists.
 * Not `as const`, so that tests can switch it.
 */
export const BOSS = { enabled: false };
