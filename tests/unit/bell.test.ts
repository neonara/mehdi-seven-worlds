/** Stage M: ringing the bell by holding, the key fragment, the ending, and the scores around them. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useApp } from '../../src/core/appStore';
import { completedWorlds } from '../../src/core/worlds';
import script from '../../src/data/level01.dialogue.json';
import { BELL, newPull, stepPull, type Pull } from '../../src/levels/level01/bell';
import { BOSS } from '../../src/levels/level01/boss.config';
import { BEST_KEY, storyAwards, useScore } from '../../src/levels/level01/score';
import { inEnding, inIntro, readSave, useGame } from '../../src/levels/level01/story/store';
import { COMPONENTS, newStory, ringBell, type StoryState } from '../../src/levels/level01/story/story';
import { POINTS } from '../../src/core/combat/score';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

const DT = 1 / 64;
const hold = (p: Pull, seconds: number, over: Partial<{ held: boolean; aimed: boolean; hits: number }> = {}) => {
  for (let i = 0; i < Math.round(seconds * 64); i++) p = stepPull(p, DT, { held: true, aimed: true, hits: p.hits, ...over });
  return p;
};

describe('pulling the rope', () => {
  it('fills in BELL.seconds of unbroken holding, and no faster', () => {
    expect(hold(newPull(), BELL.seconds / 2).progress).toBeCloseTo(0.5, 5);
    expect(hold(newPull(), BELL.seconds - 0.5).progress).toBeLessThan(1);
    expect(hold(newPull(), BELL.seconds + 0.1).progress).toBe(1);
  });

  it('takes the same game time at any frame rate', () => {
    for (const fps of [20, 60, 144]) {
      let p = newPull();
      for (let i = 0; i < fps * 4; i++) p = stepPull(p, 1 / fps, { held: true, aimed: true, hits: 0 });
      expect(p.progress, `${fps} fps`).toBeCloseTo(4 / BELL.seconds, 5);
    }
  });

  it('needs the button held and the rope in sight', () => {
    expect(hold(newPull(), 3, { held: false }).progress).toBe(0);
    expect(hold(newPull(), 3, { aimed: false }).progress).toBe(0);
    const half = hold(newPull(), 2);
    // Letting go or looking away keeps what was pulled.
    expect(hold(half, 5, { held: false }).progress).toBeCloseTo(half.progress, 9);
    expect(hold(half, 5, { aimed: false }).progress).toBeCloseTo(half.progress, 9);
    expect(hold(half, 5, { held: false }).pulling).toBe(false);
  });

  it('a blow knocks the player off the rope for a moment, and loses nothing', () => {
    const before = hold(newPull(), 3);
    const struck = stepPull(before, DT, { held: true, aimed: true, hits: before.hits + 1 });
    expect(struck.pulling).toBe(false);
    expect(struck.stagger).toBe(BELL.stagger);
    expect(struck.progress).toBe(before.progress);
    // Holding on through the stagger gains nothing...
    const during = hold(struck, BELL.stagger - 0.1);
    expect(during.progress).toBe(before.progress);
    // ...and after it the pull carries on from where it was.
    const after = hold(during, 1);
    expect(after.progress).toBeGreaterThan(before.progress);
    expect(after.pulling).toBe(true);
  });

  it('every new blow restarts the stagger, so being hit again keeps the player off', () => {
    let p = hold(newPull(), 1);
    p = stepPull(p, DT, { held: true, aimed: true, hits: p.hits + 1 });
    p = hold(p, 1);
    p = stepPull(p, DT, { held: true, aimed: true, hits: p.hits + 1 });
    expect(p.stagger).toBe(BELL.stagger);
  });

  it('a resumed run starts the rope where the save left it', () => {
    expect(hold(newPull(0.75, 3), 1).hits).toBe(3);
    expect(newPull(0.75).progress).toBe(0.75);
  });
});

const READY: StoryState = {
  ...newStory(),
  items: ['flashlight', 'key', ...COMPONENTS],
  installed: [...COMPONENTS],
  generatorOn: true,
  churchOpen: true,
  radioHeard: true,
};

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  useApp.getState().setPhase('title');
  useGame.getState().newGame();
  useGame.getState().skipIntro();
  useApp.getState().setPhase('playing');
  expect(inIntro(useGame.getState().dialogue)).toBe(false);
  useGame.setState({ story: READY });
});

describe('the bell in the game', () => {
  it('rings only when the pull reaches the end, keeps the progress in the save, and says so', () => {
    const game = useGame.getState();
    game.setBell(0.4);
    expect(useGame.getState().story.bellProgress).toBe(0.4);
    game.setBell(0.1);
    expect(useGame.getState().story.bellProgress).toBe(0.4);
    expect(useGame.getState().story.bellRung).toBe(false);
    game.checkpoint();
    expect(readSave()?.story.bellProgress).toBe(0.4);

    game.setBell(1);
    const { story, notice, action } = useGame.getState();
    expect(story.bellRung).toBe(true);
    expect(notice?.text).toBe('The bell tolls');
    expect(action?.events).toContain('bell-rung');
    expect(readSave()?.story.bellRung).toBe(true);
  });

  it('pressing the interact button on the rope never rings it', () => {
    useGame.setState({ target: 'bell' });
    useGame.getState().act();
    expect(useGame.getState().story.bellProgress).toBe(0);
    expect(useGame.getState().story.bellRung).toBe(false);
  });

  it('cannot be rung before the church is open or after the run is over', () => {
    useGame.setState({ story: { ...READY, churchOpen: false } });
    useGame.getState().setBell(1);
    expect(useGame.getState().story.bellRung).toBe(false);
    useGame.setState({ story: READY });
    useGame.getState().gameOver('health');
    useGame.getState().setBell(1);
    expect(useGame.getState().story.bellRung).toBe(false);
  });

  it('is worth +200 once, as an objective', () => {
    const before = useScore.getState().score.total;
    useGame.getState().setBell(1);
    useGame.getState().setBell(1);
    expect(useScore.getState().score.total - before).toBe(POINTS.objective);
    expect(POINTS.objective).toBe(200);
  });
});

describe('the key fragment and the ending', () => {
  const rung = () => useGame.setState({ story: ringBell(READY, 1).state });

  it('cannot be taken before the bell, and takes the player to the ending cards after it', () => {
    useGame.setState({ target: 'fragment' });
    useGame.getState().act();
    expect(useGame.getState().story.complete).toBe(false);

    rung();
    useGame.setState({ target: 'fragment' });
    useGame.getState().act();
    const { story, dialogue } = useGame.getState();
    expect(story.complete).toBe(true);
    expect(story.items).toContain('fragment');
    expect(inEnding(dialogue)).toBe(true);
    expect(dialogue.queue.concat(dialogue.current ?? []).filter((id) => id.startsWith('end.'))).toHaveLength(4);
  });

  it('shows the four cards one after the other, then the Ending, after every card has had its time', () => {
    rung();
    useGame.setState({ target: 'fragment' });
    useGame.getState().act();
    const shown: string[] = [];
    let phase = useApp.getState().phase;
    for (let i = 0; i < 64 * 40 && phase === 'playing'; i++) {
      useGame.getState().tick(DT);
      const now = useGame.getState().dialogue.current;
      if (now && shown.at(-1) !== now) shown.push(now);
      phase = useApp.getState().phase;
    }
    expect(shown).toEqual(['end.1', 'end.2', 'end.3', 'end.4']);
    expect(shown.map((id) => (script as Record<string, { text: string }>)[id].text).join(' ')).toBe(
      "She is still alive. Seven worlds separate you. Find the seven fragments, Mehdi. But the Keeper knows you're coming.",
    );
    expect(phase).toBe('complete');
  });

  it('is worth +100 as an item, +500 for the level, and unlocks World 2 for the player', () => {
    rung();
    const before = useScore.getState().score.total;
    expect(completedWorlds()).toEqual([]);
    useGame.setState({ target: 'fragment' });
    useGame.getState().act();
    expect(useScore.getState().score.total - before).toBe(POINTS.item + POINTS.level);
    expect(completedWorlds()).toContain(1);
  });

  it('is not ended by the clock once the fragment is taken', () => {
    rung();
    useGame.setState({ target: 'fragment' });
    useGame.getState().act();
    for (let i = 0; i < 64 * 3; i++) useGame.getState().tick(DT);
    expect(useGame.getState().over).toBeNull();
  });

  it('waits for the monster once there is one (Stage E)', () => {
    BOSS.enabled = true;
    try {
      rung();
      useGame.setState({ target: 'fragment' });
      useGame.getState().act();
      expect(useGame.getState().story.complete).toBe(false);
      useGame.setState({ story: { ...useGame.getState().story, bossDefeated: true } });
      useGame.setState({ target: 'fragment' });
      useGame.getState().act();
      expect(useGame.getState().story.complete).toBe(true);
    } finally {
      BOSS.enabled = false;
    }
  });
});

describe('scores around Stage M', () => {
  it('pays +100 for important finds and +50 for bandages', () => {
    const awards = (patch: Partial<StoryState>) => storyAwards(newStory(), { ...newStory(), ...patch });
    expect(awards({ items: ['fuse'] })).toEqual([['item', 'fuse']]);
    expect(awards({ items: ['canister'] })).toEqual([['item', 'canister']]);
    expect(awards({ supplies: ['supplies-garage'] })).toEqual([['supply', 'supplies-garage']]);
    expect(awards({ weapon: true })).toEqual([['item', 'pipe']]);
    expect(POINTS.item).toBe(100);
    expect(POINTS.supply).toBe(50);
  });

  it('counts the steel pipe when it is picked up, once', () => {
    const before = useScore.getState().score.total;
    useGame.getState().takeWeapon();
    useGame.getState().takeWeapon();
    expect(useScore.getState().score.total - before).toBe(POINTS.item);
  });

  it('updates the best score when a run ends in Game Over, and keeps the highest across runs', () => {
    useScore.getState().add('item', 'flashlight');
    useGame.getState().gameOver('health');
    expect(localStorage.getItem(BEST_KEY)).toBe(String(POINTS.item));

    useGame.getState().newGame();
    expect(useScore.getState().score.total).toBe(0);
    expect(localStorage.getItem(BEST_KEY)).toBe(String(POINTS.item));
    useScore.getState().add('item', 'flashlight');
    useScore.getState().add('objective', 'power');
    useGame.getState().gameOver('time');
    expect(localStorage.getItem(BEST_KEY)).toBe(String(POINTS.item + POINTS.objective));

    // A worse run later does not lower it.
    useGame.getState().newGame();
    useGame.getState().gameOver('health');
    expect(localStorage.getItem(BEST_KEY)).toBe(String(POINTS.item + POINTS.objective));
  });
});

describe('world progression', () => {
  it('unlocks the next world only when the one before it is complete', async () => {
    const { isUnlocked } = await import('../../src/core/worlds');
    expect(isUnlocked(1, [])).toBe(true);
    expect(isUnlocked(2, [])).toBe(false);
    expect(isUnlocked(2, [1])).toBe(true);
    expect(isUnlocked(3, [1])).toBe(false);
  });
});
