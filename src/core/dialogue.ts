/** One line at a time, in order, driven by frame time. No three.js or React. */

export interface DialogueState {
  current: string | null;
  /** Seconds left for the current line. */
  remaining: number;
  queue: readonly string[];
}

export const SILENCE: DialogueState = { current: null, remaining: 0, queue: [] };

/** Reading time for a subtitle. */
export const lineSeconds = (text: string) => Math.max(2.2, text.length * 0.065);

/**
 * Adds lines that are not already playing or waiting, so a repeated action
 * cannot stack the same speech. Urgent lines cut in; the interrupted line and
 * everything queued follow, so no story line is lost.
 */
export function say(state: DialogueState, ids: readonly string[], urgent = false): DialogueState {
  const fresh = ids.filter((id) => id !== state.current && !state.queue.includes(id));
  if (!fresh.length) return state;
  if (!urgent) return { ...state, queue: [...state.queue, ...fresh] };
  const interrupted = state.current ? [state.current] : [];
  return { current: null, remaining: 0, queue: [...fresh, ...interrupted, ...state.queue] };
}

/** `seconds` returns how long a line stays up. */
export function advance(state: DialogueState, dt: number, seconds: (id: string) => number): DialogueState {
  if (state.current && state.remaining > dt) return { ...state, remaining: state.remaining - dt };
  if (!state.current && !state.queue.length) return state;
  const [next, ...queue] = state.queue;
  return next ? { current: next, remaining: seconds(next), queue } : SILENCE;
}
