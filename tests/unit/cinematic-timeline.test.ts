import { describe, expect, it } from 'vitest';
import { DURATION, IMAGES, SCRIPT, VILLAGE_LAMP, type ImageId, type Script } from '../../src/cinematic/script';
import { audibleCues, cuesBetween, frameAt, sample, stillLayout, type Viewport } from '../../src/cinematic/timeline';

const times = (step: number) => Array.from({ length: Math.floor(DURATION / step) + 1 }, (_, i) => i * step);

describe('a frame of the cinematic', () => {
  it('starts in black and ends at the handover', () => {
    const first = frameAt(SCRIPT, 0);
    expect(first.stills).toEqual([]);
    expect(first.cards).toEqual([]);
    expect(first.captions).toEqual([]);
    expect(first.pool.level).toBe(0);
    expect(first.lights.every((l) => l.opacity === 0)).toBe(true);
    expect(first.ended).toBe(false);

    const last = frameAt(SCRIPT, DURATION);
    expect(last.ended).toBe(true);
    expect(last.time).toBe(DURATION);
    // The last picture has faded out into the village.
    expect(last.stills).toEqual([]);
  });

  it('clamps a time before the start, after the end, or not a number', () => {
    expect(frameAt(SCRIPT, -4).time).toBe(0);
    expect(frameAt(SCRIPT, Number.NaN).time).toBe(0);
    expect(frameAt(SCRIPT, DURATION + 50).time).toBe(DURATION);
  });

  it('is the same frame every time it is asked for: seeking and playing agree', () => {
    for (const t of [0, 3.3, 28, 49.7, 53, 57, 88, 107.2, 118.5, DURATION]) {
      expect(frameAt(SCRIPT, t)).toEqual(frameAt(SCRIPT, t));
    }
  });

  it('shows the cards one at a time, and a card in full', () => {
    expect(frameAt(SCRIPT, 4).cards.map((c) => [c.text, c.opacity])).toEqual([['Nour.', 1]]);
    expect(frameAt(SCRIPT, 2).cards).toEqual([]);
    expect(frameAt(SCRIPT, 2.4).cards[0].opacity).toBeGreaterThan(0);
    expect(frameAt(SCRIPT, 2.4).cards[0].opacity).toBeLessThan(1);
    for (const t of times(0.1)) {
      const f = frameAt(SCRIPT, t);
      expect(f.cards.length, `t=${t}`).toBeLessThanOrEqual(1);
      expect(f.captions.length, `t=${t}`).toBeLessThanOrEqual(1);
      expect(f.cards.length + f.captions.length, `t=${t}`).toBeLessThanOrEqual(1);
    }
  });

  it('lets the captions be switched off without losing the cards', () => {
    expect(frameAt(SCRIPT, 42).captions.map((c) => [c.speaker, c.text])).toEqual([['Mehdi', 'Is someone there?']]);
    expect(frameAt(SCRIPT, 42, { captions: false }).captions).toEqual([]);
    expect(frameAt(SCRIPT, 62, { captions: false }).cards.map((c) => c.text)).toEqual(['Three nights ago, Nour disappeared.']);
    expect(frameAt(SCRIPT, 4, { captions: false }).cards).toHaveLength(1);
  });

  it('captions a sound only when it is chosen, allowed and playing', () => {
    const chosen: Script = { ...SCRIPT, cues: SCRIPT.cues.map((c) => (c.id === 'cue.knock' ? { ...c, sound: 'door.locked' } : c)) };
    const allowed = new Set(['door.locked']);
    expect(frameAt(SCRIPT, 36, { approved: allowed }).captions).toEqual([]);
    expect(frameAt(chosen, 36).captions).toEqual([]);
    expect(frameAt(chosen, 36, { approved: allowed }).captions.map((c) => [c.kind, c.text])).toEqual([['sound', '[Something knocks, once.]']]);
    expect(frameAt(chosen, 36, { approved: allowed, captions: false }).captions).toEqual([]);
    expect(frameAt(chosen, 45, { approved: allowed }).captions).toEqual([]);
  });

  it('plays sounds only when one is chosen and allowed', () => {
    const chosen: Script = { ...SCRIPT, cues: SCRIPT.cues.map((c) => (c.id === 'cue.door' ? { ...c, sound: 'door.open' } : c)) };
    expect(audibleCues(chosen, new Set())).toEqual([]);
    expect(audibleCues(chosen, new Set(['door.open'])).map((c) => c.id)).toEqual(['cue.door']);
    // The silence is never a sound, even when something is chosen for it.
    const odd: Script = { ...SCRIPT, cues: SCRIPT.cues.map((c) => (c.kind === 'silence' ? { ...c, sound: 'door.open' } : c)) };
    expect(audibleCues(odd, new Set(['door.open']))).toEqual([]);
  });
});

describe('the pool of light', () => {
  it('fills, drains, flickers and then goes out for good', () => {
    expect(frameAt(SCRIPT, 20).pool.level).toBeGreaterThan(0.8);
    expect(frameAt(SCRIPT, 20).pool.color).toBe(VILLAGE_LAMP);
    // Colder as it fails.
    expect(frameAt(SCRIPT, 46).pool.warmth).toBeLessThan(0.2);
    const base = sample(SCRIPT.pool.level, 48.2);
    expect(frameAt(SCRIPT, 48.2).pool.level).toBeLessThan(base * 0.8);
    expect(frameAt(SCRIPT, 47.5).pool.level).toBeCloseTo(sample(SCRIPT.pool.level, 47.5), 10);
    for (const t of times(0.1).filter((t) => t >= 53)) expect(frameAt(SCRIPT, t).pool.level, `t=${t}`).toBe(0);
  });

  it('does not flicker for anyone who asked for less motion', () => {
    for (const f of SCRIPT.pool.flickers) {
      const mid = f.at + f.length / 2;
      expect(frameAt(SCRIPT, mid, { reducedMotion: true }).pool.level).toBeCloseTo(sample(SCRIPT.pool.level, mid), 10);
    }
    expect(frameAt(SCRIPT, 118.7, { reducedMotion: true }).lights[0].opacity).toBe(1);
  });

  it('lights Mehdi by it, and he falls into the dark as it dies', () => {
    expect(frameAt(SCRIPT, 20).stills[0].brightness).toBeGreaterThan(0.8);
    expect(frameAt(SCRIPT, 53).stills[0].brightness).toBeCloseTo(0.3, 10);
  });

  it('darkens the edges of the screen and never lightens them', () => {
    let previous = -1;
    for (const t of times(0.5)) {
      const edge = frameAt(SCRIPT, t).edge;
      expect(edge).toBeGreaterThanOrEqual(previous);
      expect(edge).toBeLessThanOrEqual(1);
      previous = edge;
    }
  });
});

describe('the stills', () => {
  it('follow one another, Mehdi first in the light and last from behind', () => {
    const order = new Set<ImageId>();
    for (const t of times(0.5)) for (const s of frameAt(SCRIPT, t).stills) order.add(s.image);
    expect([...order]).toEqual(['portrait', 'front', 'profile', 'rear']);
    expect(frameAt(SCRIPT, 20).stills.map((s) => s.image)).toEqual(['portrait']);
    // A dissolve, not a cut: both are up while one replaces the other.
    expect(frameAt(SCRIPT, 28).stills.map((s) => s.image)).toEqual(['portrait', 'front']);
    expect(frameAt(SCRIPT, 119).stills.map((s) => s.image)).toEqual(['rear']);
  });

  it('push in slowly and never go back; reduced motion holds still', () => {
    let previous = 0;
    for (const t of times(0.5).filter((t) => t >= 9 && t <= 26)) {
      const push = frameAt(SCRIPT, t).stills.find((s) => s.image === 'portrait')!.push;
      expect(push).toBeGreaterThanOrEqual(previous);
      expect(push).toBeLessThanOrEqual(1.06 + 1e-9);
      previous = push;
    }
    expect(previous).toBeGreaterThan(1.03);
    for (const s of SCRIPT.stills) {
      expect(frameAt(SCRIPT, (s.from + s.to) / 2, { reducedMotion: true }).stills.find((x) => x.image === s.image)!.push).toBe(1);
    }
  });

  it('keep Mehdi on the right of the empty pool, and the last from behind in the middle', () => {
    expect(frameAt(SCRIPT, 20).stills[0].side).toBe('right');
    expect(frameAt(SCRIPT, 50).stills[0].side).toBe('right');
    expect(frameAt(SCRIPT, 119).stills[0].side).toBe('center');
  });
});

describe('where a still is drawn', () => {
  const viewports: Viewport[] = [
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
    { width: 3840, height: 2160 },
    { width: 1280, height: 720 },
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 390, height: 844 },
  ];

  it('keeps its proportions exactly and never enlarges it past its own pixels', () => {
    for (const id of Object.keys(IMAGES) as ImageId[]) {
      const image = IMAGES[id];
      for (const viewport of viewports) {
        for (const push of [1, 1.03, 1.06]) {
          for (const side of ['right', 'center'] as const) {
            const l = stillLayout(image, viewport, push, side);
            const where = `${id} ${viewport.width}x${viewport.height} push ${push} ${side}`;
            expect(l.scale, where).toBeLessThanOrEqual(1);
            expect(l.scale, where).toBeGreaterThan(0);
            expect(l.width / l.height, where).toBeCloseTo(image.width / image.height, 9);
            expect(l.width, where).toBeCloseTo(image.width * l.scale, 9);
            expect(l.height, where).toBeLessThanOrEqual(viewport.height);
            expect(l.width, where).toBeLessThanOrEqual(viewport.width);
          }
        }
      }
    }
  });

  it('draws a still at its own size on a screen that is big enough, not a soft enlargement', () => {
    expect(stillLayout(IMAGES.front, { width: 3840, height: 2160 }, 1.06).scale).toBe(1);
    expect(stillLayout(IMAGES.front, { width: 1920, height: 1080 }).scale).toBeLessThan(1);
  });

  it('leaves the left of the screen to the pool of light', () => {
    const v = { width: 1920, height: 1080 };
    expect(stillLayout(IMAGES.portrait, v, 1.06, 'right').width).toBeLessThanOrEqual(v.width * 0.55 * 1.06 + 1e-9);
  });
});

describe('the door of light and the silence', () => {
  it('opens and closes in the dark, once', () => {
    expect(frameAt(SCRIPT, 54.9).doorLine).toBe(0);
    expect(frameAt(SCRIPT, 57).doorLine).toBeCloseTo(1, 6);
    expect(frameAt(SCRIPT, 59.1).doorLine).toBe(0);
    let rises = 0;
    let previous = 0;
    for (const t of times(0.05)) {
      const d = frameAt(SCRIPT, t).doorLine;
      if (d > 0 && previous === 0) rises++;
      previous = d;
    }
    expect(rises).toBe(1);
  });

  it('holds a silence between the light dying and the door', () => {
    expect(frameAt(SCRIPT, 51).silence).toBe(false);
    expect(frameAt(SCRIPT, 53).silence).toBe(true);
    expect(frameAt(SCRIPT, 54.6).silence).toBe(false);
    expect(frameAt(SCRIPT, 56).silence).toBe(false);
  });
});

describe('the seven lights on the timeline', () => {
  it('come on one by one, then only the village lamp stays', () => {
    const lit = (t: number) => frameAt(SCRIPT, t).lights.filter((l) => l.opacity > 0).map((l) => l.id);
    expect(lit(85)).toEqual([]);
    expect(lit(86.5)).toEqual(['light.1']);
    expect(lit(89.5)).toEqual(['light.1', 'light.2', 'light.3']);
    expect(lit(100)).toHaveLength(7);
    expect(lit(115)).toEqual(['light.1']);
    expect(lit(122)).toEqual(['light.1']);
  });

  it('make the first the brightest and the warm one', () => {
    const f = frameAt(SCRIPT, 100);
    expect(f.lights[0].opacity).toBe(1);
    expect(f.lights[0].color).toBe(VILLAGE_LAMP);
    for (const l of f.lights.slice(1)) {
      expect(l.opacity).toBeCloseTo(0.4, 10);
      expect(l.color).not.toBe(VILLAGE_LAMP);
    }
  });

  it('light the last still, from behind, with the first light only', () => {
    const rear = frameAt(SCRIPT, 119).stills[0];
    expect(rear.brightness).toBeGreaterThan(0.6);
    expect(rear.brightness).toBeLessThan(0.7);
  });
});

describe('the sound cues in time', () => {
  /** Plays the cinematic at a frame rate, as the store's ticks would, and collects the cues in the order they come up. */
  function play(fps: number) {
    const dt = 1 / fps;
    const seen: string[] = [];
    let time = 0;
    while (time < DURATION) {
      const to = Math.min(DURATION, time + dt);
      for (const cue of cuesBetween(SCRIPT, time, to)) seen.push(cue.id);
      time = to;
    }
    return seen;
  }

  it('each comes up exactly once, at 24, 30, 60 and 144 frames a second', () => {
    const expected = [...SCRIPT.cues].sort((a, b) => a.at - b.at).map((c) => c.id);
    for (const fps of [24, 30, 60, 144]) {
      const seen = play(fps);
      expect(seen.length, `${fps} fps`).toBe(SCRIPT.cues.length);
      expect([...seen].sort(), `${fps} fps`).toEqual([...expected].sort());
    }
  });

  it('come up in the order of the script, including the one at the very start', () => {
    const seen = play(60);
    expect(seen[0]).toBe('cue.warm');
    const at = (id: string) => SCRIPT.cues.find((c) => c.id === id)!.at;
    expect(seen.map(at)).toEqual([...seen.map(at)].sort((a, b) => a - b));
  });

  it('a skipped span fires only the cues it covers', () => {
    expect(cuesBetween(SCRIPT, 34, 36).map((c) => c.id)).toEqual(['cue.knock']);
    expect(cuesBetween(SCRIPT, 36, 40)).toEqual([]);
    expect(cuesBetween(SCRIPT, 35, 35)).toEqual([]);
  });
});
