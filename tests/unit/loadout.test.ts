import { describe, expect, it } from 'vitest';
import {
  choose, holstered, newLoadout, nextSlot, ready, SLOTS, stepLoadout, SWITCH, type Loadout, type Weapon,
} from '../../src/core/combat/loadout';

const two: Weapon[] = [
  { id: 'a', name: 'A', enabled: true },
  { id: 'b', name: 'B', enabled: true },
];

const run = (l: Loadout, seconds: number) => {
  let drew = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    const s = stepLoadout(l, 1 / 60);
    l = s.loadout;
    if (s.drew) drew++;
  }
  return { l, drew };
};

describe('weapon slots', () => {
  it('ship with the pipe in slot 1 and slot 2 empty and disabled', () => {
    expect(SLOTS[0]).toMatchObject({ id: 'pipe', enabled: true });
    expect(SLOTS[1].enabled).toBe(false);
    expect(choose(newLoadout(), 1, SLOTS, false)).toBeNull();
    expect(nextSlot(0)).toBeNull();
  });

  it('start ready with slot 1 in hand', () => {
    const l = newLoadout();
    expect(l.active).toBe(0);
    expect(ready(l)).toBe(true);
    expect(holstered(l)).toBe(false);
  });

  it('refuse the slot in hand, a swing in progress, and a second change', () => {
    const l = newLoadout();
    expect(choose(l, 0, two, false)).toBeNull();
    expect(choose(l, 1, two, true)).toBeNull();
    const first = choose(l, 1, two, false)!;
    expect(first.to).toBe(1);
    expect(choose(first, 0, two, false)).toBeNull();
  });

  it('holster, draw once, and be ready only after the draw', () => {
    let l = choose(newLoadout(), 1, two, false)!;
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

  it('cycle to the next enabled slot only', () => {
    expect(nextSlot(0, two)).toBe(1);
    expect(nextSlot(1, two)).toBe(0);
    expect(nextSlot(0, [two[0], { ...two[1], enabled: false }])).toBeNull();
  });
});
