/** Swings and dodges refused for stamina are counted for the cue on the bar; nothing about the balance changes. */
import { describe, expect, it } from 'vitest';
import { COMBAT, MELEE } from '../../src/core/combat/config';
import { lacksStamina, newVitals, spend, tryDodge, type Vitals } from '../../src/core/combat/vitals';
import { useVitals } from '../../src/player/vitals';

const set = (v: Partial<Vitals>) => useVitals.setState({ v: { ...newVitals(), ...v } });
const read = () => useVitals.getState();

describe('what counts as short of stamina', () => {
  it('is short when below the cost or spent, and not when it is enough', () => {
    expect(lacksStamina({ ...newVitals(), stamina: MELEE.light.stamina - 1 }, MELEE.light.stamina)).toBe(true);
    expect(lacksStamina({ ...newVitals(), stamina: MELEE.light.stamina }, MELEE.light.stamina)).toBe(false);
    expect(lacksStamina({ ...newVitals(), stamina: 60, exhausted: true }, MELEE.light.stamina)).toBe(true);
    expect(lacksStamina(newVitals(), COMBAT.dodgeCost)).toBe(false);
  });

  it('is not the reason once the player is down', () => {
    expect(lacksStamina({ ...newVitals(0), stamina: 0 }, MELEE.light.stamina)).toBe(false);
  });
});

describe('the refusal count in the player store', () => {
  it('counts a swing refused for stamina, with what it needed, and takes nothing', () => {
    set({ stamina: 5, rest: 1 });
    const n = read().refused;
    const before = read().v;
    expect(read().spend(MELEE.heavy.stamina)).toBe(false);
    expect(read().refused).toBe(n + 1);
    expect(read().refusedCost).toBe(MELEE.heavy.stamina);
    expect(read().v).toBe(before);
    expect(read().spend(MELEE.light.stamina)).toBe(false);
    expect(read().refused).toBe(n + 2);
    expect(read().refusedCost).toBe(MELEE.light.stamina);
  });

  it('counts a dodge refused for stamina at the dodge cost, and moves nothing', () => {
    set({ stamina: COMBAT.dodgeCost - 1 });
    const n = read().refused;
    const before = read().v;
    expect(read().dodge()).toBe(false);
    expect(read().refused).toBe(n + 1);
    expect(read().refusedCost).toBe(COMBAT.dodgeCost);
    expect(read().v).toBe(before);
  });

  it('counts nothing when the move is allowed', () => {
    set({});
    const n = read().refused;
    expect(read().spend(MELEE.light.stamina)).toBe(true);
    expect(read().dodge()).toBe(true);
    expect(read().refused).toBe(n);
  });

  it('counts nothing for a dodge held back only by its cooldown', () => {
    set({ cooldown: 0.3 });
    const n = read().refused;
    expect(read().dodge()).toBe(false);
    expect(read().refused).toBe(n);
  });

  it('counts nothing once the player is down', () => {
    set({ health: 0, stamina: 0 });
    const n = read().refused;
    expect(read().spend(MELEE.light.stamina)).toBe(false);
    expect(read().dodge()).toBe(false);
    expect(read().refused).toBe(n);
  });

  it('is not reset with the run, so a screen mounted later does not replay an old refusal', () => {
    set({ stamina: 0 });
    read().spend(MELEE.light.stamina);
    const n = read().refused;
    read().reset();
    expect(read().refused).toBe(n);
  });
});

describe('the balance is as it was', () => {
  it('keeps the costs, the dodge and the recovery', () => {
    expect(MELEE.light.stamina).toBe(8);
    expect(MELEE.heavy.stamina).toBe(22);
    expect(COMBAT).toMatchObject({ dodgeCost: 25, dodgeTime: 0.2, dodgeSpeed: 10, dodgeCooldown: 0.55, regen: 22, regenDelay: 0.8, recover: 25 });
  });

  it('still refuses and still pays exactly as the pure rules did', () => {
    expect(spend({ ...newVitals(), stamina: 7 }, 8)).toBeNull();
    expect(spend({ ...newVitals(), stamina: 8 }, 8)?.stamina).toBe(0);
    expect(tryDodge({ ...newVitals(), stamina: 24 })).toBeNull();
    expect(tryDodge({ ...newVitals(), stamina: 25 })?.stamina).toBe(0);
  });
});
