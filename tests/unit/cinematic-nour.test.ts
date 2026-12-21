/**
 * The revised opening (approved 19 December 2026): Nour's portrait in the pool of light, the first light travelling to the
 * village's real lamp, and the dissolve into the live village. The classic opening beside it must be unchanged.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DURATION,
  DURATION_NOUR,
  IMAGES,
  NOUR_IMAGE,
  PICTURES,
  SCRIPT,
  SCRIPT_NOUR,
  scriptFor,
} from '../../src/cinematic/script';
import { createCinematic } from '../../src/cinematic/store';
import { wantedLoops } from '../../src/cinematic/sound';
import { frameAt, sample } from '../../src/cinematic/timeline';
import {
  belowCardTop,
  lampScreen,
  lightPoint,
  NEW_GAME_VIEW,
  NOUR_MAX_HEIGHT,
  NOUR_MAX_WIDTH,
  nourLayout,
  nourPlacement,
  poolBox,
  stillsDue,
} from '../../src/cinematic/view';
import { body } from '../../src/player/body';
import { SPAWN } from '../../src/levels/level01/level01.config';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { PHOTOGRAPH } from '../../src/levels/level01/photograph';
import { useGame } from '../../src/levels/level01/story/store';

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
  { width: 667, height: 375 },
  { width: 568, height: 320 },
  { width: 390, height: 844 },
];

const grid = (to: number, step = 0.1) => Array.from({ length: Math.round(to / step) + 1 }, (_, i) => i * step);

/** Width and height from a lossless WebP's header. */
function webpSize(path: string) {
  const b = readFileSync(path);
  expect(b.toString('ascii', 12, 16)).toBe('VP8L');
  return { width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) };
}

describe('the two versions', () => {
  it('keep the classic opening exactly as it was: no Nour, no handover, the same length', () => {
    expect(SCRIPT.version).toBe('classic');
    expect(SCRIPT.duration).toBe(DURATION);
    expect(SCRIPT.nour).toBeUndefined();
    expect(SCRIPT.handover).toBeUndefined();
    for (const t of grid(DURATION, 0.5)) {
      const f = frameAt(SCRIPT, t);
      expect(f.nour).toBeNull();
      expect(f.handover).toEqual({ travel: 0, swell: 1, veil: 1 });
    }
  });

  it('pick the classic one only for ?version=classic; the revised one is the default', () => {
    expect(scriptFor('?cinematic&version=classic')).toBe(SCRIPT);
    expect(scriptFor('?version=classic&cinematic')).toBe(SCRIPT);
    expect(scriptFor('?cinematic')).toBe(SCRIPT_NOUR);
    expect(scriptFor('')).toBe(SCRIPT_NOUR);
    expect(scriptFor('?cinematic&version=nour')).toBe(SCRIPT_NOUR);
    expect(scriptFor('?cinematic&version=Classic')).toBe(SCRIPT_NOUR);
  });

  it('are separately identifiable', () => {
    expect(SCRIPT_NOUR.version).toBe('nour');
    expect(SCRIPT_NOUR.version).not.toBe(SCRIPT.version);
  });

  it('tell the same story: every card and caption is the approved wording, none added or changed', () => {
    const words = (s: typeof SCRIPT) => ({
      cards: s.cards.map((c) => [c.id, c.text, c.from, c.to, c.tone, c.status]),
      captions: s.captions.map((c) => [c.id, c.text, c.from, c.to, c.speaker]),
    });
    expect(words(SCRIPT_NOUR)).toEqual(words(SCRIPT));
    // The game's own narration after the click is not repeated here.
    const all = [...SCRIPT_NOUR.cards.map((c) => c.text), ...SCRIPT_NOUR.captions.map((c) => c.text)].join(' ');
    for (const line of ['MEHDI: THE SEVEN WORLDS', 'WORLD 1', 'Somewhere beyond the silence', 'One forgotten village', 'Where am I']) {
      expect(all).not.toContain(line);
    }
  });

  it('share Mehdi\'s three first stills, and move only the rear one for the handover', () => {
    expect(SCRIPT_NOUR.stills.slice(0, 3)).toEqual(SCRIPT.stills.slice(0, 3));
    const rear = SCRIPT_NOUR.stills[3];
    expect(rear.image).toBe('rear');
    expect(rear.to).toBeLessThanOrEqual(DURATION_NOUR);
  });

  it('use the same pool, flicker and timing for everything before the ending', () => {
    expect(SCRIPT_NOUR.pool.flickers).toEqual(SCRIPT.pool.flickers);
    expect(SCRIPT_NOUR.pool.diesAt).toBe(SCRIPT.pool.diesAt);
    expect(SCRIPT_NOUR.doorLine).toEqual(SCRIPT.doorLine);
    expect(SCRIPT_NOUR.edge).toEqual(SCRIPT.edge);
  });
});

describe("Nour's picture", () => {
  it('is the portrait panel of her character sheet, at its own size, and a separate file from the village photograph', () => {
    expect(NOUR_IMAGE.source).toBe('game_media/references/nour/character-sheet-01-portrait.png');
    expect(NOUR_IMAGE.url).toBe('assets/cinematic/nour-portrait.webp');
    expect(NOUR_IMAGE.width).toBe(662);
    expect(NOUR_IMAGE.height).toBe(770);
    expect(webpSize(`public/${NOUR_IMAGE.url}`)).toEqual({ width: 662, height: 770 });
    // The village's framed photograph is a different file and is unchanged.
    expect(NOUR_IMAGE.url).not.toBe(PHOTOGRAPH.url);
    expect(PHOTOGRAPH.url).toBe('assets/props/nour-photograph.webp');
    expect([PHOTOGRAPH.width, PHOTOGRAPH.height]).toEqual([505, 550]);
    expect(webpSize(`public/${PHOTOGRAPH.url}`)).toEqual({ width: 505, height: 550 });
    // The four Mehdi stills do not include her.
    expect(Object.values(IMAGES).some((i) => /nour/i.test(i.url + i.source))).toBe(false);
  });

  it('is the only picture of her, and every picture the cinematic can draw is listed', () => {
    expect(Object.keys(PICTURES).sort()).toEqual(['front', 'nour', 'portrait', 'profile', 'rear']);
  });

  it('is drawn whole, in her proportions, never larger than its pixels and never above 62% of the screen height', () => {
    for (const v of VIEWPORTS) {
      const l = nourLayout(v);
      expect(l.scale, JSON.stringify(v)).toBeLessThanOrEqual(1);
      expect(l.width / l.height).toBeCloseTo(662 / 770, 6);
      expect(l.height).toBeLessThanOrEqual(v.height * NOUR_MAX_HEIGHT + 1e-9);
      expect(l.width).toBeLessThanOrEqual(v.width * NOUR_MAX_WIDTH + 1e-9);
      expect(l.width).toBeLessThanOrEqual(662);
      expect(l.height).toBeLessThanOrEqual(770);
    }
    expect(NOUR_MAX_HEIGHT).toBe(0.62);
  });

  it('reaches its own size on a big screen and is not enlarged there', () => {
    expect(nourLayout({ width: 2560, height: 1440 }).scale).toBe(1);
    // At 1080p the 62% height limit (670 px) is below her 770 px, so she is drawn smaller, not larger.
    expect(nourLayout({ width: 1920, height: 1080 }).scale).toBeCloseTo((1080 * 0.62) / 770, 6);
  });

  it('stands centred in the pool, on its side of the screen, clear of Mehdi\'s strip and inside the screen', () => {
    for (const v of VIEWPORTS.filter((s) => s.width > s.height)) {
      const l = nourLayout(v);
      const at = nourPlacement(v, l);
      const pool = poolBox(v);
      expect(at.left + l.width / 2).toBeCloseTo(pool.cx, 6);
      expect(at.left).toBeGreaterThan(0);
      expect(at.left + l.width, JSON.stringify(v)).toBeLessThan(v.width * 0.45);
      expect(at.top).toBeGreaterThan(0);
      expect(at.top + l.height).toBeLessThan(v.height);
    }
  });

  it('leaves room under her for the card that names her', () => {
    for (const v of VIEWPORTS.filter((s) => s.width > s.height)) {
      const l = nourLayout(v);
      const bottom = nourPlacement(v, l).top + l.height;
      expect(belowCardTop(v)).toBeGreaterThan(bottom);
      expect(belowCardTop(v), JSON.stringify(v)).toBeLessThan(v.height * 0.85);
    }
  });

  it("is fetched ahead of the beat, and only for the revised opening", () => {
    expect(stillsDue(SCRIPT_NOUR, 0, 12)).toContain('nour');
    expect(stillsDue(SCRIPT_NOUR, 60, 12)).not.toContain('nour');
    for (const t of grid(DURATION, 1)) expect(stillsDue(SCRIPT, t, 12)).not.toContain('nour');
  });
});

describe("Nour in the pool's light", () => {
  it('is shown only between 2 s and the moment her light is gone', () => {
    for (const t of grid(DURATION_NOUR, 0.1)) {
      const f = frameAt(SCRIPT_NOUR, t);
      if (t < 2 || t > 52.6) expect(f.nour, `t=${t}`).toBeNull();
    }
    expect(frameAt(SCRIPT_NOUR, 1.9).nour).toBeNull();
    expect(frameAt(SCRIPT_NOUR, 4)!.nour).not.toBeNull();
  });

  it('rises with the pool: full light by about 7 s and held while it is warm', () => {
    expect(frameAt(SCRIPT_NOUR, 3).nour!.opacity).toBeLessThan(frameAt(SCRIPT_NOUR, 5).nour!.opacity);
    for (const t of [7, 12, 20, 26]) {
      const n = frameAt(SCRIPT_NOUR, t).nour!;
      expect(n.opacity, `t=${t}`).toBeCloseTo(1, 6);
      expect(n.brightness).toBeGreaterThan(0.85);
    }
  });

  it('cools and dims with the pool, and dips with each flicker', () => {
    const warm = frameAt(SCRIPT_NOUR, 20);
    const cool = frameAt(SCRIPT_NOUR, 46);
    expect(cool.nour!.brightness).toBeLessThan(warm.nour!.brightness - 0.15);
    expect(cool.nour!.color).not.toBe(warm.nour!.color);
    const flicker = SCRIPT_NOUR.pool.flickers[4];
    const mid = flicker.at + flicker.length / 2;
    expect(frameAt(SCRIPT_NOUR, mid).nour!.brightness).toBeLessThan(frameAt(SCRIPT_NOUR, flicker.at - 0.5).nour!.brightness);
  });

  it('is never lit by more light than there is: her opacity follows the pool down to nothing', () => {
    for (const t of grid(60, 0.05)) {
      const f = frameAt(SCRIPT_NOUR, t);
      if (f.nour) expect(f.nour.opacity, `t=${t}`).toBeLessThanOrEqual(Math.min(1, f.pool.level * 2.2) + 1e-9);
    }
  });

  it('goes out with the light at 52 s and does not come back', () => {
    expect(SCRIPT_NOUR.pool.diesAt).toBe(52);
    expect(frameAt(SCRIPT_NOUR, 51).nour!.opacity).toBeGreaterThan(0.9);
    const late = frameAt(SCRIPT_NOUR, 52.4);
    expect(late.nour === null || late.nour.opacity < 0.1).toBe(true);
    for (const t of grid(DURATION_NOUR, 0.1).filter((x) => x >= 52.6)) expect(frameAt(SCRIPT_NOUR, t).nour).toBeNull();
    expect(sample(SCRIPT_NOUR.pool.level, 53)).toBe(0);
  });

  it('has no echo of her at the promise or anywhere after she has gone', () => {
    for (const t of grid(DURATION_NOUR, 0.25).filter((x) => x > 53)) expect(frameAt(SCRIPT_NOUR, t).nour).toBeNull();
    // Nothing in the picture list but Mehdi's stills after her beat.
    expect(SCRIPT_NOUR.stills.every((s) => s.image !== ('nour' as never))).toBe(true);
  });

  it('holds still, without flicker, for anyone who asks for less motion, and still goes out with the light', () => {
    const f = frameAt(SCRIPT_NOUR, 41.15, { reducedMotion: true });
    expect(f.nour!.opacity).toBeCloseTo(frameAt(SCRIPT_NOUR, 40.5, { reducedMotion: true }).nour!.opacity, 3);
    expect(frameAt(SCRIPT_NOUR, 53, { reducedMotion: true }).nour).toBeNull();
  });

  it('puts her name and her line under her portrait, and changes nothing else about the cards', () => {
    const below = SCRIPT_NOUR.cards.filter((c) => c.place === 'below').map((c) => c.id);
    expect(below).toEqual(['card.nour', 'card.light']);
    expect(SCRIPT.cards.filter((c) => c.place === 'pool').map((c) => c.id)).toEqual(below);
    expect(SCRIPT_NOUR.cards.filter((c) => c.place === 'pool')).toHaveLength(0);
  });

  it('never flashes more than three times in any second', () => {
    const all = [...SCRIPT_NOUR.pool.flickers, ...SCRIPT_NOUR.lights.flatMap((l) => l.flickers ?? [])];
    const starts = all.map((f) => f.at).sort((a, b) => a - b);
    for (const start of starts) expect(starts.filter((s) => s >= start && s < start + 1).length).toBeLessThanOrEqual(3);
    for (const f of SCRIPT_NOUR.pool.flickers) expect(f.at + f.length).toBeLessThan(SCRIPT_NOUR.pool.diesAt);
  });
});

describe('the ending: the first light, the dissolve, the village', () => {
  const h = SCRIPT_NOUR.handover!;

  it('has a handover whose times are in order and inside the opening', () => {
    expect(h.travel[0]).toBeGreaterThanOrEqual(113);
    expect(h.travel[0]).toBeLessThan(h.travel[1]);
    expect(h.veil[0]).toBeLessThan(h.veil[1]);
    expect(h.lampFade[0]).toBeLessThan(h.lampFade[1]);
    expect(h.veil[1]).toBeLessThanOrEqual(DURATION_NOUR);
    expect(h.lampFade[1]).toBeLessThanOrEqual(DURATION_NOUR);
    // The light has reached the lamp before the darkness starts to lift.
    expect(h.travel[1]).toBeLessThanOrEqual(h.veil[0] + 1);
  });

  it('keeps the first light travelling from its place to the lamp, and swelling on the way', () => {
    expect(frameAt(SCRIPT_NOUR, h.travel[0] - 0.1).handover.travel).toBe(0);
    expect(frameAt(SCRIPT_NOUR, h.travel[1] + 0.1).handover.travel).toBe(1);
    let last = 0;
    for (const t of grid(DURATION_NOUR, 0.1)) {
      const travel = frameAt(SCRIPT_NOUR, t).handover.travel;
      expect(travel).toBeGreaterThanOrEqual(last - 1e-12);
      last = travel;
    }
    const mid = frameAt(SCRIPT_NOUR, (h.travel[0] + h.travel[1]) / 2).handover;
    expect(mid.swell).toBeGreaterThan(1.5);
    expect(mid.swell).toBeLessThanOrEqual(h.swell + 1e-9);
    expect(frameAt(SCRIPT_NOUR, h.travel[1] + 0.1).handover.swell).toBeCloseTo(1, 6);
  });

  it('lifts the dark base away between 118 and 121 s and leaves nothing of the opening on screen', () => {
    expect(frameAt(SCRIPT_NOUR, 117.9).handover.veil).toBe(1);
    expect(frameAt(SCRIPT_NOUR, 121).handover.veil).toBe(0);
    let last = 1;
    for (const t of grid(DURATION_NOUR, 0.1)) {
      const veil = frameAt(SCRIPT_NOUR, t).handover.veil;
      expect(veil).toBeLessThanOrEqual(last + 1e-12);
      last = veil;
    }
    const end = frameAt(SCRIPT_NOUR, DURATION_NOUR);
    expect(end.ended).toBe(true);
    expect(end.edge).toBe(0);
    expect(end.stills).toHaveLength(0);
    expect(end.cards).toHaveLength(0);
    expect(end.captions).toHaveLength(0);
    expect(end.nour).toBeNull();
    expect(end.doorLine).toBe(0);
    for (const l of end.lights) expect(l.opacity).toBe(0);
  });

  it('keeps the first light, and only it, until the real lamp takes over', () => {
    const at = (t: number) => frameAt(SCRIPT_NOUR, t).lights;
    expect(at(117)[0].opacity).toBeGreaterThan(0.6);
    expect(at(119)[0].opacity).toBeGreaterThan(0.5);
    expect(at(120.5)[0].opacity).toBeLessThan(at(119.4)[0].opacity);
    expect(at(121)[0].opacity).toBe(0);
    for (const l of at(114).slice(1)) expect(l.opacity).toBe(0);
  });

  it("dims Mehdi (from behind) with the dissolve, and he is gone before the village is all there is", () => {
    expect(frameAt(SCRIPT_NOUR, 116).stills.some((s) => s.image === 'rear')).toBe(true);
    expect(frameAt(SCRIPT_NOUR, 120.5).stills).toHaveLength(0);
  });

  it('is the same length for anyone who asks for less motion, and has no flicker on the way', () => {
    const calm = frameAt(SCRIPT_NOUR, 118, { reducedMotion: true });
    const plain = frameAt(SCRIPT_NOUR, 118);
    expect(calm.handover).toEqual(plain.handover);
  });

  it('leaves the rain sounding through the end, so the prompt is not silent', () => {
    const rain = SCRIPT_NOUR.cues.find((c) => c.id === 'cue.rain')!;
    expect(rain.sound).toBe('amb.rain');
    expect(rain.until).toBe(Number.POSITIVE_INFINITY);
    for (const t of [115, 118, 121, DURATION_NOUR]) {
      expect(Object.values(wantedLoops(SCRIPT_NOUR, t, APPROVED_SOUNDS)).map((l) => l.id)).toEqual(['amb.rain']);
    }
    expect(Object.keys(wantedLoops(SCRIPT_NOUR, 100, APPROVED_SOUNDS))).toHaveLength(0);
  });

  it('adds no new sound: every cue but the rain is as silent as in the classic opening', () => {
    expect(SCRIPT_NOUR.cues.filter((c) => c.sound !== null).map((c) => c.id)).toEqual(['cue.rain']);
    expect(SCRIPT_NOUR.cues.map((c) => c.id)).toEqual(SCRIPT.cues.map((c) => c.id));
  });
});

describe("where the first light lands: the village's real street lamp", () => {
  it('matches where the lamp was measured in the live village at the new-game view', () => {
    // Measured from screenshots of the live game: 36.4% across on 16:9, 38.8% on 844 by 390.
    const wide = lampScreen({ width: 1280, height: 720 })!;
    expect(wide.x).toBeCloseTo(0.364, 2);
    expect(wide.y).toBeGreaterThan(0.41);
    expect(wide.y).toBeLessThan(0.46);
    const phone = lampScreen({ width: 844, height: 390 })!;
    expect(phone.x).toBeCloseTo(0.388, 2);
    expect(phone.y).toBeCloseTo(wide.y, 3);
  });

  it('is on the screen for every landscape shape the game is played on', () => {
    for (const v of VIEWPORTS.filter((s) => s.width > s.height)) {
      const p = lampScreen(v);
      expect(p, JSON.stringify(v)).not.toBeNull();
      expect(p!.x).toBeGreaterThan(0.2);
      expect(p!.x).toBeLessThan(0.6);
    }
  });

  it("uses the game's own new-game camera: the pose it is really placed in", () => {
    useGame.getState().newGame();
    expect(body.yaw).toBeCloseTo(SPAWN.yaw + NEW_GAME_VIEW.yawOffset, 9);
    expect(body.pitch).toBeCloseTo(NEW_GAME_VIEW.pitch, 9);
    expect(body.x).toBe(SPAWN.x);
    expect(body.z).toBe(SPAWN.z);
  });

  it('puts the light at its own place before it travels and on the lamp after', () => {
    const lamp = { x: 0.364, y: 0.437 };
    expect(lightPoint(0.18, 0, lamp)).toEqual({ x: 0.18, y: 0.58 });
    expect(lightPoint(0.18, 1, lamp)).toEqual(lamp);
    const mid = lightPoint(0.18, 0.5, lamp);
    expect(mid.x).toBeGreaterThan(0.18);
    expect(mid.x).toBeLessThan(0.364);
    // With no village to land on (the title-menu version) it stays where it is.
    expect(lightPoint(0.18, 1, null)).toEqual({ x: 0.18, y: 0.58 });
  });
});

describe("the opening's own clock", () => {
  it('runs for the length of the opening it was started for', () => {
    const store = createCinematic(null, 123);
    store.getState().start(0, DURATION_NOUR);
    expect(store.getState().duration).toBe(DURATION_NOUR);
    for (let i = 0; i < 700; i++) store.getState().tick(0.2);
    expect(store.getState().status).toBe('ended');
    expect(store.getState().time).toBe(DURATION_NOUR);
  });

  it('keeps the classic length by default', () => {
    const store = createCinematic(null, DURATION);
    store.getState().start(0);
    expect(store.getState().duration).toBe(DURATION);
  });
});
