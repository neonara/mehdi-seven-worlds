import { describe, expect, it } from 'vitest';
import { placeWarning, type Face, type Slot } from '../../src/ui/placeWarning';

const VIEWS = [
  { width: 1280, height: 720 },
  { width: 844, height: 390 },
  { width: 667, height: 375 },
];
const box = { width: 170, height: 50 };

/** Whether the warning's box, centred at `at`, touches the face. */
const covers = (at: { x: number; y: number }, face: Face) =>
  Math.hypot(Math.max(Math.abs(face.x - at.x) - box.width / 2, 0), Math.max(Math.abs(face.y - at.y) - box.height / 2, 0)) <= face.r;

describe('where the Watcher’s warning goes', () => {
  it('never lies over the face, wherever it is and however near, and stays on screen', () => {
    for (const view of VIEWS)
      // Up to a face as wide as two thirds of the screen is tall: nose to nose.
      for (let r = 10; r <= view.height / 3; r += 10)
        for (let x = 0; x <= view.width; x += view.width / 40)
          for (let y = 0; y <= view.height; y += view.height / 30) {
            const face = { x, y, r };
            const at = placeWarning(face, view, box);
            expect(covers(at, face), JSON.stringify({ view, face, at })).toBe(false);
            expect(at.x - box.width / 2).toBeGreaterThanOrEqual(0);
            expect(at.x + box.width / 2).toBeLessThanOrEqual(view.width);
            expect(at.y - box.height / 2).toBeGreaterThanOrEqual(0);
            expect(at.y + box.height / 2).toBeLessThanOrEqual(view.height);
          }
  });

  it('stays where it was while that is clear, so it does not jump about', () => {
    const view = VIEWS[0];
    let last: Slot = 'above';
    const see = (face: Face) => (last = placeWarning(face, view, box, last).slot);
    expect(see({ x: 640, y: 400, r: 60 })).toBe('above');
    expect(see({ x: 640, y: 130, r: 60 })).toBe('below');
    expect(see({ x: 640, y: 300, r: 60 })).toBe('below');
  });

  it('goes back over or under the face as soon as it can', () => {
    const view = VIEWS[0];
    expect(placeWarning({ x: 640, y: 300, r: 60 }, view, box, 'left').slot).toBe('above');
    // Nose to nose, neither is clear, so it keeps to the side it was on.
    expect(placeWarning({ x: 640, y: 290, r: 240 }, view, box, 'right').slot).toBe('right');
  });

  it('has a place when there is no face to avoid', () => {
    expect(placeWarning(null, VIEWS[2], box).slot).toBe('above');
  });
});

describe('with things it must keep off', () => {
  it('moves away from a button it would have lain over', () => {
    const view = VIEWS[2];
    // Nothing to avoid: over the face. With a button there, somewhere else.
    const face = { x: 333, y: 250, r: 60 };
    const free = placeWarning(face, view, box);
    const button = { left: free.x - 40, top: free.y - 20, right: free.x + 40, bottom: free.y + 20 };
    const moved = placeWarning(face, view, box, 'above', [button]);
    expect(moved.slot).not.toBe(free.slot);
    const overlaps =
      moved.x - box.width / 2 < button.right && moved.x + box.width / 2 > button.left &&
      moved.y - box.height / 2 < button.bottom && moved.y + box.height / 2 > button.top;
    expect(overlaps).toBe(false);
  });

  it('keeps clear of the panels too when there is room, and gives them up when there is none', () => {
    const view = VIEWS[1];
    const face = { x: 420, y: 250, r: 40 };
    const plain = placeWarning(face, view, box);
    expect(plain.slot).toBe('above');
    // A panel where it would go moves it somewhere else that is clear of both.
    const panel = { left: plain.x - 100, right: plain.x + 100, top: plain.y - 40, bottom: plain.y + 40 };
    const moved = placeWarning(face, view, box, 'above', [], [panel]);
    expect(moved.slot).not.toBe('above');
    const overlaps = (at: { x: number; y: number }) =>
      at.x - box.width / 2 < panel.right && at.x + box.width / 2 > panel.left && at.y - box.height / 2 < panel.bottom && at.y + box.height / 2 > panel.top;
    expect(overlaps(moved)).toBe(false);
    expect(covers(moved, face)).toBe(false);
    // Panels everywhere: it still goes somewhere clear of the face, as before.
    const all = { left: 0, top: 0, right: view.width, bottom: view.height };
    const forced = placeWarning(face, view, box, 'above', [], [all]);
    expect(forced).toMatchObject({ slot: plain.slot });
    // Buttons are never given up.
    const button = { left: plain.x - 100, right: plain.x + 100, top: plain.y - 40, bottom: plain.y + 40 };
    expect(placeWarning(face, view, box, 'above', [button], [all]).slot).not.toBe('above');
  });
});
