/** Which of Mehdi's hands are at something now. Written by handling.ts; it imports nothing, so anything may ask. */
export const hands = { left: false, right: false };
export const handsBusy = () => hands.left || hands.right;

/** What was asked for while the hand it needs was taking something. It is not lost: it happens once the hand is free. */
export const wanted = { attack: null as 'light' | 'heavy' | null, pull: false, torch: false, hurry: false };
export function forget() {
  wanted.attack = null;
  wanted.pull = wanted.torch = wanted.hurry = false;
}
