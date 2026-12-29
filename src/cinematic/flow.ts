/**
 * When the opening plays: pure decisions, used by the app's flow (src/app/App.tsx).
 *
 * The rules (owner, 17 December 2026): it plays on New Game, never on Continue, Restart or Retry, and can be
 * watched again from the title menu. It never changes the save. `?cinematic` in the address is the separate review
 * mount of the player (and its frozen-frame aids); it does not decide whether New Game plays the opening.
 */

export const OPENING_KEY = 'mehdi.opening';

/**
 * `auto` is the default since the owner approved the opening film for every player (29 December 2026): New Game plays
 * it. `never`, only when `mehdi.opening` is exactly that, goes straight into the game (the browser tests use it). The
 * title menu's "Watch the opening" button plays it whatever this says.
 */
export type OpeningSetting = 'auto' | 'never';

export const parseOpening = (raw: string | null | undefined): OpeningSetting => (raw === 'never' ? 'never' : 'auto');

/** Which opening: the film, unless the address asks for one of the two drawn ones it replaced. */
export type OpeningVersion = 'film' | 'nour' | 'classic';

export function openingVersion(search: string): OpeningVersion {
  const v = new URLSearchParams(search).get('version');
  return v === 'nour' || v === 'classic' ? v : 'film';
}

/** The address carries `?cinematic`: the player is mounted by itself, for review. */
export const cinematicEnabled = (search: string) => new URLSearchParams(search).has('cinematic');

/** How the game was started. */
export type Entry = 'new-game' | 'worlds' | 'continue' | 'restart' | 'retry' | 'watch';

export interface FlowInput {
  entry: Entry;
  enabled: boolean;
  setting: OpeningSetting;
  /** Whether a saved game exists. */
  hasSave: boolean;
}

export function shouldPlayOpening({ entry, enabled, setting, hasSave }: FlowInput): boolean {
  if (!enabled) return false;
  switch (entry) {
    // Asked for by name from the menu: plays whatever the setting says.
    case 'watch':
      return true;
    case 'new-game':
      return setting === 'auto';
    // World 1 from the world list starts a fresh game only when there is nothing to continue.
    case 'worlds':
      return setting === 'auto' && !hasSave;
    case 'continue':
    case 'restart':
    case 'retry':
      return false;
  }
}

/** The player's saved setting. A browser that will not say (private mode, no storage) gets the default, `auto`. */
export function readOpening(): OpeningSetting {
  try {
    return parseOpening(localStorage.getItem(OPENING_KEY));
  } catch {
    return 'auto';
  }
}

/**
 * While the opening plays, the village's heavy part (building the scene, compiling shaders) would freeze the picture
 * for a second or more (measured: 1.5 s on a desktop, 4 to 5 s on a slowed phone). It is held back until the opening
 * reaches its dark, silent beat (the light dies at 52 s; nothing moves until the door line at 55 s), or ends. The
 * downloads go on all the time; only the building waits. Seconds on the opening's clock.
 */
export const SCENE_MOUNT_AT = 53;

/** The slice of the cinematic's store the gate reads. */
export interface OpeningClock {
  getState: () => { status: string; time: number };
  subscribe: (listener: () => void) => () => void;
}

/**
 * Resolves when the village may be built: at once if no opening is playing, otherwise at `at` on its clock, or when
 * it ends or is skipped, or is dropped (`active()` turns false). A paused opening holds it. `giveUpAfter` (ms) is a
 * safety net so a player that never starts cannot hold the game back for ever.
 */
export function sceneMayMount(clock: OpeningClock, active: () => boolean, at = SCENE_MOUNT_AT, giveUpAfter = 150_000): Promise<void> {
  return new Promise((resolve) => {
    let seenPlaying = false;
    let stop = () => {};
    let poll: ReturnType<typeof setInterval> | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      stop();
      clearInterval(poll);
      clearTimeout(giveUp);
      resolve();
    };
    const check = () => {
      const { status, time } = clock.getState();
      if (status === 'playing') seenPlaying = true;
      // A stale 'ended' from an earlier viewing only counts once this viewing has been seen playing.
      const over = seenPlaying && (status === 'ended' || status === 'skipped');
      if (!active() || over || (status === 'playing' && time >= at)) finish();
    };
    stop = clock.subscribe(check);
    // `active()` can turn false without the clock changing.
    poll = setInterval(check, 250);
    giveUp = setTimeout(finish, giveUpAfter);
    check();
  });
}
