import { readFileSync } from 'node:fs';
import { AnimationClip, NumberKeyframeTrack, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { clipFor, CLIPS, createAnimator, timeScale, type ClipName } from '../../src/levels/level01/watcher/animator';
import type { WatcherState } from '../../src/levels/level01/watcher/brain';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const clips = (Object.keys(CLIPS) as ClipName[]).map(
  (name) => new AnimationClip(name, 1, [new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])]),
);

describe('which animation plays', () => {
  it('has one for every state, moving or still', () => {
    const states: WatcherState[] = ['idle', 'patrol', 'alert', 'investigate', 'search', 'chase', 'attack', 'stunned', 'withdraw', 'return'];
    for (const state of states) for (const speed of [0, 2]) expect(CLIPS[clipFor(state, speed)]).toBeDefined();
    expect(clipFor('patrol', 0)).toBe('idle');
    expect(clipFor('search', 0)).toBe('search');
    expect(clipFor('return', 3.4, true)).toBe('run');
    expect(clipFor('withdraw', 3.4)).toBe('run');
    expect(clipFor('withdraw', 0)).toBe('idle');
  });

  it('keeps the feet in step with each speed it moves at', () => {
    const { speed } = WATCHER;
    expect(timeScale(clipFor('patrol', speed.patrol), speed.patrol)).toBe(1);
    expect(timeScale(clipFor('investigate', speed.investigate), speed.investigate)).toBe(1);
    expect(timeScale(clipFor('chase', speed.chase), speed.chase)).toBe(1);
    expect(timeScale(clipFor('return', speed.return), speed.return)).toBe(1);
    expect(timeScale('run', speed.retreat)).toBeCloseTo(speed.retreat / 4.2);
  });

  it('lands the strike when the behaviour does', () => {
    // The clip's hands come down between 0.77 and 0.92 seconds.
    expect(WATCHER.attack.windup).toBeGreaterThanOrEqual(0.77);
    expect(WATCHER.attack.windup).toBeLessThanOrEqual(0.92);
  });

  it('cross-fades from one clip to the next', () => {
    const model = new Object3D();
    const animator = createAnimator(model, clips);
    animator.play('idle');
    animator.update(0.5);
    animator.play('run');
    animator.update(CLIPS.run.fade / 2);
    expect(animator.clip).toBe('run');
    animator.update(1);
  });

  it('refuses a model that is missing a clip', () => {
    expect(() => createAnimator(new Object3D(), clips.slice(1))).toThrow(/no "idle"/);
  });

  it('matches what the model was built with', () => {
    let built: Record<string, { loop: boolean; groundSpeed: number }>;
    try {
      built = JSON.parse(readFileSync('game_media/trials/watcher/watcher-clips.json', 'utf8'));
    } catch {
      return; // Source art is kept outside git; nothing to compare with.
    }
    for (const [name, { loop, groundSpeed }] of Object.entries(CLIPS)) {
      expect({ loop: built[name].loop, groundSpeed: built[name].groundSpeed }).toEqual({ loop, groundSpeed });
    }
  });
});
