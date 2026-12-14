/** `window.__director` under ?debug: lets tests and a person look at the village's director and start an event. */
import { body } from '../../../player/body';
import { useGame, playedSeconds } from '../story/store';
import { start, phaseOf } from './director';
import { eventById, EVENT_IDS } from './events';
import { director, fx } from './live';
import { snapshotOf } from './snapshot';
import type { EventId } from './types';

export function directorDebug() {
  const snap = () => {
    const game = useGame.getState();
    return snapshotOf(game.story, playedSeconds(), game.left, false);
  };
  return {
    ids: EVENT_IDS,
    state: () => {
      const s = director();
      const game = useGame.getState();
      return {
        seed: s.seed,
        now: s.now,
        tension: s.tension,
        uneasy: s.uneasy,
        counts: { ...s.counts },
        active: s.active.map((a) => a.id),
        changes: s.changes.map((c) => ({ ...c })),
        lampsUsed: [...s.lampsUsed],
        phase: phaseOf(snap().story, game.left),
        walked: s.walked,
        darkTorch: s.darkTorch,
        player: { x: body.x, z: body.z },
      };
    },
    effects: () => ({ lamps: Object.fromEntries(fx.lamps), window: fx.window, fog: fx.fog, torch: fx.torch, door: fx.door }),
    /** Starts an event now, skipping the rules that choose it. Returns whether it started. */
    force: (id: EventId) => start(director(), snap(), eventById(id), true) !== null,
    /** Forgets the quiet after the last event, so the next may start at once. */
    quiet: () => {
      director().lastEnd = null;
      director().decideAt = 0;
    },
  };
}
