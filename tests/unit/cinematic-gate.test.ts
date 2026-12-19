import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCENE_MOUNT_AT, sceneMayMount, type OpeningClock } from '../../src/cinematic/flow';
import { SCRIPT } from '../../src/cinematic/script';

/** A clock the test moves by hand. */
function clock(initial = { status: 'idle', time: 0 }) {
  let state = { ...initial };
  const listeners = new Set<() => void>();
  const c: OpeningClock = {
    getState: () => state,
    subscribe: (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
  return {
    c,
    set(next: Partial<typeof state>) {
      state = { ...state, ...next };
      listeners.forEach((l) => l());
    },
    listeners: () => listeners.size,
  };
}

/** Whether the promise has settled yet, without waiting for it. */
async function settled(p: Promise<void>) {
  let done = false;
  void p.then(() => (done = true));
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('when the village may be built under the opening', () => {
  it('is in the opening\'s dark, silent beat, so a freeze there reads as the pause it is', () => {
    const silence = SCRIPT.cues.find((c) => c.kind === 'silence')!;
    expect(SCENE_MOUNT_AT).toBeGreaterThanOrEqual(silence.at);
    expect(SCENE_MOUNT_AT).toBeLessThan(silence.until!);
    expect(SCENE_MOUNT_AT).toBeLessThan(SCRIPT.duration);
  });

  it('is at once when no opening is playing', async () => {
    const k = clock({ status: 'ended', time: 123 });
    expect(await settled(sceneMayMount(k.c, () => false))).toBe(true);
  });

  it('waits for the beat, then goes', async () => {
    const k = clock();
    k.set({ status: 'playing', time: 0 });
    const p = sceneMayMount(k.c, () => true);
    k.set({ time: 20 });
    k.set({ time: SCENE_MOUNT_AT - 0.1 });
    expect(await settled(p)).toBe(false);
    k.set({ time: SCENE_MOUNT_AT });
    expect(await settled(p)).toBe(true);
    expect(k.listeners()).toBe(0);
  });

  it('is held by a pause, which stops the clock before the beat, and goes on after it', async () => {
    const k = clock();
    k.set({ status: 'playing', time: 30 });
    const p = sceneMayMount(k.c, () => true);
    k.set({ status: 'paused' });
    vi.advanceTimersByTime(60_000);
    expect(await settled(p)).toBe(false);
    k.set({ status: 'playing', time: 54 });
    expect(await settled(p)).toBe(true);
  });

  it('goes the moment the opening is skipped or ends', async () => {
    for (const status of ['skipped', 'ended']) {
      const k = clock();
      k.set({ status: 'playing', time: 5 });
      const p = sceneMayMount(k.c, () => true);
      expect(await settled(p)).toBe(false);
      k.set({ status });
      expect(await settled(p), status).toBe(true);
    }
  });

  it('is not fooled by what an earlier viewing left behind', async () => {
    // The store still says "ended at 123 s" when New Game is pressed a second time.
    const k = clock({ status: 'ended', time: 123 });
    const p = sceneMayMount(k.c, () => true);
    expect(await settled(p)).toBe(false);
    k.set({ status: 'playing', time: 0 });
    expect(await settled(p)).toBe(false);
    k.set({ time: SCENE_MOUNT_AT + 1 });
    expect(await settled(p)).toBe(true);
  });

  it('goes when the opening is dropped without the clock changing (an error, a skip before it began)', async () => {
    const k = clock({ status: 'ended', time: 123 });
    let active = true;
    const p = sceneMayMount(k.c, () => active);
    expect(await settled(p)).toBe(false);
    active = false;
    vi.advanceTimersByTime(300);
    expect(await settled(p)).toBe(true);
  });

  it('gives up after a safety time if the opening never starts', async () => {
    const k = clock();
    const p = sceneMayMount(k.c, () => true, SCENE_MOUNT_AT, 5000);
    vi.advanceTimersByTime(4999);
    expect(await settled(p)).toBe(false);
    vi.advanceTimersByTime(2);
    expect(await settled(p)).toBe(true);
  });
});
