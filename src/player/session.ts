/** Moving between play, pause and the journal, shared by keyboard, touch and menus. */
import { useApp } from '../core/appStore';
import { resetInput } from '../core/input';

/**
 * Must be called from a click or key press. Browsers may refuse; drag-to-look still works then.
 * Resolves to whether the mouse was taken, where the browser says so; null where it does not.
 */
export function requestPointerLock(): Promise<boolean> | null {
  if (window.matchMedia('(pointer: coarse)').matches) return null;
  const request: unknown = document.querySelector<HTMLCanvasElement>('.game-canvas canvas')?.requestPointerLock?.();
  return request instanceof Promise ? request.then(() => true, () => false) : null;
}

let openedAt = 0;

function hold(phase: 'paused' | 'journal') {
  resetInput();
  if (useApp.getState().phase !== 'playing') return;
  openedAt = performance.now();
  useApp.getState().setPhase(phase);
  if (document.pointerLockElement) document.exitPointerLock();
}

export const pause = () => hold('paused');
export const openJournal = () => hold('journal');

/** One press of Escape must not both open and close a menu. Buttons need no such guard. */
export const justOpened = () => performance.now() - openedAt < 250;

export function resume() {
  useApp.getState().setPhase('playing');
  requestPointerLock();
}

/** Phones: take the whole screen and hold landscape where the browser allows it (iPhone does not). */
export function goFullscreen() {
  if (!window.matchMedia('(pointer: coarse)').matches) return;
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  document.documentElement
    .requestFullscreen?.()
    .then(() => orientation.lock?.('landscape'))
    .catch(() => {});
}
