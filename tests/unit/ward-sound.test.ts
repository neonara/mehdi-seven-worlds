import { describe, expect, it } from 'vitest';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { SOUNDS } from '../../src/levels/level01/audio/sounds';
import { WARD_ONLY, WARD_SOUNDS } from '../../src/levels/level03/audio/approved';
import { musicFor } from '../../src/levels/level03/audio/score';

describe('World 3 sound', () => {
  it('adds only what was asked for, only here, and every one is a real recording', () => {
    expect(WARD_ONLY).toHaveLength(17);
    for (const id of WARD_ONLY) {
      expect(APPROVED_SOUNDS.has(id), id).toBe(false);
      expect(SOUNDS[id].files.length, id).toBeGreaterThan(0);
    }
    for (const id of ['amb.wind', 'church.bell', 'radio.static', 'player.heartbeat']) expect(WARD_SOUNDS.has(id), id).toBe(false);
  });
  it('keeps the music silent until she walks, and lets the most urgent have it', () => {
    const calm = { ended: false, fighting: false, hunted: false, prowling: false };
    expect(musicFor(calm)).toBeNull();
    expect(musicFor({ ...calm, prowling: true })?.id).toBe('music.suspense');
    expect(musicFor({ ...calm, prowling: true, hunted: true })?.id).toBe('music.chase');
    expect(musicFor({ ...calm, prowling: true, fighting: true })?.id).toBe('music.chase');
    expect(musicFor({ ended: true, fighting: true, hunted: true, prowling: true })?.id).toBe('music.ending');
  });
});
