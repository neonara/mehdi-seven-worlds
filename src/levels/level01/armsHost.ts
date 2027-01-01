/** What the arms need to know of the world they are in. World 1 is the default; another world passes its own to ArmsView. */
import type { Collider, Vec2 } from '../../core/collision';
import type { ArmsAction } from '../../player/arms/animator';
import { armsActionFor } from './armsActions';
import { fx } from './director/live';
import { handling } from './handling';
import { wallsFor } from './level01.colliders';
import { inIntro, useGame } from './story/store';
import { watcherBody } from './watcher/encounter';

export interface ArmsHost {
  /** Put away: title cards, the ending. */
  hidden: () => boolean;
  hasPipe: () => boolean;
  hasTorch: () => boolean;
  torchOn: () => boolean;
  /** 0 to 1: a torch that stutters. */
  torchPower: () => number;
  walls: () => readonly Extract<Collider, { kind: 'box' }>[];
  /** Something alive close in front, which the beam must start short of. */
  close: () => Vec2 | null;
  /** Calls `play` for what the hands should be seen doing. Returns the function that stops it. */
  watch: (play: (action: ArmsAction) => void) => () => void;
}

export const villageHost: ArmsHost = {
  hidden: () => inIntro(useGame.getState().dialogue) || useGame.getState().story.complete,
  hasPipe: () => useGame.getState().story.weapon,
  hasTorch: () => useGame.getState().story.items.includes('flashlight'),
  torchOn: () => useGame.getState().story.flashlightOn,
  torchPower: () => fx.torch,
  walls: () => wallsFor({ churchOpen: useGame.getState().story.churchOpen }),
  close: () => (watcherBody.radius > 0 ? watcherBody : null),
  watch: (play) =>
    useGame.subscribe(({ action, story, run }, before) => {
      // What a hand takes hold of is not mimed: it is done (pickupHands.ts).
      if (action && action !== before.action && !handling.current) play(armsActionFor(action));
      // Reaching for it, not loading a game that already has it.
      if (story.weapon && !before.story.weapon && run === before.run && !handling.current) play('pipe-pickup');
    }),
};
