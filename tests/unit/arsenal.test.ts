import { describe, expect, it } from 'vitest';
import { collect, newArsenal, owns, slotsFor, validArsenal, WEAPON_ORDER } from '../../src/core/combat/arsenal';
import { FIREARMS } from '../../src/core/combat/config';
import { parseSave } from '../../src/levels/level01/story/save';
import { newStory } from '../../src/levels/level01/story/story';

describe('the arsenal', () => {
  it('starts empty, with the pipe equipped, and the three slots in order', () => {
    const a = newArsenal();
    expect(a.equipped).toBe('pipe');
    expect(WEAPON_ORDER).toEqual(['pipe', 'handgun', 'rifle']);
    expect(slotsFor(a, false).map((w) => w.enabled)).toEqual([false, false, false]);
    expect(slotsFor(a, true).map((w) => w.enabled)).toEqual([true, false, false]);
    expect(slotsFor(a, true).map((w) => w.name)).toEqual(['Steel pipe', 'Handgun', 'Assault rifle']);
  });

  it('gives the pipe from the story, never from itself', () => {
    expect(owns(newArsenal(), 'pipe', false)).toBe(false);
    expect(owns(newArsenal(), 'pipe', true)).toBe(true);
    expect(owns(newArsenal(), 'handgun', true)).toBe(false);
  });

  it('gives a found firearm its starting load, once', () => {
    const a = collect(newArsenal(), 'handgun');
    expect(a.handgun).toEqual({ owned: true, mag: 12, reserve: 12 });
    expect(a.rifle.owned).toBe(false);
    expect(slotsFor(a, true).map((w) => w.enabled)).toEqual([true, true, false]);
    // Found again: nothing changes, so no weapon or ammunition is duplicated.
    expect(collect(a, 'handgun')).toBe(a);
    const spent = { ...a, handgun: { owned: true, mag: 3, reserve: 0 } };
    expect(collect(spent, 'handgun').handgun).toEqual({ owned: true, mag: 3, reserve: 0 });
    const both = collect(a, 'rifle');
    expect(both.rifle).toEqual({ owned: true, mag: 30, reserve: 30 });
    expect(slotsFor(both, false).map((w) => w.enabled)).toEqual([false, true, true]);
  });

  it('takes its numbers from the config', () => {
    expect(FIREARMS.handgun).toMatchObject({ magazine: 12, spare: 12 });
    expect(FIREARMS.rifle).toMatchObject({ magazine: 30, spare: 30 });
  });
});

describe('a saved arsenal', () => {
  const found = collect(newArsenal(), 'rifle');

  it('is accepted when it is possible', () => {
    expect(validArsenal(newArsenal())).toBe(true);
    expect(validArsenal(found)).toBe(true);
    expect(validArsenal({ ...found, equipped: 'rifle' })).toBe(true);
    expect(validArsenal({ ...found, rifle: { owned: true, mag: 0, reserve: 0 } })).toBe(true);
  });

  it('is refused when it is not', () => {
    const bad = [
      undefined,
      { ...found, rifle: { owned: true, mag: -1, reserve: 0 } },
      { ...found, rifle: { owned: true, mag: 31, reserve: 0 } },
      { ...found, rifle: { owned: true, mag: 1.5, reserve: 0 } },
      { ...found, rifle: { owned: true, mag: 0, reserve: FIREARMS.rifle.carry + 1 } },
      { ...found, rifle: { owned: true, mag: 0, reserve: Number.NaN } },
      { ...found, handgun: { owned: false, mag: 1, reserve: 0 } },
      { ...found, handgun: { owned: false, mag: 0, reserve: 5 } },
      { ...found, equipped: 'handgun' },
      { ...found, equipped: 'sword' },
      { ...found, handgun: undefined },
    ];
    for (const a of bad) expect(validArsenal(a as never), JSON.stringify(a)).toBe(false);
  });

  const save = (patch: object) =>
    JSON.stringify({ version: 1, story: newStory(), checkpoint: { x: 0, z: 0, yaw: 0 }, ...patch });

  it('round-trips through the save, and an older save without one is still good', () => {
    const withIt = parseSave(save({ arsenal: { ...found, equipped: 'rifle' } }));
    expect(withIt?.arsenal).toEqual({ ...found, equipped: 'rifle' });
    const older = parseSave(save({}));
    expect(older).not.toBeNull();
    expect(older?.arsenal).toBeUndefined();
  });

  it('makes the whole save unusable if the arsenal is impossible', () => {
    expect(parseSave(save({ arsenal: { ...found, equipped: 'handgun' } }))).toBeNull();
    expect(parseSave(save({ arsenal: { ...found, rifle: { owned: true, mag: 99, reserve: 0 } } }))).toBeNull();
  });
});
