import { describe, expect, it } from 'vitest';
import { SCRIPT, SCRIPT_NOUR } from '../../src/cinematic/script';
import { NO_EFFECTS, frameAt } from '../../src/cinematic/timeline';

const fx = (t: number, reducedMotion = false) => frameAt(SCRIPT_NOUR, t, { reducedMotion }).effects;
const E = SCRIPT_NOUR.effects!;

describe('the revised opening\'s silent effects', () => {
  it('only the revised opening has them; the classic one is exactly as it was', () => {
    expect(SCRIPT.effects).toBeUndefined();
    for (let t = 0; t <= SCRIPT.duration; t += 1.7) expect(frameAt(SCRIPT, t).effects).toEqual(NO_EFFECTS);
  });

  it('reduced motion draws none of them, at any second', () => {
    for (let t = 0; t <= SCRIPT_NOUR.duration; t += 0.9) expect(fx(t, true)).toEqual(NO_EFFECTS);
  });

  it('are pure: the same second gives the same state', () => {
    for (const t of [0, 5.3, 55.4, 90, 104, 120]) expect(fx(t)).toEqual(fx(t));
  });

  it('breathing: still outside its window, never more than the configured amount, and it does move', () => {
    expect(fx(E.breathe.from - 0.5).breathe).toBe(1);
    expect(fx(E.breathe.to + 0.5).breathe).toBe(1);
    const seen: number[] = [];
    for (let t = E.breathe.from; t <= E.breathe.to; t += 0.25) seen.push(fx(t).breathe);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...seen)).toBeLessThanOrEqual(1 + E.breathe.amount + 1e-9);
    expect(Math.max(...seen)).toBeGreaterThan(1 + E.breathe.amount * 0.8);
  });

  it('leaning: only while her portrait is in the pool, and eased in and out', () => {
    expect(fx(1).drift).toBe(0);
    expect(fx(E.drift.from + E.drift.fadeIn).drift).toBe(1);
    expect(fx(E.drift.from + 1).drift).toBeGreaterThan(0);
    expect(fx(E.drift.from + 1).drift).toBeLessThan(1);
    expect(fx(E.drift.to - 1).drift).toBeLessThan(1);
    expect(fx(E.drift.to + 1).drift).toBe(0);
    expect(fx(86).drift).toBe(0);
  });

  it('the cold wash at the door is faint, smooth and over', () => {
    const { at, length, peak } = E.doorFlash;
    expect(peak).toBeLessThanOrEqual(0.08);
    expect(fx(at - 0.01).doorFlash).toBe(0);
    expect(fx(at + length + 0.01).doorFlash).toBe(0);
    expect(fx(at + length / 2).doorFlash).toBeCloseTo(peak, 6);
    let last = 0;
    let biggestStep = 0;
    for (let t = at; t <= at + length; t += 1 / 60) {
      const v = fx(t).doorFlash;
      biggestStep = Math.max(biggestStep, Math.abs(v - last));
      last = v;
    }
    // At 60 fps no frame changes it by more than 1% of the screen's brightness.
    expect(biggestStep).toBeLessThan(0.01);
  });

  it('a ring spreads from each of the seven lights as it appears, and never before', () => {
    for (const [i, l] of SCRIPT_NOUR.lights.entries()) {
      expect(fx(l.appears).ripples.filter((r) => r.id.startsWith(l.id + '.'))).toEqual([]);
      const mid = fx(l.appears + E.ripple.after + E.ripple.length / 2).ripples.filter((r) => r.id.startsWith(l.id + '.'));
      expect(mid.length).toBeGreaterThan(0);
      for (const r of mid) {
        expect(r.x).toBe(SCRIPT_NOUR.lights[i].x);
        expect(r.progress).toBeGreaterThan(0);
        expect(r.progress).toBeLessThan(1);
      }
      const gone = l.appears + E.ripple.after + E.ripple.length + Math.max(...E.ripple.delays) + 0.01;
      expect(fx(gone).ripples.filter((r) => r.id.startsWith(l.id + '.'))).toEqual([]);
    }
    expect(fx(10).ripples).toEqual([]);
    expect(fx(112).ripples).toEqual([]);
  });

  it('the thread joins the lights as they appear and is gone before the first leaves for the lamp', () => {
    const lights = SCRIPT_NOUR.lights;
    expect(fx(E.thread.from - 1).thread).toBeNull();
    // Fully grown once the seventh has risen: it spans the first light to the last.
    const full = fx(lights[6].appears + E.thread.extend + 0.1).thread!;
    expect(full.from).toBe(lights[0].x);
    expect(full.to).toBeCloseTo(lights[6].x, 9);
    expect(full.opacity).toBeGreaterThan(0.1);
    expect(full.opacity).toBeLessThanOrEqual(E.thread.peak);
    // It never reaches past the latest light that has appeared.
    for (let t = E.thread.from; t < E.thread.to; t += 0.5) {
      const th = fx(t).thread;
      if (!th) continue;
      const latest = Math.max(...lights.filter((l) => l.appears <= t).map((l) => l.x));
      expect(th.to).toBeLessThanOrEqual(latest + 1e-9);
      expect(th.to).toBeGreaterThanOrEqual(th.from);
    }
    expect(E.thread.to).toBeLessThanOrEqual(SCRIPT_NOUR.handover!.travel[0] - 3);
    expect(fx(SCRIPT_NOUR.handover!.travel[0]).thread).toBeNull();
  });

  it('lights can be tapped only while they are on screen and before the first one leaves', () => {
    expect(fx(50).tappable).toBe(false);
    expect(fx(86).tappable).toBe(false);
    expect(fx(95).tappable).toBe(true);
    expect(fx(E.tap.to - 0.01).tappable).toBe(true);
    expect(fx(E.tap.to).tappable).toBe(false);
    expect(E.tap.to).toBeLessThanOrEqual(SCRIPT_NOUR.handover!.travel[0]);
  });

  it('adds no text and no cue: the cues, cards and captions are the classic opening\'s own', () => {
    expect(SCRIPT_NOUR.cues.map((c) => c.id)).toEqual(expect.arrayContaining(SCRIPT.cues.map((c) => c.id)));
    expect(SCRIPT_NOUR.cues.map((c) => c.id).filter((id) => /ring|tap|flash|thread|breathe|lean/.test(id))).toEqual([]);
    expect(SCRIPT_NOUR.captions).toEqual(SCRIPT.captions);
    expect(SCRIPT_NOUR.cards.map((c) => c.text)).toEqual(SCRIPT.cards.map((c) => c.text));
  });
});
