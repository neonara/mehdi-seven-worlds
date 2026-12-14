/**
 * The one way anything hurts the player. The practice strikes use it now; the
 * Watcher will use the same call.
 */
import { useApp } from '../../core/appStore';
import type { Blow } from '../../core/combat/vitals';
import { resetInput } from '../../core/input';
import { useVitals } from '../../player/vitals';
import { useScore } from './score';
import { useGame } from './story/store';

/** `attack` names this one swing, so a dodge of it scores once. */
export function strikePlayer(damage: number, attack: string): Blow {
  if (useApp.getState().phase !== 'playing') return 'ignored';
  const blow = useVitals.getState().strike(damage);
  if (blow === 'dodged') useScore.getState().add('dodge', attack);
  if (blow === 'killed') {
    resetInput();
    // Saved at once, so leaving the page now resumes there too.
    useGame.getState().fall();
    useApp.getState().setPhase('dead');
  }
  return blow;
}
