import { describe, expect, it } from 'vitest';
import { IMAGES, SCRIPT, type ImageId } from '../../src/cinematic/script';
import { stillLayout, type Viewport } from '../../src/cinematic/timeline';
import { BACKDROP, cardPlace, hexToRgba, isName, parseAt, poolBox, pushRatio, stillPlacement, stillsDue } from '../../src/cinematic/view';

const viewports: Viewport[] = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  { width: 390, height: 844 },
];
const ids = Object.keys(IMAGES) as ImageId[];

describe('colour and review helpers', () => {
  it('writes a hex colour as a CSS colour with an alpha', () => {
    expect(hexToRgba('#ffb869', 0.5)).toBe('rgb(255 184 105 / 50%)');
    expect(hexToRgba('#000000', 0)).toBe('rgb(0 0 0 / 0%)');
    expect(hexToRgba('#ffffff', 3)).toBe('rgb(255 255 255 / 100%)');
    expect(hexToRgba('#ffffff', -1)).toBe('rgb(255 255 255 / 0%)');
  });

  it('reads the review freeze-frame time, and anything odd means play normally', () => {
    expect(parseAt('42.5')).toBe(42.5);
    expect(parseAt('0')).toBe(0);
    expect(parseAt(null)).toBeNull();
    expect(parseAt('')).toBeNull();
    expect(parseAt('abc')).toBeNull();
    expect(parseAt('-3')).toBeNull();
  });

  it('sets a name large and a sentence smaller', () => {
    expect(isName('Nour.')).toBe(true);
    expect(isName('Mehdi.')).toBe(true);
    expect(isName('Nobody comes.')).toBe(false);
    expect(isName('The light beside him was hers.')).toBe(false);
  });

  it('puts a card in the middle unless the script says otherwise', () => {
    expect(cardPlace({})).toBe('center');
    expect(cardPlace(SCRIPT.cards.find((c) => c.id === 'card.nour')!)).toBe('pool');
    expect(cardPlace(SCRIPT.cards.find((c) => c.id === 'card.mehdi')!)).toBe('right');
    expect(cardPlace(SCRIPT.cards.find((c) => c.id === 'card.three')!)).toBe('center');
  });
});

describe('where things stand on the screen', () => {
  it('keeps the pool of light on the left, inside the screen', () => {
    for (const v of viewports) {
      const p = poolBox(v);
      expect(p.cx, `${v.width}x${v.height}`).toBeLessThan(v.width / 2);
      expect(p.radius).toBeGreaterThan(0);
      expect(p.cy - p.radius).toBeGreaterThanOrEqual(-v.height * 0.05);
      expect(p.cx - p.radius).toBeGreaterThanOrEqual(-v.width * 0.1);
    }
  });

  it('keeps every still wholly on the screen, standing on its bottom edge, at every push, and Mehdi to the right of the pool', () => {
    for (const id of ids) {
      for (const v of viewports) {
        for (const side of ['right', 'center'] as const) {
          for (const push of [1, 1.06]) {
            const rest = stillLayout(IMAGES[id], v, 1, side);
            const at = stillPlacement(v, rest, side);
            const ratio = pushRatio(id, v, push, side);
            const where = `${id} ${v.width}x${v.height} ${side} push ${push}`;
            const w = rest.width * ratio;
            const h = rest.height * ratio;
            // The push grows from the bottom edge, centred: the bottom stays where it is.
            const cx = at.left + rest.width / 2;
            const bottom = at.top + rest.height;
            expect(cx - w / 2, where).toBeGreaterThanOrEqual(-1e-6);
            expect(cx + w / 2, where).toBeLessThanOrEqual(v.width + 1e-6);
            expect(bottom, where).toBeCloseTo(v.height, 6);
            expect(bottom - h, where).toBeGreaterThanOrEqual(-1e-6);
            if (side === 'right') expect(at.left, where).toBeGreaterThanOrEqual(v.width * 0.45 - 1e-6);
          }
        }
      }
    }
  });

  it('pushes by at most the asked amount, and not at all once the picture is at its own size', () => {
    for (const id of ids) {
      for (const v of viewports) {
        const r = pushRatio(id, v, 1.06, 'right');
        expect(r, `${id} ${v.width}x${v.height}`).toBeGreaterThanOrEqual(1);
        expect(r).toBeLessThanOrEqual(1.06 + 1e-9);
        expect(pushRatio(id, v, 1, 'right')).toBe(1);
      }
    }
    // A huge screen already draws it at its own pixels: nothing left to push into.
    expect(pushRatio('front', { width: 7680, height: 4320 }, 1.06, 'right')).toBe(1);
  });
});

describe('the backdrop continued above a picture', () => {
  it('has a grey for every still, close to the studio grey and far from the bright floor', () => {
    expect(Object.keys(BACKDROP).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect(BACKDROP[id], id).toMatch(/^#[0-9a-f]{6}$/);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(BACKDROP[id].slice(i, i + 2), 16));
      expect(Math.max(r, g, b), id).toBeLessThan(0x50);
    }
  });
});

describe('fetching the pictures ahead', () => {
  it('asks for the first at the start and each of the others in good time, once', () => {
    expect(stillsDue(SCRIPT, 0, 12)).toEqual(['portrait']);
    expect(stillsDue(SCRIPT, 16, 12)).toEqual(['portrait', 'front']);
    expect(stillsDue(SCRIPT, 34, 12)).toEqual(['front', 'profile']);
    expect(stillsDue(SCRIPT, 60, 12)).toEqual([]);
    expect(stillsDue(SCRIPT, 105, 12)).toEqual(['rear']);
  });

  it('names a picture that is showing or about to show, and none after it has gone', () => {
    expect(stillsDue(SCRIPT, 6.8, 0.4)).toEqual(['portrait']);
    expect(stillsDue(SCRIPT, 6.5, 0.4)).toEqual([]);
    expect(stillsDue(SCRIPT, 30, 0.4)).toEqual(['front']);
    expect(stillsDue(SCRIPT, 56, 0.4)).toEqual([]);
  });
});
