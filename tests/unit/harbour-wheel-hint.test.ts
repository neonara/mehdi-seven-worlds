import { beforeEach, describe, expect, it } from 'vitest';
import { useApp } from '../../src/core/appStore';
import { input } from '../../src/core/input';
import { LEVEL } from '../../src/levels/level02/harbour.config';
import { livePool, newPool, wheelHint } from '../../src/levels/level02/pool';
import { newQuest, spotOf } from '../../src/levels/level02/quest/quest';
import { useQuest } from '../../src/levels/level02/quest/store';
import { WHEEL_HINTS } from '../../src/levels/level02/quest/text';
import { harbourClock } from '../../src/levels/level02/store';

const DT = 1 / 60;
const wheel = spotOf('wheel');
/** Seconds at the wheel, the key held or not. */
function stand(seconds: number, hold = false) {
  input.use = hold;
  for (let t = 0; t < seconds; t += DT) {
    harbourClock.played += DT;
    useQuest.getState().tick(DT, wheel.x, wheel.z + 1, LEVEL.harbour, 0);
  }
  input.use = false;
  return useQuest.getState().wheel;
}

describe('the help line at the sluice wheel', () => {
  beforeEach(() => {
    useApp.setState({ phase: 'playing' });
    harbourClock.played = 160;
    livePool.p = newPool(0.9);
    useQuest.setState({ q: { ...newQuest(), bottles: ['b1'], lantern: true }, card: null, target: null, hold: 0, wheel: null, sluiceShut: false });
    useQuest.getState().tick(DT, 0, 10, LEVEL.harbour, 0);
  });
  it('shut at high tide: says what went wrong, and following it drains the cannery', () => {
    expect(stand(0.1)).toBe('wait');
    expect(stand(4.2, true)).toBe('trapped');
    // The next low tide, as it says: open, let go, close.
    harbourClock.played = 275;
    expect(stand(0.1)).toBe('trapped');
    expect(stand(4.2, true)).toBe('now');
    stand(0.1);
    expect(stand(4.2, true)).toBe('draining');
    expect(stand(21)).toBe('dry');
  });
  it('waited for, one turn is enough', () => {
    harbourClock.played = 275;
    expect(stand(0.1)).toBe('now');
    expect(stand(4.2, true)).toBe('draining');
  });
  it('is gone away from the wheel, and once the paraffin is taken', () => {
    stand(0.1);
    useQuest.getState().tick(DT, 0, 10, LEVEL.harbour, 0);
    expect(useQuest.getState().wheel).toBeNull();
    useQuest.setState({ q: { ...useQuest.getState().q, paraffin: true } });
    expect(stand(0.1)).toBeNull();
  });
  it('low tide is the only time it says now', () => {
    expect((['low', 'rising', 'high', 'falling'] as const).map((p) => wheelHint(newPool(0), p))).toEqual(['now', 'wait', 'wait', 'wait']);
    for (const line of Object.values(WHEEL_HINTS)) expect(line.length).toBeLessThan(80);
  });
});
