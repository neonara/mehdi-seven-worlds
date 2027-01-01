import { describe, expect, it } from 'vitest';
import { busy, interrupt, newPickup, stepPickup, type Pickup, type PickupEvent, type PickupInput, type PickupTimes } from '../../src/core/pickup';

const TIMES: PickupTimes = { clear: 0.2, approach: 0.6, reach: 0.4, grip: 0.2, lift: 0.4, stow: 0.3, return: 0.3 };
const HERE: PickupInput = { handFree: true, near: true, lost: false };

/** Plays it to the end, or for `seconds`. */
function play(p: Pickup | null, input: PickupInput = HERE, dt = 1 / 60, seconds = 10) {
  const events: PickupEvent[] = [];
  const phases: string[] = [];
  for (let t = 0; p && t < seconds; t += dt) {
    const step = stepPickup(p, dt, input);
    p = step.pickup;
    events.push(...step.events);
    if (p && phases.at(-1) !== p.phase) phases.push(p.phase);
  }
  return { p, events, phases };
}

describe('picking something up', () => {
  it('goes through every step in order and is taken once, as the grip closes', () => {
    const started = play(newPickup(TIMES, 'grip', true), { ...HERE, near: false }, 1 / 60, 0.4);
    const { p, events, phases } = play(started.p);
    expect(p).toBeNull();
    expect([...new Set([...started.phases, ...phases])]).toEqual(['clear', 'approach', 'reach', 'grip', 'lift', 'stow', 'return']);
    expect(events).toEqual(['taken', 'done']);
  });

  it('is not taken while the hand is still on its way, nor before the fingers have closed', () => {
    let p: Pickup | null = newPickup(TIMES);
    while (p && p.phase !== 'lift') {
      expect(p.taken).toBe(false);
      p = stepPickup(p, 1 / 60, HERE).pickup;
    }
    expect(p!.taken).toBe(true);
  });

  it('is taken exactly once however long a frame is', () => {
    for (const dt of [0.001, 1 / 30, 0.1, 0.45, 5]) expect(play(newPickup(TIMES), HERE, dt).events).toEqual(['taken', 'done']);
  });

  it('waits for the weapon to be put away, and steps up for no longer than it may', () => {
    const waiting = play(newPickup(TIMES, 'grip', true), { ...HERE, handFree: false }, 1 / 60, 2);
    expect(waiting.p!.phase).toBe('clear');
    // Never near enough: it reaches from where it is after `approach` seconds.
    expect(play(newPickup(TIMES), { ...HERE, near: false }).events).toEqual(['taken', 'done']);
  });

  it('interrupted before the grip has closed, it is left where it was and the hand comes back', () => {
    for (const phase of ['clear', 'approach', 'reach', 'grip'] as const) {
      const { pickup, events } = interrupt({ ...newPickup(TIMES), phase });
      expect(events).toEqual(['cancelled']);
      expect(pickup).toMatchObject({ phase: 'return', taken: false });
      expect(busy(pickup)).toBe(false);
      expect(play(pickup).events).toEqual(['done']);
    }
  });

  it('interrupted once it is in the hand, it is kept and put away quickly', () => {
    const { pickup, events } = interrupt({ ...newPickup(TIMES), phase: 'lift', taken: true });
    expect(events).toEqual([]);
    expect(pickup.phase).toBe('stow');
    expect(pickup.times.stow).toBeLessThan(TIMES.stow);
    expect(play(pickup).events).toEqual(['done']);
  });

  it('something that is taken only when lifted is taken by the interruption, not dropped', () => {
    expect(play(newPickup(TIMES, 'lift')).events).toEqual(['taken', 'done']);
    const { pickup, events } = interrupt({ ...newPickup(TIMES, 'lift'), phase: 'lift' });
    expect(events).toEqual(['taken']);
    expect(play(pickup).events).toEqual(['done']);
  });

  it('out of reach again, it is given up; once lifted, distance no longer matters', () => {
    const lost = { ...HERE, lost: true };
    expect(play({ ...newPickup(TIMES), phase: 'reach' }, lost).events).toEqual(['cancelled', 'done']);
    expect(play({ ...newPickup(TIMES), phase: 'lift', taken: true }, lost).events).toEqual(['done']);
  });
});
