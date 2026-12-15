/** Where the Watcher's warning goes so that it never lies over its face. Pure. */

/** The face on screen, in pixels: a circle. */
export interface Face {
  x: number;
  y: number;
  r: number;
}

export type Slot = 'above' | 'below' | 'left' | 'right';

interface Size {
  width: number;
  height: number;
}

/** Something else on screen that the warning must not lie over, such as a touch button. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GAP = 12;

function centre(slot: Slot, face: Face, view: Size, box: Size) {
  const middle = Math.max(view.height * 0.2, Math.min(view.height * 0.65, face.y));
  if (slot === 'above') return { x: view.width / 2, y: view.height * 0.17 };
  if (slot === 'below') return { x: view.width / 2, y: view.height * 0.64 };
  const aside = face.r + box.width / 2 + GAP;
  return { x: face.x + (slot === 'left' ? -aside : aside), y: middle };
}

function clear(at: { x: number; y: number }, face: Face, view: Size, box: Size, avoid: readonly Rect[]) {
  if (at.x - box.width / 2 < 0 || at.x + box.width / 2 > view.width) return false;
  const [l, r, t, b] = [at.x - box.width / 2, at.x + box.width / 2, at.y - box.height / 2, at.y + box.height / 2];
  if (avoid.some((o) => l < o.right + GAP / 2 && r > o.left - GAP / 2 && t < o.bottom + GAP / 2 && b > o.top - GAP / 2)) return false;
  // The nearest point of the box to the face's centre.
  const dx = Math.max(Math.abs(face.x - at.x) - box.width / 2, 0);
  const dy = Math.max(Math.abs(face.y - at.y) - box.height / 2, 0);
  return Math.hypot(dx, dy) > face.r + GAP / 2;
}

/**
 * The box's centre. Over or under the face, where it was last if that is still
 * clear; beside it only while neither is. `avoid` must be kept clear (the touch buttons); `panels` (the objective,
 * the bars, the clock) are kept clear too when there is a place that clears them as well, and given up if not.
 */
export function placeWarning(
  face: Face | null,
  view: Size,
  box: Size,
  last: Slot = 'above',
  avoid: readonly Rect[] = [],
  panels: readonly Rect[] = [],
) {
  const at = face ?? { x: -1e6, y: -1e6, r: 0 };
  const order: Slot[] = ['above', 'below', 'left', 'right'];
  if (last === 'below') order.unshift('below');
  else if (last === 'left' || last === 'right') order.splice(2, 0, last);
  const free = (s: Slot, keep: readonly Rect[]) => clear(centre(s, at, view, box), at, view, box, keep);
  const slot = order.find((s) => free(s, [...avoid, ...panels])) ?? order.find((s) => free(s, avoid)) ?? 'above';
  return { slot, ...centre(slot, at, view, box) };
}
