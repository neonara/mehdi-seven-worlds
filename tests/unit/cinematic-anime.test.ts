import { describe, expect, it } from 'vitest';
import { beat } from '../../src/cinematic/anime';
import { SCRIPT, SCRIPT_NOUR } from '../../src/cinematic/script';
import { NO_EFFECTS, frameAt } from '../../src/cinematic/timeline';
import { bezierAt, fateCurve, handPose, handTip, nourLayout, nourPlacement } from '../../src/cinematic/view';

const A = SCRIPT_NOUR.effects!.anime;
const anime = (t: number, reducedMotion = false) => frameAt(SCRIPT_NOUR, t, { reducedMotion }).effects.anime;
const seconds = (from: number, to: number, step: number) => {
  const out: number[] = [];
  for (let t = from; t <= to + 1e-9; t += step) out.push(t);
  return out;
};

describe('the revised opening\'s anime-style layer (21 December 2026)', () => {
  it('only the revised opening has it, and reduced motion draws none of it', () => {
    expect(SCRIPT.effects).toBeUndefined();
    for (const t of seconds(0, SCRIPT.duration, 2.3)) expect(frameAt(SCRIPT, t).effects).toEqual(NO_EFFECTS);
    for (const t of seconds(0, SCRIPT_NOUR.duration, 0.7)) expect(frameAt(SCRIPT_NOUR, t, { reducedMotion: true }).effects).toEqual(NO_EFFECTS);
  });

  it('is pure: the same second always gives the same petals, stars and thread', () => {
    for (const t of [0, 6.1, 20, 49.4, 51, 56, 90, 118.6]) expect(anime(t)).toEqual(anime(t));
    // Seeking agrees with playing: nothing depends on the way the second was reached.
    expect(anime(33.3)).toEqual(anime(33.3));
  });

  it('petals: only while her light lasts, never more than the configured count', () => {
    expect(anime(A.petals.from - 0.5).petals).toEqual([]);
    expect(anime(A.petals.to + 0.5).petals).toEqual([]);
    expect(anime(15).petals.length).toBeGreaterThan(5);
    for (const t of seconds(0, 123, 0.5)) {
      for (const p of anime(t).petals) {
        expect(p.opacity).toBeGreaterThan(0);
        expect(p.opacity).toBeLessThanOrEqual(0.8);
      }
      expect(anime(t).petals.length).toBeLessThanOrEqual(A.petals.count);
    }
    expect(anime(86).petals).toEqual([]);
  });

  it('stars: always outside her portrait, never on the picture', () => {
    let seen = 0;
    for (const t of seconds(A.sparkles.from, A.sparkles.to, 0.4)) {
      for (const s of anime(t).sparkles) {
        seen++;
        expect(Math.abs(s.dx) > 0.55 || Math.abs(s.dy) > 0.55).toBe(true);
        expect(s.opacity).toBeLessThanOrEqual(1);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(anime(A.sparkles.to + 1).sparkles).toEqual([]);
    expect(anime(70).sparkles).toEqual([]);
  });

  it('the shafts of light follow the pool: gone once her light is gone', () => {
    expect(anime(1).rays.opacity).toBeLessThan(0.02);
    expect(anime(15).rays.opacity).toBeGreaterThan(0.1);
    expect(anime(15).rays.opacity).toBeLessThanOrEqual(A.rays.peak);
    expect(anime(53).rays.opacity).toBe(0);
    expect(anime(100).rays.opacity).toBe(0);
  });

  it('streaks: one sweep when she appears and one when the first light arrives, nothing between', () => {
    const at = (t: number) => anime(t).streaks.map((s) => s.anchor);
    expect(at(A.streaks[0].at - 0.1)).toEqual([]);
    expect(at(A.streaks[0].at + A.streaks[0].length / 2)).toEqual(['pool']);
    expect(at(A.streaks[0].at + A.streaks[0].length + 0.1)).toEqual([]);
    expect(at(A.streaks[1].at + A.streaks[1].length / 2)).toEqual(['lamp']);
    expect(at(60)).toEqual([]);
    for (const t of seconds(0, 123, 0.2)) for (const s of anime(t).streaks) expect(s.opacity).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it('the thread of fate draws out, frays, snaps in two and is gone with her light', () => {
    const F = A.fate;
    expect(anime(F.from - 0.5).fate).toBeNull();
    const half = anime(F.from + F.draw / 2).fate!;
    expect(half.a).toBeGreaterThan(0.2);
    expect(half.a).toBeLessThan(0.8);
    expect(half.b).toBeNull();
    const whole = anime(F.snapAt - 3).fate!;
    expect(whole.a).toBe(1);
    expect(whole.b).toBeNull();
    // Parting: one piece draws back to her, the other to him; a gap opens at the cut.
    const parted = anime(F.snapAt + F.snapLength * 0.5).fate!;
    expect(parted.b).not.toBeNull();
    expect(parted.a).toBeLessThan(F.cut);
    expect(parted.b!).toBeGreaterThan(F.cut);
    expect(parted.snap).toBeGreaterThan(0);
    expect(anime(F.snapAt - 0.01).fate!.snap).toBeNull();
    expect(anime(F.snapAt + F.snapLength + 0.2).fate?.snap ?? null).toBeNull();
    // Never brighter than its peak; gone before the door opens.
    for (const t of seconds(0, 123, 0.1)) {
      const f = anime(t).fate;
      if (f) {
        expect(f.opacity).toBeLessThanOrEqual(F.peak + 1e-9);
        expect(f.a).toBeGreaterThanOrEqual(0);
        expect(f.a).toBeLessThanOrEqual(1);
      }
    }
    expect(anime(F.to + 0.2).fate).toBeNull();
    expect(anime(55).fate).toBeNull();
  });

  it('the thread leaves her portrait and ends behind Mehdi, on every screen', () => {
    for (const v of [
      { width: 1280, height: 720 },
      { width: 844, height: 390 },
      { width: 1920, height: 1080 },
    ]) {
      const curve = fateCurve(v, 0);
      for (const u of seconds(0, 1, 0.05)) {
        const p = bezierAt(curve, u);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(v.width);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(v.height);
      }
      expect(curve[3].x).toBeGreaterThan(v.width * 0.5);
    }
  });

  it('speed lines: in while he calls her name, out as the door opens, and only then', () => {
    const modes = (t: number) => anime(t).speed.map((s) => `${s.id}:${s.mode}`);
    expect(modes(46)).toEqual([]);
    expect(modes(48.6)).toEqual(['call:in']);
    expect(modes(51)).toEqual([]);
    expect(modes(55.9)).toEqual(['door:out']);
    expect(modes(60)).toEqual([]);
    for (const t of seconds(0, 123, 0.05)) for (const s of anime(t).speed) expect(s.opacity).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it('letterbox: open for her part, closed over the Keeper\'s, open before the lights come; never covers more than the bars', () => {
    expect(anime(30).letterbox).toBe(0);
    expect(anime(A.letterbox.in[1] + 0.1).letterbox).toBe(1);
    expect(anime(75).letterbox).toBe(1);
    expect(anime(A.letterbox.out[0] - 0.1).letterbox).toBe(1);
    expect(anime(A.letterbox.out[1] + 0.1).letterbox).toBe(0);
    expect(anime(100).letterbox).toBe(0);
    expect(A.letterbox.size * 2).toBeLessThan(0.2);
    // The bars slide: at 60 fps they move by less than 3% of their own height a frame.
    let last = anime(A.letterbox.in[0]).letterbox;
    for (const t of seconds(A.letterbox.in[0], A.letterbox.out[1], 1 / 60)) {
      const v = anime(t).letterbox;
      expect(Math.abs(v - last)).toBeLessThan(0.03);
      last = v;
    }
  });

  it('nothing flashes: the heartbeat is dim and slower than three a second, and the tremor is small and short', () => {
    const H = A.heartbeat;
    expect(H.peak).toBeLessThanOrEqual(0.25);
    expect((2 / H.period)).toBeLessThanOrEqual(3); // two thumps a beat
    expect(anime(H.from - 0.1).heartbeat).toBe(0);
    expect(anime(H.to + 0.1).heartbeat).toBe(0);
    let max = 0;
    // A flash is the glow crossing a clearly visible level (a third of its peak) on the way up.
    let rises = 0;
    let prev = 0;
    const visible = H.peak / 3;
    for (const t of seconds(H.from, H.to, 1 / 120)) {
      const v = anime(t).heartbeat;
      max = Math.max(max, v);
      if (prev < visible && v >= visible) rises++;
      prev = v;
    }
    expect(max).toBeLessThanOrEqual(H.peak + 1e-9);
    expect(max).toBeGreaterThan(H.peak * 0.5);
    expect(rises).toBeGreaterThan(0);
    expect(rises / (H.to - H.from)).toBeLessThanOrEqual(3);
    expect(beat(0.05)).toBeGreaterThan(0.9);
    expect(beat(0.7)).toBeLessThan(0.05);

    const S = A.shake;
    expect(S.amount).toBeLessThanOrEqual(0.005);
    expect(S.length).toBeLessThanOrEqual(1.2);
    expect(anime(S.at - 0.05).shake).toEqual({ x: 0, y: 0 });
    expect(anime(S.at + S.length + 0.05).shake).toEqual({ x: 0, y: 0 });
    for (const t of seconds(S.at, S.at + S.length, 0.01)) {
      const s = anime(t).shake;
      expect(Math.abs(s.x)).toBeLessThanOrEqual(S.amount + 1e-9);
      expect(Math.abs(s.y)).toBeLessThanOrEqual(S.amount + 1e-9);
    }
  });

  it('the finale: a tail only while the first light travels, one burst as it arrives', () => {
    const travel = SCRIPT_NOUR.handover!.travel;
    expect(anime(travel[0] - 0.2).trail).toEqual([]);
    expect(anime((travel[0] + travel[1]) / 2).trail.length).toBe(A.finale.trail.count);
    expect(anime(travel[1] + 0.1).trail).toEqual([]);
    for (const t of seconds(travel[0], travel[1], 0.05)) {
      for (const g of anime(t).trail) {
        expect(g.opacity).toBeLessThanOrEqual(0.55 + 1e-9);
        expect(g.travel).toBeGreaterThanOrEqual(0);
        expect(g.travel).toBeLessThanOrEqual(1);
      }
    }
    const b = A.finale.burst;
    expect(b.at).toBeGreaterThanOrEqual(travel[1] - 0.1);
    expect(anime(b.at - 0.05).burst).toBeNull();
    expect(anime(b.at + b.length / 2).burst).toBeCloseTo(0.5, 5);
    expect(anime(b.at + b.length + 0.05).burst).toBeNull();
    // It all ends before the opening does.
    expect(b.at + b.length).toBeLessThanOrEqual(SCRIPT_NOUR.duration);
  });

  it('the hand reaches in as he calls her, stops short of her, and lets go as her light goes out', () => {
    const H = A.hand;
    expect(anime(H.from - 0.2).hand).toBeNull();
    expect(anime(H.to + 0.2).hand).toBeNull();
    expect(anime(40).hand).toBeNull();
    expect(anime(55).hand).toBeNull();
    const reaching = anime((H.reach[0] + H.reach[1]) / 2).hand!;
    expect(reaching.reach).toBeGreaterThan(0.2);
    expect(reaching.reach).toBeLessThan(0.8);
    expect(reaching.letGo).toBe(0);
    const held = anime(H.letGo[0] - 0.05).hand!;
    expect(held.reach).toBe(1);
    expect(held.letGo).toBe(0);
    const letting = anime((H.letGo[0] + H.letGo[1]) / 2).hand!;
    expect(letting.letGo).toBeGreaterThan(0.2);
    expect(letting.opacity).toBeLessThan(held.opacity);
    // It lets go in step with the thread, and the burst of cold petals starts as it does.
    expect(H.letGo[0]).toBeGreaterThanOrEqual(A.fate.snapAt);
    for (const t of seconds(0, 123, 0.05)) {
      const h = anime(t).hand;
      if (!h) continue;
      expect(h.opacity).toBeGreaterThan(0);
      expect(h.opacity).toBeLessThanOrEqual(1);
      expect(Math.abs(h.tremble)).toBeLessThanOrEqual(0.7 + 1e-9);
    }
  });

  it('the hand never reaches her portrait, on any screen, at any moment', () => {
    for (const v of [
      { width: 1280, height: 720 },
      { width: 844, height: 390 },
      { width: 667, height: 375 },
      { width: 1920, height: 1080 },
    ]) {
      const layout = nourLayout(v);
      const portrait = nourPlacement(v, layout);
      const rightEdge = portrait.left + layout.width;
      for (const reach of seconds(0, 1, 0.05)) {
        for (const letGo of [0, 0.5, 1]) {
          for (const tremble of [-0.7, 0, 0.7]) {
            const tip = handTip(handPose(v, reach, letGo, tremble));
            expect(tip.x, `${v.width}x${v.height} reach ${reach}`).toBeGreaterThan(rightEdge);
          }
        }
      }
    }
  });

  it('petal bursts: one from her name as she appears, one from the hand as it lets go; they thin out and end', () => {
    const [name, letGo] = A.bursts;
    expect(name.anchor).toBe('name');
    expect(letGo.anchor).toBe('hand');
    expect(anime(name.at - 0.05).bursts.filter((b) => b.id === 'name')).toEqual([]);
    expect(anime(name.at + name.length + 0.05).bursts.filter((b) => b.id === 'name')).toEqual([]);
    const mid = anime(name.at + 1).bursts.find((b) => b.id === 'name')!;
    expect(mid.petals).toHaveLength(name.count);
    expect(anime(letGo.at + 0.5).bursts.find((b) => b.id === 'let-go')!.petals).toHaveLength(letGo.count);
    expect(anime(letGo.at - 0.05).bursts).toEqual([]);
    // The burst starts at her name: the first frames have every petal close to it, and it spreads and fades.
    const spread = (t: number) => Math.max(...anime(t).bursts.find((b) => b.id === 'name')!.petals.map((p) => Math.hypot(p.dx, p.dy)));
    expect(spread(name.at + 0.1)).toBeLessThan(spread(name.at + 1.5));
    const alpha = (t: number) => Math.max(...anime(t).bursts.find((b) => b.id === 'name')!.petals.map((p) => p.opacity));
    expect(alpha(name.at + name.length - 0.2)).toBeLessThan(alpha(name.at + 0.8));
    // Her burst goes out to the left and to the right, and upward: never straight down from her name.
    const late = anime(name.at + 2).bursts.find((b) => b.id === 'name')!.petals;
    expect(late.some((p) => p.dx < -0.05)).toBe(true);
    expect(late.some((p) => p.dx > 0.05)).toBe(true);
    // The burst on her name is warm; the one as she is lost is cold.
    expect(anime(name.at + 1).bursts.find((b) => b.id === 'name')!.warmth).toBeGreaterThan(0.9);
    expect(anime(letGo.at + 0.5).bursts.find((b) => b.id === 'let-go')!.warmth).toBeLessThan(0.5);
  });

  it('the seven lights: a pillar and a turning fragment for each, the first fragment warm', () => {
    const S = A.seven;
    const lights = SCRIPT_NOUR.lights;
    expect(S.tints).toHaveLength(7);
    expect(anime(lights[0].appears - 0.1).seven).toBeNull();
    for (const [i, l] of lights.entries()) {
      const early = anime(l.appears + S.pillar.length / 2).seven!;
      const pillar = early.pillars.find((p) => p.id === `pillar.${i}`)!;
      expect(pillar.x).toBe(l.x);
      expect(pillar.rise).toBeGreaterThan(0);
      expect(pillar.opacity).toBeGreaterThan(0.3);
      expect(anime(l.appears + S.pillar.length + 0.05).seven!.pillars.find((p) => p.id === `pillar.${i}`)).toBeUndefined();
      expect(anime(l.appears - 0.05).seven?.pillars.find((p) => p.id === `pillar.${i}`)).toBeUndefined();
      const shard = anime(l.appears + 2).seven!.shards.find((s) => s.id === `shard.${i}`)!;
      expect(shard.tint).toBe(S.tints[i]);
      expect(shard.turn).toBeGreaterThanOrEqual(0.12);
      expect(shard.turn).toBeLessThanOrEqual(1);
      expect(Math.abs(shard.bob)).toBeLessThanOrEqual(S.shard.bob + 1e-9);
    }
    // The fragments turn: not one pose.
    const turns = new Set(seconds(95, 98, 0.1).map((t) => anime(t).seven!.shards[0].turn.toFixed(2)));
    expect(turns.size).toBeGreaterThan(5);
    // The six cold fragments leave with their lights; the first one stays until the lamp takes over.
    expect(anime(112).seven!.shards.map((s) => s.id)).toEqual(['shard.0']);
  });

  it('the thread: arcs between the lights that always pass through every light', async () => {
    const { ribbonOffset } = await import('../../src/cinematic/view');
    const xs = SCRIPT_NOUR.lights.map((l) => l.x);
    const { swing, speed } = A.seven.ribbon;
    for (const t of seconds(88, 110, 0.7)) {
      for (const x of xs) expect(ribbonOffset(xs, x, t, swing, speed)).toBeCloseTo(0, 9);
      for (let u = 0; u <= 1; u += 0.05) {
        for (let i = 0; i < xs.length - 1; i++) expect(Math.abs(ribbonOffset(xs, xs[i] + (xs[i + 1] - xs[i]) * u, t, swing, speed))).toBeLessThanOrEqual(swing + 1e-9);
      }
    }
    // It swings: some second has it clearly off the row between two lights.
    const mid = (xs[0] + xs[1]) / 2;
    expect(Math.max(...seconds(88, 110, 0.1).map((t) => Math.abs(ribbonOffset(xs, mid, t, swing, speed))))).toBeGreaterThan(swing * 0.5);
    // It is still there while the cold lights give theirs, and gone before the first leaves for the lamp.
    expect(anime(108).seven!.sparks.length).toBeGreaterThan(0);
    expect(frameAt(SCRIPT_NOUR, 108).effects.thread).not.toBeNull();
    expect(frameAt(SCRIPT_NOUR, SCRIPT_NOUR.handover!.travel[0]).effects.thread).toBeNull();
  });

  it('pulses run along the thread, never past where it has grown', () => {
    for (const t of seconds(88, 110, 0.25)) {
      const th = frameAt(SCRIPT_NOUR, t).effects.thread;
      for (const p of anime(t).seven!.packets) {
        expect(th).not.toBeNull();
        expect(p.x).toBeGreaterThanOrEqual(th!.from - 1e-9);
        expect(p.x).toBeLessThanOrEqual(th!.to + 1e-9);
        expect(p.opacity).toBeLessThanOrEqual(1);
      }
    }
    expect(anime(100).seven!.packets).toHaveLength(A.seven.packets.count);
  });

  it('the cold lights give their light to the first: sparks run into it, it flares, and it all ends before the lamp journey', () => {
    const { absorb } = A.seven;
    const lights = SCRIPT_NOUR.lights;
    expect(anime(absorb.from - 0.2).seven!.sparks).toEqual([]);
    expect(anime(absorb.from - 0.2).seven!.flare).toBe(0);
    let flared = 0;
    for (const t of seconds(absorb.from, absorb.to + absorb.travel + 0.3, 0.05)) {
      const s = anime(t).seven!;
      flared = Math.max(flared, s.flare);
      for (const sp of s.sparks) {
        expect(sp.to).toBe(lights[0].x);
        expect(lights.slice(1).map((l) => l.x)).toContain(sp.from);
        expect(sp.u).toBeGreaterThanOrEqual(0);
        expect(sp.u).toBeLessThanOrEqual(1);
      }
      expect(s.flare).toBeLessThanOrEqual(1);
    }
    expect(flared).toBeGreaterThan(0.3);
    expect(absorb.to + absorb.travel).toBeLessThanOrEqual(SCRIPT_NOUR.handover!.travel[0] + 0.5);
    expect(anime(SCRIPT_NOUR.handover!.travel[0] + 1).seven!.sparks).toEqual([]);
  });

  it('adds no words, no cues and no sounds', () => {
    expect(SCRIPT_NOUR.cards.map((c) => c.text)).toEqual(SCRIPT.cards.map((c) => c.text));
    expect(SCRIPT_NOUR.captions).toEqual(SCRIPT.captions);
    expect(SCRIPT_NOUR.cues.map((c) => c.id)).toEqual(SCRIPT.cues.map((c) => c.id));
  });
});
