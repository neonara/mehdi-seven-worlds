import { describe, expect, it } from 'vitest';
import { useGame } from '../../src/levels/level01/story/store';

const next = () => useGame.getState().dialogue.current ?? useGame.getState().dialogue.queue[0];

describe("the game's title card, after the opening film has shown the title", () => {
  it('is left out before the first tick, and the rest of the opening stays in order', () => {
    useGame.getState().newGame();
    expect(next()).toBe('card.game');
    const rest = useGame.getState().dialogue.queue.filter((id) => id !== 'card.game');
    useGame.getState().dropTitle();
    expect(next()).toBe('card.world');
    expect(useGame.getState().dialogue.queue).toEqual(rest);
  });

  it('changes nothing once the opening has moved on', () => {
    useGame.getState().newGame();
    useGame.getState().skipIntro();
    const before = useGame.getState().dialogue;
    useGame.getState().dropTitle();
    expect(useGame.getState().dialogue).toBe(before);
  });

  it('is there for a new game that did not come from the film', () => {
    useGame.getState().newGame();
    expect(next()).toBe('card.game');
  });
});
