/**
 * The cinematic's own state: where it is in the timeline, whether it is paused, and the two things a player keeps
 * between visits (captions on or off, and whether the opening has been seen). Nothing here is the game's save: it
 * uses its own keys and never touches `mehdi.level01`, the world list or the sound settings.
 *
 * `createCinematic` takes the storage it should use, so a test hands it a plain object and the game hands it
 * the browser's. No clock is read: whoever draws it calls `tick` with the frame time.
 */
import { create } from 'zustand';
import { SCRIPT } from './script';

export const CAPTIONS_KEY = 'mehdi.captions';
export const SEEN_KEY = 'mehdi.cinematic.seen';

/** A second press within this many seconds of the first skips; later, the first is forgotten. */
export const SKIP_WINDOW = 3;
/** The longest step one tick may take. A tab that was hidden comes back to a pause, not a jump. */
export const MAX_STEP = 0.25;

export type Status = 'idle' | 'playing' | 'paused' | 'ended' | 'skipped';
export type SkipResult = 'armed' | 'skipped' | 'ignored';

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Captions are on unless the player turned them off. */
export const parseCaptions = (raw: string | null | undefined) => raw !== 'off';
export const parseSeen = (raw: string | null | undefined) => raw === '1';

export interface Step {
  from: number;
  to: number;
}

export interface CinematicState {
  status: Status;
  /** Seconds into the cinematic. */
  time: number;
  /** How long the opening being played is: the revised one is shorter than the classic one. */
  duration: number;
  captions: boolean;
  seen: boolean;
  /** Seconds left in which a second press skips; 0 when nothing is armed. */
  skipArmed: number;
  /** Begins at 0, or at `from` (a review aid: `?cinematic&from=112` joins the last seconds), for an opening of `duration` seconds. */
  start: (from?: number, duration?: number) => void;
  /** Moves time on. Returns the span it covered, for the sound to find its cues, or null when nothing moved. */
  tick: (dt: number) => Step | null;
  /** For an opening that is a video, which keeps its own time: takes the film's place, and counts `dt` for the skip. */
  follow: (time: number, dt: number) => void;
  pause: () => void;
  resume: () => void;
  /** The keyboard's skip: the first press arms it, the second skips. */
  requestSkip: () => SkipResult;
  /** The Skip button's: leaves at once. */
  skipNow: () => void;
  setCaptions: (on: boolean) => void;
  toggleCaptions: () => void;
}

/** Storage can be missing or refuse writes (private browsing). The cinematic still plays; it just forgets. */
function safe(storage: Store | null) {
  return {
    get(key: string): string | null {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key: string, value: string) {
      try {
        storage?.setItem(key, value);
      } catch {
        // Not remembered.
      }
    },
  };
}

export function createCinematic(storage: Store | null, duration: number = SCRIPT.duration) {
  const disk = safe(storage);
  return create<CinematicState>((set, get) => {
    const leave = (status: 'ended' | 'skipped') => {
      disk.set(SEEN_KEY, '1');
      set({ status, seen: true, skipArmed: 0 });
    };
    return {
      status: 'idle',
      time: 0,
      duration,
      captions: parseCaptions(disk.get(CAPTIONS_KEY)),
      seen: parseSeen(disk.get(SEEN_KEY)),
      skipArmed: 0,

      start: (from = 0, length = duration) =>
        set({
          status: 'playing',
          duration: length,
          time: Number.isFinite(from) ? Math.min(length - 0.01, Math.max(0, from)) : 0,
          skipArmed: 0,
        }),

      tick: (dt) => {
        const { status, time, skipArmed, duration: length } = get();
        if (status !== 'playing') return null;
        const step = Number.isFinite(dt) ? Math.min(MAX_STEP, Math.max(0, dt)) : 0;
        const to = Math.min(length, time + step);
        set({ time: to, skipArmed: Math.max(0, skipArmed - step) });
        if (to >= length) leave('ended');
        return step > 0 ? { from: time, to } : null;
      },

      follow: (time, dt) => {
        const { status, skipArmed, duration: length } = get();
        if (status !== 'playing' || !Number.isFinite(time)) return;
        set({ time: Math.min(length, Math.max(0, time)), skipArmed: Math.max(0, skipArmed - Math.max(0, dt)) });
        if (time >= length) leave('ended');
      },

      pause: () => {
        if (get().status === 'playing') set({ status: 'paused' });
      },
      resume: () => {
        if (get().status === 'paused') set({ status: 'playing' });
      },

      requestSkip: () => {
        const { status, skipArmed } = get();
        if (status !== 'playing' && status !== 'paused') return 'ignored';
        if (skipArmed > 0) {
          leave('skipped');
          return 'skipped';
        }
        set({ skipArmed: SKIP_WINDOW });
        return 'armed';
      },
      skipNow: () => {
        const { status } = get();
        if (status === 'playing' || status === 'paused') leave('skipped');
      },

      setCaptions: (on) => {
        disk.set(CAPTIONS_KEY, on ? 'on' : 'off');
        set({ captions: on });
      },
      toggleCaptions: () => get().setCaptions(!get().captions),
    };
  });
}

/** The browser's storage, or none: reading the property itself can throw when storage is blocked. */
function browserStorage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The game's own store, on the browser's storage. Nothing imports it yet. */
export const useCinematic = createCinematic(browserStorage());
