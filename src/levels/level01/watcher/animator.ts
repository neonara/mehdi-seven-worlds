/**
 * Which clip goes with what the Watcher is doing, and the cross-fades between them.
 * Uses three.js's AnimationMixer; loading and drawing the model is the caller's job.
 */
import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type AnimationClip, type Object3D } from 'three';
import type { WatcherState } from './brain';

export type ClipName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'alert'
  | 'investigate'
  | 'attack'
  | 'stunned'
  | 'search'
  | 'return';

/** Matches watcher-clips.json: the speed the feet were animated for, 0 when standing. */
export const CLIPS: Record<ClipName, { loop: boolean; groundSpeed: number; fade: number }> = {
  idle: { loop: true, groundSpeed: 0, fade: 0.4 },
  walk: { loop: true, groundSpeed: 1.3, fade: 0.3 },
  run: { loop: true, groundSpeed: 4.2, fade: 0.2 },
  alert: { loop: false, groundSpeed: 0, fade: 0.12 },
  investigate: { loop: true, groundSpeed: 2.2, fade: 0.3 },
  attack: { loop: false, groundSpeed: 0, fade: 0.1 },
  stunned: { loop: false, groundSpeed: 0, fade: 0.08 },
  search: { loop: true, groundSpeed: 0, fade: 0.35 },
  return: { loop: true, groundSpeed: 1.5, fade: 0.4 },
};

/** `speed` is how fast it is actually moving, so that it never treads on the spot. */
export function clipFor(state: WatcherState, speed: number, retreating = false): ClipName {
  const still = speed < 0.15;
  if (retreating) return still ? 'idle' : 'run';
  switch (state) {
    case 'idle':
      return 'idle';
    case 'patrol':
      return still ? 'idle' : 'walk';
    case 'return':
      return still ? 'idle' : 'return';
    case 'investigate':
      return still ? 'search' : 'investigate';
    case 'search':
      return still ? 'search' : 'investigate';
    case 'chase':
    case 'withdraw':
      return still ? 'idle' : 'run';
    case 'alert':
    case 'attack':
    case 'stunned':
      return state;
  }
}

/** How fast to play a clip so its feet keep pace with the ground. */
export function timeScale(clip: ClipName, speed: number) {
  const { groundSpeed } = CLIPS[clip];
  return groundSpeed ? Math.max(0.6, Math.min(1.4, speed / groundSpeed)) : 1;
}

export function createAnimator(model: Object3D, clips: readonly AnimationClip[]) {
  const mixer = new AnimationMixer(model);
  const actions = new Map<ClipName, AnimationAction>();
  for (const name of Object.keys(CLIPS) as ClipName[]) {
    const clip = clips.find((c) => c.name === name);
    if (!clip) throw new Error(`The Watcher model has no "${name}" animation`);
    const action = mixer.clipAction(clip);
    action.setLoop(CLIPS[name].loop ? LoopRepeat : LoopOnce, Infinity);
    action.clampWhenFinished = true;
    actions.set(name, action);
  }
  let current: ClipName | null = null;

  return {
    get clip() {
      return current;
    },
    /** `again` starts the clip over even if it is the one playing: a second blow while it reels. */
    play(name: ClipName, again = false) {
      if (name === current && !again) return;
      const next = actions.get(name)!;
      next.reset().setEffectiveWeight(1).play();
      if (current && current !== name) next.crossFadeFrom(actions.get(current)!, CLIPS[name].fade, false);
      current = name;
    },
    update(dt: number, speed = CLIPS[current!].groundSpeed) {
      if (current) actions.get(current)!.timeScale = timeScale(current, speed);
      mixer.update(dt);
    },
  };
}
