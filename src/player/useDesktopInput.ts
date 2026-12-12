import { useEffect } from 'react';
import { useApp } from '../core/appStore';
import { addLook, input, resetInput } from '../core/input';
import { PLAYER } from './player.config';

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight',
]);

const gameCanvas = () => document.querySelector<HTMLCanvasElement>('.game-canvas canvas');

/** Must be called from a click or key press. Browsers may refuse; drag-to-look still works then. */
export function requestPointerLock() {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  const request: unknown = gameCanvas()?.requestPointerLock?.();
  if (request instanceof Promise) request.catch(() => {});
}

function pause() {
  resetInput();
  if (useApp.getState().phase === 'playing') useApp.getState().setPhase('paused');
  if (document.pointerLockElement) document.exitPointerLock();
}

export function useDesktopInput() {
  useEffect(() => {
    const playing = () => useApp.getState().phase === 'playing';
    let dragging = false;
    let wasLocked = false;

    const keyDown = (e: KeyboardEvent) => {
      // Escape while locked is consumed by the browser and arrives as pointerlockchange.
      if (e.code === 'Escape' && playing()) return pause();
      if (!playing() || !GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      input.keys.add(e.code);
    };
    const keyUp = (e: KeyboardEvent) => input.keys.delete(e.code);
    const mouseDown = (e: MouseEvent) => {
      if (!playing() || e.target !== gameCanvas()) return;
      dragging = true;
      if (!document.pointerLockElement) requestPointerLock();
    };
    const mouseUp = () => (dragging = false);
    const mouseMove = (e: MouseEvent) => {
      if (!playing() || !(document.pointerLockElement || dragging)) return;
      addLook(e.movementX, e.movementY, PLAYER.mouseSensitivity);
    };
    const lockChange = () => {
      if (document.pointerLockElement) wasLocked = true;
      else if (wasLocked) {
        wasLocked = false;
        pause();
      }
    };
    const hidden = () => document.hidden && pause();

    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('mousedown', mouseDown);
    window.addEventListener('mouseup', mouseUp);
    window.addEventListener('mousemove', mouseMove);
    window.addEventListener('blur', pause);
    document.addEventListener('pointerlockchange', lockChange);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
      window.removeEventListener('mousemove', mouseMove);
      window.removeEventListener('blur', pause);
      document.removeEventListener('pointerlockchange', lockChange);
      document.removeEventListener('visibilitychange', hidden);
      resetInput();
    };
  }, []);
}
