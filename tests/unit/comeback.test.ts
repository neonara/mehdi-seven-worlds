import { beforeEach, describe, expect, it } from 'vitest';
import { useApp } from '../../src/core/appStore';
import { SILENCE } from '../../src/core/dialogue';
import { useArsenal } from '../../src/levels/level01/arsenal';
import { takeFind, useFindOffer } from '../../src/levels/level01/finds';
import { useScore } from '../../src/levels/level01/score';
import { newScore } from '../../src/core/combat/score';
import { buyBazooka } from '../../src/levels/level01/shop';
import { parseSave } from '../../src/levels/level01/story/save';
import { useGame } from '../../src/levels/level01/story/store';
import { bringBack, newStory, ringBell, watcherStage, type StoryState } from '../../src/levels/level01/story/story';
import type { World } from '../../src/levels/level01/watcher/brain';
import { createEncounter, stepEncounter } from '../../src/levels/level01/watcher/encounter';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const world = { navigator: { path: () => null, clear: () => true, setColliders() {} }, colliders: [], bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60 }, lines: { walls: [], cover: [] }, hiding: [] } as unknown as World;
const parts = { items: ['flashlight', 'fuse', 'canister', 'gear'] as StoryState['items'] };
const story = () => useGame.getState().story;
const find = (id: string) => { useFindOffer.setState({ offered: id }); return takeFind(); };

beforeEach(() => {
  useArsenal.getState().load();
  useScore.getState().load({ ...newScore(), total: 600 });
  useApp.setState({ phase: 'playing' });
  useGame.setState({ dialogue: SILENCE, over: null, story: { ...newStory(), ...parts, foesDown: ['watcher'] } });
});

describe('the third weapon', () => {
  it('brings a dead Watcher back, whichever weapon it is, and only the third does', () => {
    useGame.getState().takeWeapon();
    find('handgun');
    expect(watcherStage(story())).toBe('absent');
    find('rifle');
    expect(story()).toMatchObject({ watcherBack: true, foesDown: [] });
    expect(watcherStage(story())).toBe('hunting');
    // Killed again it stays dead: the fourth weapon does not call it, and neither does ammunition.
    useGame.getState().fell('watcher');
    find('rifle-ammo');
    buyBazooka();
    expect(useArsenal.getState().a.bazooka.owned).toBe(true);
    expect(watcherStage(story())).toBe('absent');
  });

  it('counts the bazooka, and the pipe taken last', () => {
    find('handgun');
    buyBazooka();
    expect(story().watcherBack).toBe(false);
    useGame.getState().takeWeapon();
    expect(story().watcherBack).toBe(true);
  });

  it('is saved, and older saves load without it', () => {
    const at = { x: 0, z: 0, yaw: 0 };
    expect(parseSave(JSON.stringify({ version: 1, story: bringBack(story()), checkpoint: at }))?.story.watcherBack).toBe(true);
    const { watcherBack: _, ...old } = newStory();
    expect(parseSave(JSON.stringify({ version: 1, story: old, checkpoint: at }))?.story.watcherBack).toBe(false);
  });

  it('gives way to the bell, but not to one already rung', () => {
    const ready = { ...newStory(), ...parts, items: [...parts.items, 'key' as const], installed: ['fuse', 'canister', 'gear'] as StoryState['installed'], generatorOn: true, churchOpen: true };
    expect(watcherStage(ringBell(bringBack(ready), 1).state)).toBe('repelled');
    expect(watcherStage(bringBack(ringBell(ready, 1).state))).toBe('hunting');
  });
});

describe('its return', () => {
  const body = { x: 0, y: 0, z: 0, yaw: 0, crouch: 0, dash: { left: 0 } };
  const run = (e: ReturnType<typeof createEncounter>, s: StoryState, seconds: number, hit = false) => {
    const out = [];
    for (let i = 0; i < seconds * 60; i++) out.push(...stepEncounter(e, body, s, world, 1 / 60, hit && i === 0 ? [{ kind: 'blast', head: true }] : [], true));
    return out.map((h) => h.kind);
  };
  it('is a new Watcher at full Resolve, sent to where the player is, and it can be killed again', () => {
    const e = createEncounter(7);
    const alive = { ...newStory(), ...parts };
    run(e, alive, WATCHER.grace + 1);
    expect(run(e, alive, 0.1, true)).toContain('killed');
    const dead = { ...alive, foesDown: ['watcher'] };
    run(e, dead, 5);
    expect(e.watcher.present).toBe(false);
    const back = bringBack(dead);
    const seen = run(e, back, WATCHER.back.after + 0.5);
    expect(seen.filter((k) => k === 'back')).toHaveLength(1);
    expect(e.watcher).toMatchObject({ present: true, dead: false, resolve: 100, stage: 'hunting' });
    expect(['investigate', 'chase', 'attack']).toContain(e.watcher.state);
    expect(run(e, back, 0.1, true)).toContain('killed');
    run(e, { ...back, foesDown: ['watcher'] }, 10);
    expect(e.watcher.present).toBe(false);
  });
});
