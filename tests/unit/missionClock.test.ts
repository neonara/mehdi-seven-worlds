import { describe, expect, it } from 'vitest';
import {
  clockText,
  MISSION,
  secondsLeft,
  shownSeconds,
  timeUp,
  urgency,
  warningsPassed,
  warningText,
} from '../../src/core/missionClock';
import { simulate } from '../../src/core/clock';

describe('the mission clock', () => {
  it('is ten minutes of play', () => {
    expect(MISSION.seconds).toBe(600);
    expect(clockText(shownSeconds(0))).toBe('10:00');
    expect(MISSION.warnings).toEqual([300, 120, 60, 30]);
  });

  it('counts down, rounds up, and shows 0:00 only when time is up', () => {
    expect(clockText(shownSeconds(0.2))).toBe('10:00');
    expect(clockText(shownSeconds(1))).toBe('9:59');
    expect(clockText(shownSeconds(599.5))).toBe('0:01');
    expect(timeUp(599.99)).toBe(false);
    expect(clockText(shownSeconds(600))).toBe('0:00');
    expect(timeUp(600)).toBe(true);
    expect(secondsLeft(700)).toBe(0);
    expect(secondsLeft(-5)).toBe(600);
  });

  it('warns once at each of 5:00, 2:00, 1:00 and 0:30', () => {
    const seen: number[] = [];
    let before = shownSeconds(0);
    for (let played = 0; played <= 600; played += 0.25) {
      const after = shownSeconds(played);
      seen.push(...warningsPassed(before, after));
      before = after;
    }
    expect(seen).toEqual([300, 120, 60, 30]);
  });

  it('does not warn again for a state it has already passed', () => {
    expect(warningsPassed(250, 249)).toEqual([]);
    expect(warningsPassed(301, 300)).toEqual([300]);
    expect(warningsPassed(301, 100)).toEqual([300, 120]);
  });

  it('gets more urgent step by step', () => {
    expect([601, 301, 300, 121, 120, 61, 60, 30, 1].map((s) => urgency(s))).toEqual([
      'calm', 'calm', 'low', 'low', 'high', 'high', 'critical', 'critical', 'critical',
    ]);
  });

  it('words its warnings', () => {
    expect(warningText(300)).toBe('5 minutes left');
    expect(warningText(120)).toBe('2 minutes left');
    expect(warningText(60)).toBe('1 minute left');
    expect(warningText(30)).toBe('30 seconds left');
  });

  it('simulated steps add up to the same time at any frame rate', () => {
    const minute = (fps: number) => {
      let played = 0;
      for (let frame = 0; frame < fps * 60; frame++) simulate(1 / fps, (dt) => (played += dt));
      return played;
    };
    for (const fps of [20, 30, 60, 144]) expect(minute(fps)).toBeCloseTo(60, 3);
  });

  it('drops a long stall instead of spending it, as the rest of the game does', () => {
    let played = 0;
    simulate(30, (dt) => (played += dt));
    expect(played).toBeLessThanOrEqual(0.26);
  });
});
