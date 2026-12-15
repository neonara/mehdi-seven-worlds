import { describe, expect, it } from 'vitest';
import { KICK } from '../../src/core/combat/config';
import { award, newScore, LIMITS } from '../../src/core/combat/score';
import { kick } from '../../src/player/kick';
import type { BlowRecord } from '../../src/levels/level01/watcher/brain';
import { blow, flash, HOLD, lean, newReaction, step } from '../../src/levels/level01/watcher/reaction';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const record = (over: Partial<BlowRecord> = {}): BlowRecord => ({
  n: 1,
  kind: 'stagger',
  heavy: false,
  counter: false,
  damage: 10,
  dx: 0,
  dz: 1,
  ...over,
});

/** The most it is bent in the first second, and when. */
function peak(r: ReturnType<typeof newReaction>) {
  let most = 0;
  let at = 0;
  for (let t = 0; t < 1; t += 1 / 120) {
    step(r, 1 / 120);
    if (Math.abs(lean(r)) > Math.abs(most)) {
      most = lean(r);
      at = t;
    }
  }
  return { most, at };
}

describe('how the Watcher shows a blow', () => {
  it('is not bent or lit before any blow', () => {
    const r = newReaction();
    expect(lean(r)).toBe(0);
    expect(flash(r)).toBe(0);
    expect(step(r, 1 / 60)).toBe(1);
  });

  it('bends back visibly: a light blow by a few degrees, a heavy one by more, a flinch by less', () => {
    const light = newReaction();
    blow(light, record());
    const heavy = newReaction();
    blow(heavy, record({ heavy: true, kind: 'break' }));
    const flinch = newReaction();
    blow(flinch, record({ kind: 'flinch' }));
    const [l, h, f] = [peak(light), peak(heavy), peak(flinch)];
    // At least ~15 degrees at the spine for a light blow, shared along the bones.
    expect(Math.abs(l.most)).toBeGreaterThan(0.2);
    expect(Math.abs(h.most)).toBeGreaterThan(Math.abs(l.most) * 1.4);
    expect(Math.abs(f.most)).toBeLessThan(Math.abs(l.most));
    expect(Math.abs(f.most)).toBeGreaterThan(0.1);
    // It snaps: the peak comes within a tenth of a second of the hit-stop ending.
    expect(l.at).toBeLessThan(0.2);
  });

  it('settles back to standing within a second', () => {
    const r = newReaction();
    blow(r, record({ heavy: true, kind: 'break' }));
    for (let i = 0; i < 90; i++) step(r, 1 / 60);
    expect(lean(r)).toBe(0);
    expect(flash(r)).toBe(0);
  });

  it('holds still for a few frames as the pipe lands, longer for a heavy blow, and the bend waits', () => {
    const r = newReaction();
    blow(r, record());
    expect(r.freeze).toBe(WATCHER.react.freeze.light);
    expect(step(r, 1 / 60)).toBe(HOLD);
    expect(lean(r)).toBe(0);
    let held = 1;
    while (r.freeze > 0) {
      step(r, 1 / 60);
      held++;
    }
    expect(held / 60).toBeGreaterThanOrEqual(WATCHER.react.freeze.light);
    const heavy = newReaction();
    blow(heavy, record({ heavy: true }));
    expect(heavy.freeze).toBeGreaterThan(r.freeze + 1e-9);
    // Barely any hit-stop on a flinch.
    const flinch = newReaction();
    blow(flinch, record({ kind: 'flinch' }));
    expect(flinch.freeze).toBeLessThan(WATCHER.react.freeze.light);
  });

  it('flashes at once and fades inside a fifth of a second', () => {
    const r = newReaction();
    blow(r, record({ heavy: true }));
    expect(flash(r)).toBe(1);
    for (let i = 0; i < 6; i++) step(r, 1 / 60);
    expect(flash(r)).toBeLessThan(1);
    expect(flash(r)).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) step(r, 1 / 60);
    expect(flash(r)).toBe(0);
  });

  it('starts afresh with each blow, so blows close together each show', () => {
    const r = newReaction();
    blow(r, record());
    for (let i = 0; i < 20; i++) step(r, 1 / 60);
    const before = lean(r);
    blow(r, record({ n: 2 }));
    expect(r.age).toBe(0);
    expect(r.freeze).toBeGreaterThan(0);
    expect(flash(r)).toBe(1);
    expect(before).toBeDefined();
  });

  it('bends away from you', () => {
    const r = newReaction();
    blow(r, record({ dx: 0.6, dz: -0.8 }));
    expect([r.dx, r.dz]).toEqual([0.6, -0.8]);
  });
});

describe('the view kick', () => {
  const run = (seconds = 0.55) => {
    const seen: { pitch: number; roll: number }[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) seen.push({ ...kick.step(1 / 60) });
    return seen;
  };

  it('is nothing until a blow, dips on a landed blow and settles', () => {
    kick.clear();
    expect(kick.step(1 / 60)).toEqual({ pitch: 0, roll: 0, yaw: 0, fov: 0 });
    kick.landed('heavy');
    const seen = run();
    const dip = Math.min(...seen.map((s) => s.pitch));
    expect(dip).toBeLessThan(-KICK.landed.heavy.pitch * 0.5);
    expect(dip).toBeGreaterThan(-KICK.landed.heavy.pitch * 1.6);
    expect(seen.at(-1)).toEqual({ pitch: 0, roll: 0, yaw: 0, fov: 0 });
  });

  it('jolts harder when you are hit than when you hit, and tilts alternate ways', () => {
    kick.clear();
    kick.landed('heavy');
    const landed = Math.min(...run().map((s) => s.pitch));
    kick.taken();
    const first = run();
    const taken = Math.min(...first.map((s) => s.pitch));
    expect(taken).toBeLessThan(landed);
    kick.taken();
    const second = run();
    const tilt = (s: { roll: number }[]) => s.reduce((a, b) => (Math.abs(b.roll) > Math.abs(a) ? b.roll : a), 0);
    expect(Math.sign(tilt(first))).toBe(-Math.sign(tilt(second)));
  });

  it('can be cleared at once, as for people who ask for less motion', () => {
    kick.taken();
    kick.clear();
    expect(kick.step(1 / 60)).toEqual({ pitch: 0, roll: 0, yaw: 0, fov: 0 });
  });
});

describe('the bigger kick', () => {
  const run = (seconds = 0.55) => {
    const seen: { pitch: number; roll: number; yaw: number; fov: number }[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) seen.push({ ...kick.step(1 / 60) });
    return seen;
  };

  it('narrows the view and trembles on a heavy blow, more on a break, and none on a light one', () => {
    kick.clear();
    kick.landed('light');
    expect(Math.min(...run().map((s) => s.fov))).toBe(-0);
    kick.landed('heavy');
    const heavy = run();
    expect(Math.min(...heavy.map((s) => s.fov))).toBeLessThan(-0.8);
    expect(Math.max(...heavy.map((s) => Math.abs(s.yaw)))).toBeGreaterThan(0);
    kick.landed('break');
    expect(Math.min(...run().map((s) => s.fov))).toBeLessThan(Math.min(...heavy.map((s) => s.fov)));
    expect(run().at(-1)).toEqual({ pitch: 0, roll: 0, yaw: 0, fov: 0 });
  });

  it('starts a slow beat only on a break or a drive-off, in real seconds, and clears with the kick', () => {
    kick.clear();
    kick.landed('heavy');
    expect(kick.timeScale()).toBe(1);
    kick.landed('break');
    expect(kick.timeScale()).toBe(KICK.slow.break.scale);
    run(KICK.slow.break.seconds + 0.05);
    expect(kick.timeScale()).toBe(1);
    kick.landed('finish');
    expect(kick.timeScale()).toBe(KICK.slow.finish.scale);
    kick.clear();
    expect(kick.timeScale()).toBe(1);
  });
});

describe('driving it off scores', () => {
  it('awards once per drive-off, up to a limit, and never twice for the same one', () => {
    let score = newScore();
    const give = (id: string) => (score = award(score, 'driven', id).score);
    expect(award(score, 'driven', 'a').points).toBe(300);
    give('a');
    expect(award(score, 'driven', 'a').points).toBe(0);
    for (let i = 0; i < 10; i++) give(`n${i}`);
    expect(score.given.filter((g) => g.startsWith('driven:'))).toHaveLength(LIMITS.driven!);
  });
});
