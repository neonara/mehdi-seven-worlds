/** The freeze power in play: whether it was asked for, and how long until it can be used again. */
import { create } from 'zustand';
import { input } from '../../core/input';
import { useScore } from './score';
import { hasPower } from './watcher/power';

/** Seconds until it is ready again, whole ones, for the HUD. */
export const useFreeze = create<{ wait: number }>(() => ({ wait: 0 }));

let left = 0;
const show = () => {
  const wait = Math.ceil(left);
  if (wait !== useFreeze.getState().wait) useFreeze.setState({ wait });
};

export const powerOwned = () => hasPower(useScore.getState().score.given);

export const freeze = {
  /** Runs the wait down; true when the player has asked for it and it is there to be used. */
  tick(dt: number): boolean {
    left = Math.max(0, left - dt);
    show();
    const asked = input.freeze;
    input.freeze = false;
    return asked && left === 0 && powerOwned();
  },
  spend(seconds: number) {
    left = seconds;
    show();
  },
  reset() {
    left = 0;
    input.freeze = false;
    show();
  },
};
