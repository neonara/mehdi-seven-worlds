import { describe, expect, it } from 'vitest';
import { isMapKey } from '../../src/player/shortcuts';

describe('the map key', () => {
  it('is M on a QWERTY keyboard, as before', () => {
    expect(isMapKey({ key: 'm', code: 'KeyM' })).toBe(true);
    expect(isMapKey({ key: 'M', code: 'KeyM' })).toBe(true); // Shift or Caps Lock
  });
  it('is the letter M on an AZERTY keyboard, where it sits beside L and reports Semicolon', () => {
    expect(isMapKey({ key: 'm', code: 'Semicolon' })).toBe(true);
    expect(isMapKey({ key: 'M', code: 'Semicolon' })).toBe(true);
  });
  it('still answers to the QWERTY position of M, which AZERTY labels with a comma', () => {
    expect(isMapKey({ key: ',', code: 'KeyM' })).toBe(true);
  });
  it('is not any other key, including the QWERTY semicolon', () => {
    expect(isMapKey({ key: ';', code: 'Semicolon' })).toBe(false);
    expect(isMapKey({ key: 'n', code: 'KeyN' })).toBe(false);
    expect(isMapKey({ key: 'j', code: 'KeyJ' })).toBe(false);
    expect(isMapKey({ key: 'Escape', code: 'Escape' })).toBe(false);
    expect(isMapKey({ key: 'Dead', code: 'KeyA' })).toBe(false);
  });
});
