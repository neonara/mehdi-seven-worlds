import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCRIPT } from '../../src/cinematic/script';
import { cuesBetween } from '../../src/cinematic/timeline';
import {
  CAPTIONS_KEY,
  MAX_STEP,
  SEEN_KEY,
  SKIP_WINDOW,
  createCinematic,
  parseCaptions,
  parseSeen,
  type Step,
  type Store,
} from '../../src/cinematic/store';
import { FILM, filmUrl } from '../../src/cinematic/film';
import { OPENING_KEY, cinematicEnabled, openingVersion, parseOpening, readOpening, shouldPlayOpening, type Entry } from '../../src/cinematic/flow';

/** Storage that remembers what was written, and which keys it was asked about. */
function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const touched = new Set<string>();
  const storage: Store = {
    getItem: (k) => {
      touched.add(k);
      return data.get(k) ?? null;
    },
    setItem: (k, v) => {
      touched.add(k);
      data.set(k, v);
    },
  };
  return { storage, data, touched };
}

/** Ticks to the end at a frame rate and returns every span it covered. */
function playOut(store: ReturnType<typeof createCinematic>, fps: number) {
  const spans: Step[] = [];
  let guard = 0;
  while (store.getState().status === 'playing' && guard++ < 100_000) {
    const step = store.getState().tick(1 / fps);
    if (step) spans.push(step);
  }
  return spans;
}

describe('what the player keeps', () => {
  it('has captions on until the player turns them off, and has not seen the opening yet', () => {
    expect(parseCaptions(null)).toBe(true);
    expect(parseCaptions('on')).toBe(true);
    expect(parseCaptions('garbage')).toBe(true);
    expect(parseCaptions('off')).toBe(false);
    expect(parseSeen(null)).toBe(false);
    expect(parseSeen('1')).toBe(true);
    expect(parseSeen('yes')).toBe(false);

    const fresh = createCinematic(memory().storage).getState();
    expect(fresh.status).toBe('idle');
    expect(fresh.captions).toBe(true);
    expect(fresh.seen).toBe(false);
    expect(createCinematic(memory({ [CAPTIONS_KEY]: 'off', [SEEN_KEY]: '1' }).storage).getState()).toMatchObject({ captions: false, seen: true });
  });

  it('remembers the captions choice', () => {
    const { storage, data } = memory();
    const store = createCinematic(storage);
    store.getState().toggleCaptions();
    expect(store.getState().captions).toBe(false);
    expect(data.get(CAPTIONS_KEY)).toBe('off');
    expect(createCinematic(storage).getState().captions).toBe(false);
    store.getState().setCaptions(true);
    expect(data.get(CAPTIONS_KEY)).toBe('on');
  });

  it('still plays when storage is missing or refuses', () => {
    const broken: Store = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    for (const storage of [null, broken]) {
      const store = createCinematic(storage, 2);
      expect(store.getState()).toMatchObject({ captions: true, seen: false });
      store.getState().toggleCaptions();
      expect(store.getState().captions).toBe(false);
      store.getState().start();
      playOut(store, 4);
      expect(store.getState()).toMatchObject({ status: 'ended', seen: true });
    }
  });

  it('writes only its own two keys, never the game save, the worlds or the sound settings', () => {
    const { storage, touched } = memory();
    const store = createCinematic(storage, 2);
    store.getState().toggleCaptions();
    store.getState().start();
    store.getState().requestSkip();
    store.getState().requestSkip();
    expect([...touched].sort()).toEqual([CAPTIONS_KEY, SEEN_KEY].sort());
    for (const key of touched) expect(key).not.toMatch(/level01|worlds|audio|graphics/);
  });
});

describe('playing', () => {
  it('can start part-way through for review, and never past the end or before the start', () => {
    const store = createCinematic(memory().storage);
    store.getState().start(112);
    expect(store.getState()).toMatchObject({ status: 'playing', time: 112 });
    store.getState().start(-5);
    expect(store.getState().time).toBe(0);
    store.getState().start(Number.NaN);
    expect(store.getState().time).toBe(0);
    store.getState().start(9999);
    expect(store.getState().time).toBeLessThan(SCRIPT.duration);
    expect(store.getState().status).toBe('playing');
  });

  it('starts at zero and moves only while playing', () => {
    const store = createCinematic(memory().storage);
    expect(store.getState().tick(0.1)).toBeNull();
    expect(store.getState().time).toBe(0);
    store.getState().start();
    expect(store.getState()).toMatchObject({ status: 'playing', time: 0 });
    expect(store.getState().tick(0.1)).toEqual({ from: 0, to: 0.1 });
    store.getState().pause();
    expect(store.getState().status).toBe('paused');
    expect(store.getState().tick(0.1)).toBeNull();
    expect(store.getState().time).toBeCloseTo(0.1, 10);
    store.getState().resume();
    expect(store.getState().tick(0.1)!.from).toBeCloseTo(0.1, 10);
  });

  it('takes a long gap, such as a hidden tab coming back, as one short step', () => {
    const store = createCinematic(memory().storage);
    store.getState().start();
    expect(store.getState().tick(30)).toEqual({ from: 0, to: MAX_STEP });
    expect(store.getState().time).toBe(MAX_STEP);
  });

  it('ignores a step that is zero, negative or not a number', () => {
    const store = createCinematic(memory().storage);
    store.getState().start();
    for (const dt of [0, -1, Number.NaN, Number.POSITIVE_INFINITY * 0]) {
      expect(store.getState().tick(dt)).toBeNull();
      expect(store.getState().time).toBe(0);
    }
  });

  it('pause and resume do nothing out of turn', () => {
    const store = createCinematic(memory().storage);
    store.getState().pause();
    expect(store.getState().status).toBe('idle');
    store.getState().resume();
    expect(store.getState().status).toBe('idle');
  });

  it('ends at the end, remembers that it was seen, and stops moving', () => {
    const { storage, data } = memory();
    const store = createCinematic(storage, 1);
    store.getState().start();
    playOut(store, 8);
    expect(store.getState()).toMatchObject({ status: 'ended', time: 1, seen: true });
    expect(data.get(SEEN_KEY)).toBe('1');
    expect(store.getState().tick(0.1)).toBeNull();
  });

  it('covers every second once, with no gap and no overlap, at any frame rate', () => {
    for (const fps of [24, 30, 60, 144]) {
      const store = createCinematic(memory().storage);
      store.getState().start();
      const spans = playOut(store, fps);
      expect(spans[0].from, `${fps} fps`).toBe(0);
      expect(spans[spans.length - 1].to, `${fps} fps`).toBe(SCRIPT.duration);
      for (let i = 1; i < spans.length; i++) expect(spans[i].from, `${fps} fps`).toBe(spans[i - 1].to);
      // And so every sound cue comes up exactly once, whatever the frame rate.
      const ids = spans.flatMap((s) => cuesBetween(SCRIPT, s.from, s.to).map((c) => c.id));
      expect(ids.length, `${fps} fps`).toBe(SCRIPT.cues.length);
      expect(new Set(ids).size, `${fps} fps`).toBe(SCRIPT.cues.length);
    }
  });

  it('can be started again from the beginning, for a replay', () => {
    const store = createCinematic(memory().storage, 1);
    store.getState().start();
    playOut(store, 8);
    store.getState().start();
    expect(store.getState()).toMatchObject({ status: 'playing', time: 0, skipArmed: 0 });
    expect(store.getState().seen).toBe(true);
  });
});

describe('skipping', () => {
  it('needs a second press on the keyboard, within a short window', () => {
    const { storage, data } = memory();
    const store = createCinematic(storage);
    store.getState().start();
    expect(store.getState().requestSkip()).toBe('armed');
    expect(store.getState().skipArmed).toBe(SKIP_WINDOW);
    expect(store.getState().status).toBe('playing');
    expect(data.has(SEEN_KEY)).toBe(false);
    expect(store.getState().requestSkip()).toBe('skipped');
    expect(store.getState()).toMatchObject({ status: 'skipped', seen: true, skipArmed: 0 });
    expect(data.get(SEEN_KEY)).toBe('1');
  });

  it('forgets the first press when the window runs out', () => {
    const store = createCinematic(memory().storage);
    store.getState().start();
    store.getState().requestSkip();
    for (let i = 0; i < Math.ceil(SKIP_WINDOW / MAX_STEP) + 1; i++) store.getState().tick(MAX_STEP);
    expect(store.getState().skipArmed).toBe(0);
    expect(store.getState().requestSkip()).toBe('armed');
    expect(store.getState().status).toBe('playing');
  });

  it('works from the pause menu as well', () => {
    const store = createCinematic(memory().storage);
    store.getState().start();
    store.getState().pause();
    expect(store.getState().requestSkip()).toBe('armed');
    expect(store.getState().requestSkip()).toBe('skipped');
  });

  it('is immediate from the Skip button', () => {
    const store = createCinematic(memory().storage);
    store.getState().start();
    store.getState().tick(0.1);
    store.getState().skipNow();
    expect(store.getState().status).toBe('skipped');
    expect(store.getState().tick(0.1)).toBeNull();
  });

  it('does nothing when there is nothing to skip', () => {
    const store = createCinematic(memory().storage, 1);
    expect(store.getState().requestSkip()).toBe('ignored');
    store.getState().skipNow();
    expect(store.getState().status).toBe('idle');
    store.getState().start();
    playOut(store, 8);
    expect(store.getState().requestSkip()).toBe('ignored');
    expect(store.getState().status).toBe('ended');
  });
});

describe('when the opening plays', () => {
  it('is on only with ?cinematic in the address', () => {
    expect(cinematicEnabled('?cinematic')).toBe(true);
    expect(cinematicEnabled('?debug&cinematic=1')).toBe(true);
    expect(cinematicEnabled('')).toBe(false);
    expect(cinematicEnabled('?nowatcher')).toBe(false);
  });

  it('reads the setting, and anything unknown means the normal behaviour', () => {
    expect(OPENING_KEY).toBe('mehdi.opening');
    // Off unless it was turned on by name.
    expect(parseOpening(null)).toBe('never');
    expect(parseOpening(undefined)).toBe('never');
    expect(parseOpening('auto')).toBe('auto');
    expect(parseOpening('never')).toBe('never');
    expect(parseOpening('whatever')).toBe('never');
    expect(parseOpening('AUTO')).toBe('never');
  });

  it('is the film unless the address asks for a drawn one by name', () => {
    expect(openingVersion('')).toBe('film');
    expect(openingVersion('?cinematic')).toBe('film');
    expect(openingVersion('?version=other')).toBe('film');
    expect(openingVersion('?cinematic&version=nour')).toBe('nour');
    expect(openingVersion('?version=classic')).toBe('classic');
  });

  const play = (entry: Entry, o: { enabled?: boolean; setting?: 'auto' | 'never'; hasSave?: boolean } = {}) =>
    shouldPlayOpening({ entry, enabled: o.enabled ?? true, setting: o.setting ?? 'auto', hasSave: o.hasSave ?? false });

  it('never plays without the flag, whatever else is true', () => {
    for (const entry of ['new-game', 'worlds', 'continue', 'restart', 'retry', 'watch'] as Entry[]) {
      for (const setting of ['auto', 'never'] as const) for (const hasSave of [true, false]) {
        expect(play(entry, { enabled: false, setting, hasSave }), `${entry}/${setting}/${hasSave}`).toBe(false);
      }
    }
  });

  it('plays on New Game when the setting is `auto`, and is left out when it is `never`', () => {
    expect(play('new-game')).toBe(true);
    expect(play('new-game', { hasSave: true })).toBe(true);
    expect(play('new-game', { setting: 'never' })).toBe(false);
  });

  it('never plays on Continue, Restart or Retry', () => {
    for (const entry of ['continue', 'restart', 'retry'] as Entry[]) {
      for (const setting of ['auto', 'never'] as const) for (const hasSave of [true, false]) {
        expect(play(entry, { setting, hasSave }), `${entry}/${setting}/${hasSave}`).toBe(false);
      }
    }
  });

  it('plays from the world list only when that starts a new game', () => {
    expect(play('worlds', { hasSave: false })).toBe(true);
    expect(play('worlds', { hasSave: true })).toBe(false);
    expect(play('worlds', { hasSave: false, setting: 'never' })).toBe(false);
  });

  it('plays when it is asked for by name, whatever the setting', () => {
    expect(play('watch')).toBe(true);
    expect(play('watch', { setting: 'never', hasSave: true })).toBe(true);
  });
});

describe('the saved opening setting', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is read from the page storage, and anything but `auto` means never', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === OPENING_KEY ? 'auto' : null) });
    expect(readOpening()).toBe('auto');
    vi.stubGlobal('localStorage', { getItem: () => 'whatever' });
    expect(readOpening()).toBe('never');
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(readOpening()).toBe('never');
  });

  it('is never when the browser will not let the page read storage at all', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
    });
    expect(readOpening()).toBe('never');
  });
});

describe('an opening that is a video keeps its own time', () => {
  it('follows the film, stands still while paused, and ends with it', () => {
    const { storage } = memory();
    const store = createCinematic(storage);
    store.getState().start(0, FILM.duration);
    store.getState().follow(68.7, 0.016);
    expect(store.getState().time).toBe(68.7);
    store.getState().follow(Number.NaN, 0.016);
    expect(store.getState().time).toBe(68.7);
    store.getState().pause();
    store.getState().follow(90, 0.016);
    expect(store.getState().time).toBe(68.7);
    store.getState().resume();
    store.getState().follow(FILM.duration, 0);
    expect(store.getState().status).toBe('ended');
    expect(store.getState().time).toBe(FILM.duration);
  });

  it('forgets a first Space after the skip window, by the real clock', () => {
    const store = createCinematic(memory().storage);
    store.getState().start(0, FILM.duration);
    expect(store.getState().requestSkip()).toBe('armed');
    store.getState().follow(1, 3.1);
    expect(store.getState().requestSkip()).toBe('armed');
    store.getState().follow(1.1, 0.1);
    expect(store.getState().requestSkip()).toBe('skipped');
  });

  it('has both copies on disk, and gives phones and small windows the light one', () => {
    for (const f of [FILM.large, FILM.small]) expect(existsSync(`public/${f}`), f).toBe(true);
    expect(filmUrl(true, 2532)).toBe(FILM.small);
    expect(filmUrl(false, 1280)).toBe(FILM.small);
    expect(filmUrl(false, 1920)).toBe(FILM.large);
  });
});
