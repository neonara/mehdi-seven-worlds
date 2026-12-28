/** World 2 Stage 1: the world list, World select labels, and the campaign record (carry-over, fragments, score). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useApp } from '../../src/core/appStore';
import {
  arsenalFrom,
  bestKey,
  CAMPAIGN_KEY,
  campaignScore,
  carryCap,
  carryFrom,
  carryInto,
  fragments,
  parseCampaign,
  recordCarry,
  validCarry,
  worldBest,
} from '../../src/core/campaign';
import { newArsenal } from '../../src/core/combat/arsenal';
import { FIREARMS } from '../../src/core/combat/config';
import { completedWorlds, worldLabel, WORLDS, worldOf } from '../../src/core/worlds';
import { useArsenal } from '../../src/levels/level01/arsenal';
import { BEST_KEY } from '../../src/levels/level01/score';
import { useGame } from '../../src/levels/level01/story/store';
import { COMPONENTS, ringBell, type StoryState } from '../../src/levels/level01/story/story';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));

describe('the world list', () => {
  it('has seven worlds: World 1 playable, World 2 being built, World 3 playable, the rest planned and unnamed', () => {
    expect(WORLDS.map((w) => w.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(worldOf(1)).toMatchObject({ name: 'Forgotten Village', status: 'playable' });
    expect(worldOf(2)).toMatchObject({ name: 'The Drowned Lighthouse', status: 'building' });
    expect(worldOf(3)).toMatchObject({ name: 'The Night Ward', status: 'playable' });
    for (const n of [4, 5, 6, 7]) expect(worldOf(n)).toMatchObject({ name: null, status: 'planned' });
  });

  it('never shows a locked world its name, and only opens what can be entered', () => {
    const w2 = worldOf(2)!;
    expect(worldLabel(w2, [])).toEqual({ name: 'Locked', note: null, open: false });
    expect(worldLabel(w2, [1])).toEqual({ name: 'The Drowned Lighthouse', note: 'Being built', open: true });
    expect(worldLabel(worldOf(1)!, [])).toEqual({ name: 'Forgotten Village', note: null, open: true });
    expect(worldLabel(worldOf(3)!, [1])).toEqual({ name: 'Locked', note: null, open: false });
    expect(worldLabel(worldOf(3)!, [1, 2])).toEqual({ name: 'The Night Ward', note: null, open: true });
    expect(worldLabel(worldOf(4)!, [1, 2])).toEqual({ name: 'Locked', note: null, open: false });
    expect(worldLabel(worldOf(4)!, [1, 2, 3])).toEqual({ name: 'Unlocked', note: 'Not built yet', open: false });
  });
});

describe('carry-over (D4)', () => {
  it('carries nothing but the pipe flag when no gun was found', () => {
    expect(carryFrom(true, newArsenal())).toEqual({ pipe: true, handgun: null, rifle: null });
    expect(carryFrom(false, newArsenal())).toEqual({ pipe: false, handgun: null, rifle: null });
  });

  it('caps each gun at one magazine and the starting spare', () => {
    const a = newArsenal();
    a.handgun = { owned: true, mag: 7, reserve: FIREARMS.handgun.carry };
    a.rifle = { owned: true, mag: FIREARMS.rifle.magazine, reserve: 4 };
    expect(carryFrom(true, a)).toEqual({
      pipe: true,
      handgun: { mag: 7, reserve: FIREARMS.handgun.spare },
      rifle: { mag: FIREARMS.rifle.magazine, reserve: 4 },
    });
    expect(carryCap('handgun')).toEqual({ mag: 12, reserve: 12 });
    expect(carryCap('rifle')).toEqual({ mag: 30, reserve: 30 });
  });

  it('turns a carry back into a starting arsenal, pipe in hand, nothing marked as taken', () => {
    const a = arsenalFrom({ pipe: true, handgun: { mag: 5, reserve: 12 }, rifle: null });
    expect(a.handgun).toEqual({ owned: true, mag: 5, reserve: 12 });
    expect(a.rifle.owned).toBe(false);
    expect(a.equipped).toBe('pipe');
    expect(a.taken).toEqual([]);
    expect(arsenalFrom(null)).toEqual(newArsenal());
  });

  it('rejects carries that could not have come from a real run', () => {
    expect(validCarry({ pipe: true, handgun: null, rifle: null })).toBe(true);
    expect(validCarry({ pipe: true, handgun: { mag: 13, reserve: 0 }, rifle: null })).toBe(false);
    expect(validCarry({ pipe: true, handgun: { mag: -1, reserve: 0 }, rifle: null })).toBe(false);
    expect(validCarry({ pipe: true, handgun: { mag: 1.5, reserve: 0 }, rifle: null })).toBe(false);
    expect(validCarry({ pipe: 'yes', handgun: null, rifle: null })).toBe(false);
    expect(validCarry(null)).toBe(false);
  });

  it('stores what each finished world hands on, and drops anything malformed', () => {
    expect(carryInto(1)).toBeNull();
    expect(carryInto(2)).toBeNull();
    recordCarry(1, { pipe: true, handgun: null, rifle: null });
    expect(carryInto(2)).toEqual({ pipe: true, handgun: null, rifle: null });
    // The latest finish counts.
    recordCarry(1, { pipe: true, handgun: { mag: 12, reserve: 3 }, rifle: null });
    expect(carryInto(2)?.handgun).toEqual({ mag: 12, reserve: 3 });

    localStorage.setItem(CAMPAIGN_KEY, '{not json');
    expect(carryInto(2)).toBeNull();
    const raw = JSON.stringify({
      version: 1,
      carry: { 1: { pipe: true, handgun: { mag: 99, reserve: 0 }, rifle: null }, 9: { pipe: true, handgun: null, rifle: null } },
    });
    expect(parseCampaign(raw).carry).toEqual({});
    expect(parseCampaign(JSON.stringify({ version: 2, carry: {} })).carry).toEqual({});
  });
});

describe('fragments and campaign score', () => {
  it('counts one fragment per distinct finished world', () => {
    expect(fragments([])).toBe(0);
    expect(fragments([1])).toBe(1);
    expect(fragments([1, 1, 2, 9, -1])).toBe(2);
  });

  it("keeps World 1's best under the same key as the level's own score store", () => {
    expect(bestKey(1)).toBe(BEST_KEY);
    expect(bestKey(2)).toBe('mehdi.level02.best');
  });

  it('sums the best score of every world and ignores rubbish', () => {
    expect(campaignScore()).toBe(0);
    localStorage.setItem(bestKey(1), '2100');
    localStorage.setItem(bestKey(2), 'NaN');
    localStorage.setItem(bestKey(3), '-5');
    expect(worldBest(1)).toBe(2100);
    expect(worldBest(2)).toBe(0);
    expect(campaignScore()).toBe(2100);
  });
});

describe('finishing World 1', () => {
  const READY: StoryState = {
    ...useGame.getState().story,
    items: ['flashlight', 'key', ...COMPONENTS],
    installed: [...COMPONENTS],
    generatorOn: true,
    churchOpen: true,
    radioHeard: true,
    weapon: true,
  };

  it('completes the world and records what World 2 starts with, guns capped', () => {
    useApp.getState().setPhase('title');
    useGame.getState().newGame();
    useGame.getState().skipIntro();
    useApp.getState().setPhase('playing');
    const a = newArsenal();
    a.handgun = { owned: true, mag: 9, reserve: 30 };
    useArsenal.getState().load(a);
    useGame.setState({ story: ringBell(READY, 1).state, target: 'fragment' });
    useGame.getState().act();
    expect(useGame.getState().story.complete).toBe(true);
    expect(completedWorlds()).toContain(1);
    expect(carryInto(2)).toEqual({ pipe: true, handgun: { mag: 9, reserve: 12 }, rifle: null });
  });

  it('records nothing before the fragment is taken', () => {
    useGame.getState().newGame();
    useGame.getState().skipIntro();
    useGame.setState({ story: READY });
    expect(carryInto(2)).toBeNull();
  });
});
