/**
 * The one director a running game has, and the numbers the renderer and the
 * mixer read from it. This module does not know about the scene or the stores
 * the game keeps its story in, so the save code can use it without a cycle.
 */
import { create } from 'zustand';
import { newDirector, step, takeSteps, type StepResult } from './director';
import { effectsAt, NO_EFFECTS, type Effects } from './effects';
import { fromSave, toSave, type DirectorSave } from './save';
import type { Change, DirectorState, FollowStep, Snapshot } from './types';

/** The room changes, as a store because drawing the props again is a React matter. */
export const useChanges = create<{ changes: Change[] }>(() => ({ changes: [] }));

let live: DirectorState = newDirector();
/** What the world should look like this frame, filled in by `tickLive`. Read it; do not keep it. */
export const fx: Effects = NO_EFFECTS();

/** The director for tests and debugging. */
export const director = () => live;

/** A new run: a new seed, nothing remembered. */
export function startLive(seed?: number) {
  live = newDirector(seed);
  useChanges.setState({ changes: [] });
}

/** A run carrying on: the saved director, or a fresh one for a save from before there was any. */
export function resumeLive(save?: DirectorSave) {
  live = save ? fromSave(save) : newDirector();
  useChanges.setState({ changes: live.changes.map((c) => ({ ...c })) });
}

export const liveSave = () => toSave(live);

export function tickLive(snap: Snapshot, dt: number): StepResult {
  const result = step(live, snap, dt);
  effectsAt(live, live.now, fx);
  if (useChanges.getState().changes.length !== live.changes.length) {
    useChanges.setState({ changes: live.changes.map((c) => ({ ...c })) });
  }
  return result;
}

export const takeLiveSteps = (): FollowStep[] => (live.steps.length ? takeSteps(live) : []);
