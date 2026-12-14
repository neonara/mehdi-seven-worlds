/** The run as the store keeps it: the countdown, Game Over, and what survives quitting. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useApp } from '../../src/core/appStore';
import { MISSION } from '../../src/core/missionClock';
import { CLOCK_KEY, readSave, useGame } from '../../src/levels/level01/story/store';
import { SAVE_KEY } from '../../src/levels/level01/story/save';
import { inIntro } from '../../src/levels/level01/story/store';
import { useScore } from '../../src/levels/level01/score';
import { useVitals } from '../../src/player/vitals';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

/** Plays `seconds` of the mission at 64 frames a second (a power of two, so the sums are exact). */
function play(seconds: number) {
  for (let i = 0; i < Math.round(seconds * 64); i++) useGame.getState().tick(1 / 64);
}

/** A new game with the opening already skipped, as the player would be. */
function start() {
  useGame.getState().newGame();
  useGame.getState().skipIntro();
  useApp.getState().setPhase('playing');
  expect(inIntro(useGame.getState().dialogue)).toBe(false);
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  useApp.getState().setPhase('title');
  start();
});

describe('the countdown in play', () => {
  it('starts at 10:00 and does not run during the opening', () => {
    useGame.getState().newGame();
    useApp.getState().setPhase('playing');
    play(5);
    expect(useGame.getState().left).toBe(MISSION.seconds);
    useGame.getState().skipIntro();
    play(5);
    expect(useGame.getState().left).toBe(MISSION.seconds - 5);
  });

  it('counts game time, not frames', () => {
    for (const fps of [16, 32, 64, 128]) {
      start();
      for (let i = 0; i < fps * 12; i++) useGame.getState().tick(1 / fps);
      expect(useGame.getState().left, `${fps} fps`).toBe(MISSION.seconds - 12);
    }
  });

  it('raises each warning once, and again only for the next', () => {
    const seen: number[] = [];
    useGame.subscribe((s, p) => s.warning !== p.warning && s.warning && seen.push(s.warning.left));
    play(MISSION.seconds - 29);
    expect(seen).toEqual([300, 120, 60, 30]);
  });

  it('ends the run when time is up: no more save, phase over, retry starts fresh', () => {
    useGame.getState().act();
    play(MISSION.seconds - 1);
    expect(useApp.getState().phase).toBe('playing');
    play(1.1);
    expect(useApp.getState().phase).toBe('over');
    expect(useGame.getState().over).toEqual({ cause: 'time' });
    expect(readSave()).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    expect(localStorage.getItem(CLOCK_KEY)).toBeNull();
    // Nothing behind the screen brings the run back.
    useGame.getState().checkpoint();
    useGame.getState().spotted();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();

    useGame.getState().newGame();
    expect(useGame.getState().over).toBeNull();
    expect(useGame.getState().left).toBe(MISSION.seconds);
    expect(useScore.getState().score.total).toBe(0);
  });

  it('ends the run when health is gone, and keeps the best score', () => {
    localStorage.setItem('mehdi.level01.best', '900');
    useScore.getState().add('item', 'flashlight');
    useGame.getState().gameOver('health');
    expect(useApp.getState().phase).toBe('over');
    expect(useGame.getState().over).toEqual({ cause: 'health' });
    expect(localStorage.getItem('mehdi.level01.best')).toBe('900');
    expect(readSave()).toBeNull();
    // A second ending changes nothing.
    useGame.getState().gameOver('time');
    expect(useGame.getState().over).toEqual({ cause: 'health' });
  });

  it('refuses a bandage once the run is over', () => {
    useVitals.getState().reset(40);
    useGame.getState().gameOver('time');
    useGame.getState().heal();
    expect(useVitals.getState().v.health).toBe(40);
  });
});

describe('quitting does not buy time', () => {
  it('Continue gives back the seconds played since the last save', () => {
    useGame.getState().checkpoint();
    play(90);
    // The tab closes here: the save is 90 s old, the clock record is not.
    const save = readSave()!;
    expect(save.story.playSeconds).toBe(0);
    useGame.getState().resume(save);
    expect(useGame.getState().left).toBe(MISSION.seconds - 90);
  });

  it('a save older than its clock cannot be used to turn the clock back', () => {
    play(200);
    useGame.getState().checkpoint();
    const old = readSave()!;
    play(100);
    useGame.getState().resume(old);
    expect(useGame.getState().left).toBe(MISSION.seconds - 300);
  });

  it('a New Game is the only thing that resets it', () => {
    play(100);
    useGame.getState().newGame();
    expect(useGame.getState().left).toBe(MISSION.seconds);
    expect(localStorage.getItem(CLOCK_KEY)).toBe('0');
  });

  it('a saved run whose time has gone cannot be continued', () => {
    play(10);
    useGame.getState().checkpoint();
    localStorage.setItem(CLOCK_KEY, String(MISSION.seconds + 5));
    expect(readSave()).toBeNull();
  });

  it('survives an unreadable clock record', () => {
    play(10);
    useGame.getState().checkpoint();
    localStorage.setItem(CLOCK_KEY, 'garbage');
    expect(readSave()?.story.playSeconds).toBe(10);
  });
});
