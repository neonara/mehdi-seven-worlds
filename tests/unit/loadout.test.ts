import { describe, expect, it } from 'vitest';
import { MELEE } from '../../src/core/combat/config';
import { ask, holstered, newLoadout, nextSlot, ready, stepLoadout, SWITCH, waiting, type Loadout, type Weapon } from '../../src/core/combat/loadout';

const slot = (enabled: boolean): Weapon => ({ id: 'x', name: 'X', enabled });
const three = [slot(true), slot(true), slot(true)];
const pipeOnly = [slot(true), slot(false), slot(false)];

/** Runs a loadout for `seconds` and counts the draws. */
const run = (l: Loadout, seconds: number, slots = three, busy = (_t: number) => false) => {
  let drew = 0;
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    const s = stepLoadout(l, 1 / 60, slots, busy(t));
    l = s.loadout;
    if (s.drew) drew++;
  }
  return { l, drew };
};

describe('weapon slots', () => {
  it('start ready with slot 1 in hand', () => {
    const l = newLoadout();
    expect(l.active).toBe(0);
    expect(ready(l)).toBe(true);
    expect(holstered(l)).toBe(false);
  });

  it('refuse a slot whose weapon has not been collected, and the one in hand', () => {
    const l = newLoadout();
    expect(ask(l, 1, pipeOnly, false)).toEqual({ loadout: l, refused: true });
    expect(ask(l, 2, pipeOnly, false).refused).toBe(true);
    expect(ask(l, 0, three, false)).toEqual({ loadout: l, refused: true });
    expect(ask(l, 7, three, false).refused).toBe(true);
    expect(nextSlot(0, pipeOnly)).toBeNull();
  });

  it('holster, draw once, and be ready only after the draw', () => {
    let l = ask(newLoadout(), 1, three, false).loadout;
    expect(l.to).toBe(1);
    expect(holstered(l)).toBe(true);
    expect(ready(l)).toBe(false);
    ({ l } = run(l, SWITCH.holster - 0.05));
    expect(holstered(l)).toBe(true);
    expect(l.active).toBe(0);
    const mid = run(l, 0.1);
    expect(mid.drew).toBe(1);
    expect(mid.l.active).toBe(1);
    expect(holstered(mid.l)).toBe(false);
    expect(ready(mid.l)).toBe(false);
    const done = run(mid.l, SWITCH.draw + 0.05);
    expect(done.drew).toBe(0);
    expect(ready(done.l)).toBe(true);
  });

  it('go to any of the three, and cycle through the collected ones only', () => {
    expect(nextSlot(0, three)).toBe(1);
    expect(nextSlot(1, three)).toBe(2);
    expect(nextSlot(2, three)).toBe(0);
    expect(nextSlot(0, [slot(true), slot(false), slot(true)])).toBe(2);
    expect(nextSlot(2, [slot(true), slot(false), slot(true)])).toBe(0);
    let l = newLoadout();
    for (const target of [2, 1, 0]) {
      l = ask(l, target, three, false).loadout;
      l = run(l, SWITCH.holster + SWITCH.draw + 0.1).l;
      expect(l.active).toBe(target);
      expect(ready(l)).toBe(true);
    }
  });

  it('are not changed during a swing or reload: the request is held, then made when the hand is free', () => {
    const asked = ask(newLoadout(), 1, three, true);
    expect(asked.refused).toBe(false);
    expect(asked.loadout.to).toBeNull();
    expect(asked.loadout.queued).toBe(1);
    expect(waiting(asked.loadout)).toBe(true);
    // Busy for 0.2 s: then the hand is free and the change starts.
    const after = run(asked.loadout, 0.5, three, (t) => t < 0.2);
    expect(after.drew).toBe(1);
    expect(after.l.active).toBe(1);
    expect(after.l.queued).toBeNull();
  });

  it.each(['light', 'heavy'] as const)('keep a request made as a %s swing starts until the swing ends', (kind) => {
    const { seconds } = MELEE[kind];
    const asked = ask(newLoadout(), 1, three, true).loadout;
    const during = run(asked, seconds, three, () => true);
    expect(during.l).toEqual(asked);
    expect(during.drew).toBe(0);
    const after = run(during.l, SWITCH.holster + SWITCH.draw + 0.1);
    expect(after.l).toEqual(newLoadout(1));
    expect(after.drew).toBe(1);
  });

  it('hold a second request made during a change, and do it after the draw', () => {
    const first = ask(newLoadout(), 1, three, false).loadout;
    const second = ask(first, 2, three, false);
    expect(second.loadout.to).toBe(1);
    expect(second.loadout.queued).toBe(2);
    // The same slot again is no new request.
    expect(ask(first, 1, three, false)).toEqual({ loadout: first, refused: false });
    // The first change takes 0.7 s, then the held request starts the second: 1.5 s later slot 3 is in hand, drawn twice in all.
    const done = run(second.loadout, 2 * (SWITCH.holster + SWITCH.draw) + 0.1, three);
    expect(done.l.active).toBe(2);
    expect(done.drew).toBe(2);
    expect(done.l.queued).toBeNull();
    expect(ready(done.l)).toBe(true);
  });

  it('take back a held request by asking for the weapon in hand', () => {
    const held = ask(newLoadout(), 1, three, true).loadout;
    expect(ask(held, 0, three, true)).toEqual({ loadout: { ...held, queued: null }, refused: false });
  });

  it('drop a held request for a weapon that is no longer there', () => {
    const held = ask(newLoadout(), 1, three, true).loadout;
    const after = run(held, 0.3, pipeOnly, () => true);
    expect(after.l.queued).toBeNull();
  });
});
