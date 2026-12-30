import { describe, expect, it } from 'vitest';
import { MELEE } from '../../src/core/combat/config';
import { inSwing, landBlow, newMelee, stepMelee, type Melee, type SwingKind } from '../../src/core/combat/melee';
import { newVitals, spend } from '../../src/core/combat/vitals';
import { createArmsAnimator, type ArmsInput } from '../../src/player/arms/animator';

const DT = 1 / 60;

/** Presses at the given times and says when swings began and landed. */
function swings(presses: Record<number, SwingKind>, seconds: number, afford = true, meets = true) {
  let melee: Melee = newMelee();
  const started: [number, SwingKind][] = [];
  const landed: [number, SwingKind][] = [];
  for (let frame = 0; frame < seconds / DT; frame++) {
    const out = stepMelee(melee, DT, presses[frame] ?? null, () => afford);
    melee = out.melee;
    if (out.started) started.push([frame * DT, out.started]);
    if (out.contact) {
      landed.push([frame * DT, out.contact]);
      // The swing met something, so it is not asked about again.
      if (meets) melee = landBlow(melee);
    }
  }
  return { started, landed };
}

describe('a swing of the pipe', () => {
  it('lands once, when the clip shows it landing', () => {
    for (const kind of ['light', 'heavy'] as const) {
      const { landed } = swings({ 0: kind }, 2);
      expect(landed).toHaveLength(1);
      expect(landed[0][0]).toBeCloseTo(MELEE[kind].contact, 1);
    }
  });

  it('is asked about for a short window after its mark when it has met nothing, and then no more', () => {
    for (const kind of ['light', 'heavy'] as const) {
      const { landed } = swings({ 0: kind }, 2, true, false);
      const frames = Math.round(MELEE.window / DT);
      // The mark's own frame, and each frame to the end of the window.
      expect(landed.length).toBeGreaterThanOrEqual(frames);
      expect(landed.length).toBeLessThanOrEqual(frames + 2);
      expect(landed[0][0]).toBeCloseTo(MELEE[kind].contact, 1);
      expect(landed.at(-1)![0] - landed[0][0]).toBeLessThanOrEqual(MELEE.window + DT);
    }
  });

  it('is asked about once if it meets something at its mark', () => {
    expect(swings({ 0: 'light' }, 2, true, true).landed).toHaveLength(1);
  });

  it('is asked about once even when one slow frame passes over the whole window', () => {
    for (const kind of ['light', 'heavy'] as const) {
      const { contact: mark } = MELEE[kind];
      let melee = stepMelee(newMelee(), DT, kind, () => true).melee;
      melee = stepMelee(melee, mark - 0.01, null, () => true).melee;
      const slow = stepMelee(melee, MELEE.window + 0.1, null, () => true);
      expect(slow.contact).toBe(kind);
      // Met nothing: the window is over, so it is not asked about again.
      expect(stepMelee(slow.melee, DT, null, () => true).contact).toBeNull();
    }
  });

  it('is not restarted by clicking again, except near its end', () => {
    expect(swings({ 0: 'light', 5: 'light' }, 2).started).toHaveLength(1);
    const late = Math.round((MELEE.light.seconds - MELEE.buffer / 2) / DT);
    const { started } = swings({ 0: 'light', [late]: 'heavy' }, 2);
    expect(started.map(([, kind]) => kind)).toEqual(['light', 'heavy']);
    expect(started[1][0]).toBeGreaterThanOrEqual(MELEE.light.seconds - DT);
  });

  it('does not begin without the strength for it', () => {
    expect(swings({ 0: 'light' }, 1, false)).toEqual({ started: [], landed: [] });
    expect(spend({ ...newVitals(), stamina: 5 }, MELEE.light.stamina)).toBeNull();
    expect(spend(newVitals(), MELEE.heavy.stamina)!.stamina).toBe(100 - MELEE.heavy.stamina);
  });

  it('reaches ahead, not behind or far off', () => {
    const from = { x: 0, z: 0, yaw: 0 };
    expect(inSwing(from, { x: 0, z: -1.8 }, 'light')).toBe(true);
    expect(inSwing(from, { x: 0, z: -2.2 }, 'light')).toBe(false);
    expect(inSwing(from, { x: 0, z: 1.2 }, 'light')).toBe(false);
    // The sweep is wider than the chop.
    expect(inSwing(from, { x: 0.9, z: -1.2 }, 'light')).toBe(true);
    expect(inSwing(from, { x: 0.9, z: -1.2 }, 'heavy')).toBe(false);
  });

  it('counts a body by its near edge and its width, not only its centre', () => {
    const from = { x: 0, z: 0, yaw: 0 };
    // Centre 2.4 m away: out of reach as a point, in reach as a 0.45 m body.
    expect(inSwing(from, { x: 0, z: -2.4 }, 'light')).toBe(false);
    expect(inSwing(from, { x: 0, z: -2.4 }, 'light', 0.45)).toBe(true);
    expect(inSwing(from, { x: 0, z: -2.5 }, 'light', 0.45)).toBe(false);
    // Centre just outside the heavy's 30 degrees, its side inside them.
    const side = { x: Math.sin(0.62) * 1.5, z: -Math.cos(0.62) * 1.5 };
    expect(inSwing(from, side, 'heavy')).toBe(false);
    expect(inSwing(from, side, 'heavy', 0.45)).toBe(true);
    // Standing inside it.
    expect(inSwing(from, { x: 0, z: 0.2 }, 'light', 0.45)).toBe(true);
  });
});

describe('the arm that holds it', () => {
  const still: ArmsInput = {
    moving: false, running: false, phase: 0, footfall: false, grounded: true, crouched: false, torchOn: true, pipe: true,
  };
  const top = (layers: { clip: string; weight: number }[]) => [...layers].sort((a, b) => b.weight - a.weight)[0].clip;

  it('carries the pipe on the left and leaves the torch on the right', () => {
    const arms = createArmsAnimator();
    const frame = arms.update(still, DT);
    expect([top(frame.left), top(frame.right), frame.pipe, frame.torch]).toEqual(['pipe_idle', 'torch', true, true]);
    arms.play('pipe-heavy');
    let now = frame;
    for (let i = 0; i < 20; i++) now = arms.update(still, DT);
    expect([top(now.left), top(now.right)]).toEqual(['pipe_heavy', 'torch']);
  });

  it('puts the pipe away while that hand is needed', () => {
    const arms = createArmsAnimator();
    arms.update(still, DT);
    arms.play('interact');
    expect(arms.update(still, DT).pipe).toBe(false);
  });

  it('is as before without the pipe', () => {
    const frame = createArmsAnimator().update({ ...still, pipe: false }, DT);
    expect([top(frame.left), frame.pipe]).toEqual(['idle', false]);
  });
});

describe('a swing knocked away', () => {
  const carrying: ArmsInput = {
    moving: false, running: false, phase: 0, footfall: false, grounded: true, crouched: false, torchOn: true, pipe: true,
  };
  const weight = (layers: { clip: string; weight: number }[], clip: string) =>
    layers.find((l) => l.clip === clip)?.weight ?? 0;

  it('fades out where it was, long before its end', () => {
    const arms = createArmsAnimator();
    arms.update(carrying, DT);
    arms.play('pipe-heavy');
    for (let i = 0; i < 12; i++) arms.update(carrying, DT);
    expect(weight(arms.update(carrying, DT).left, 'pipe_heavy')).toBeCloseTo(1);
    expect(arms.play('pipe-cut')).toBe(true);
    let now = arms.update(carrying, DT);
    expect(weight(now.left, 'pipe_heavy')).toBeLessThan(1);
    for (let i = 0; i < 15; i++) now = arms.update(carrying, DT);
    expect(weight(now.left, 'pipe_heavy')).toBe(0);
    expect(weight(now.left, 'pipe_idle')).toBeCloseTo(1);
  });

  it('only a pipe swing can be', () => {
    const arms = createArmsAnimator();
    arms.update(carrying, DT);
    expect(arms.play('pipe-cut')).toBe(false);
  });
});
