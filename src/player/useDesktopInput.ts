import { useEffect } from 'react';
import { useApp } from '../core/appStore';
import { activeWorld, hasCombat } from '../core/activeWorld';
import { worldActions } from '../core/worldActions';
import { addLook, input, resetInput } from '../core/input';
import { useLoadout } from '../levels/level01/loadout';
import { buyBazooka } from '../levels/level01/shop';
import { takeFind } from '../levels/level01/finds';
import { takePipe } from '../levels/level01/melee';
import { inIntro, useGame } from '../levels/level01/story/store';
import { PIPE_ENABLED, SLOTS_ENABLED } from './arms/preview';
import { PLAYER } from './player.config';
import { useMap } from '../ui/mapStore';
import { isMapKey } from './shortcuts';
import { justOpened, openJournal, pause, requestPointerLock, resume } from './session';

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight',
  // C crouches. Ctrl does too, but the browser keeps Ctrl+W for itself.
  'KeyC', 'ControlLeft', 'ControlRight',
]);

const gameCanvas = () => document.querySelector<HTMLCanvasElement>('.game-canvas canvas');

export function useDesktopInput() {
  useEffect(() => {
    const playing = () => useApp.getState().phase === 'playing';
    let dragging = false;
    let wasLocked = false;

    // Every key and mouse event says whether Shift is down. Trusting that rather
    // than its own key press keeps running when Shift was already held as play
    // began, or all through a pause.
    const syncShift = (held: boolean) => {
      if (held) input.keys.add('ShiftLeft');
      else {
        input.keys.delete('ShiftLeft');
        input.keys.delete('ShiftRight');
      }
    };

    // Ctrl crouches, and Ctrl+W closes the tab: walking forward while crouched
    // must ask before it throws the game away.
    const guard = (e: BeforeUnloadEvent) => {
      if (input.keys.has('ControlLeft') || input.keys.has('ControlRight')) e.preventDefault();
    };

    const keyDown = (e: KeyboardEvent) => {
      const { phase } = useApp.getState();
      const press = !e.repeat;
      // Escape while locked is consumed by the browser and arrives as pointerlockchange.
      const escape = e.code === 'Escape' || e.code === 'KeyP';
      const closes = (phase === 'paused' && escape) || (phase === 'journal' && (escape || e.code === 'KeyJ'));
      if (closes && press && !justOpened()) return resume();
      if (phase !== 'playing') return;
      if (escape) return pause();
      // Crouched, E, F and the rest must play the game and not the browser.
      if (e.ctrlKey) e.preventDefault();
      syncShift(e.shiftKey);
      if (e.code === 'KeyE') input.use = true;
      // Actions happen once per press, never by holding a key down while walking.
      // Worlds after the first register what their keys do in worldActions; weapons are shared by every world with a fight in it.
      if (press && activeWorld() !== 1) {
        if (worldActions.key?.(e.code)) return e.preventDefault();
        if (e.code === 'KeyE') return void worldActions.use?.();
        if (e.code === 'KeyF') return void worldActions.torch?.();
        if (SLOTS_ENABLED && hasCombat(activeWorld())) {
          if (e.code === 'KeyR') return void (input.reload = true);
          const slot = /^(?:Digit|Numpad)([123])$/.exec(e.code)?.[1];
          if (slot) return useLoadout.getState().choose(Number(slot) - 1);
        }
        if (e.code === 'KeyH') return void worldActions.heal?.();
        if (e.code === 'Space' || e.code === 'Enter') worldActions.dismiss?.();
        if (e.code === 'KeyV') return void (input.dodge = true);
        if (isMapKey(e)) return useMap.getState().toggle();
        if (e.code === 'Space') {
          e.preventDefault();
          input.jump = true;
          return;
        }
      } else if (press) {
        const game = useGame.getState();
        if (e.code === 'KeyE') return void (takePipe() || takeFind() || game.act());
        if (e.code === 'KeyF') return game.torch();
        if (e.code === 'KeyH') return game.heal();
        if (e.code === 'KeyG') return void (input.freeze = true);
        if (e.code === 'KeyV') return void (input.dodge = true);
        if (SLOTS_ENABLED && e.code === 'KeyR') return void (input.reload = true);
        if (SLOTS_ENABLED && (e.code === 'Digit1' || e.code === 'Numpad1')) return useLoadout.getState().choose(0);
        if (SLOTS_ENABLED && (e.code === 'Digit2' || e.code === 'Numpad2')) return useLoadout.getState().choose(1);
        if (SLOTS_ENABLED && (e.code === 'Digit3' || e.code === 'Numpad3')) return useLoadout.getState().choose(2);
        if (SLOTS_ENABLED && (e.code === 'Digit4' || e.code === 'Numpad4')) return useLoadout.getState().choose(3);
        if (SLOTS_ENABLED && e.code === 'KeyB') return void buyBazooka();
        if (isMapKey(e)) return useMap.getState().toggle();
        if (e.code === 'KeyJ') return openJournal();
        // During the opening, Space and Enter skip it. Afterwards Space jumps.
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (inIntro(game.dialogue)) return game.skipIntro();
          if (e.code === 'Space') input.jump = true;
          return;
        }
      }
      if (!GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      input.keys.add(e.code);
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') input.use = false;
      input.keys.delete(e.code);
      syncShift(e.shiftKey);
    };
    const mouseDown = (e: MouseEvent) => {
      if (!playing() || e.target !== gameCanvas()) return;
      dragging = true;
      // World 2 has the pipe alone, and only for a part of it: any other click there just takes the mouse.
      if (!hasCombat(activeWorld())) {
        if (!document.pointerLockElement) requestPointerLock();
        else if ((e.button === 0 || e.button === 2) && worldActions.strikes?.()) input.attack = e.button === 0 ? 'light' : 'heavy';
        return;
      }
      // A held left button is the trigger of a firearm; the pipe takes the same press as a swing.
      if (e.button === 0 && document.pointerLockElement) input.fire = input.pulled = true;
      // The right button held is the scope, for a weapon that has one.
      if (e.button === 2 && document.pointerLockElement) input.scope = true;
      // Left swings, right swings hard.
      const swing = PIPE_ENABLED && (e.button === 0 || e.button === 2) ? (e.button === 0 ? 'light' : 'heavy') : null;
      if (document.pointerLockElement) {
        if (swing) input.attack = swing;
        return;
      }
      // A click that takes the mouse back (after a pause, or another window) is not a
      // swing. If the browser refuses the mouse, or cannot say, it is one.
      const taken = requestPointerLock();
      if (!swing) return;
      if (!taken) input.attack = swing;
      else void taken.then((locked) => !locked && playing() && (input.attack = swing));
    };
    const menu = (e: MouseEvent) => PIPE_ENABLED && playing() && e.preventDefault();
    const mouseUp = (e: MouseEvent) => {
      dragging = false;
      if (e.button === 0) input.fire = false;
      if (e.button === 2) input.scope = false;
    };
    const mouseMove = (e: MouseEvent) => {
      if (!playing()) return;
      syncShift(e.shiftKey);
      if (!(document.pointerLockElement || dragging)) return;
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

    window.addEventListener('beforeunload', guard);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('mousedown', mouseDown);
    window.addEventListener('mouseup', mouseUp);
    window.addEventListener('mousemove', mouseMove);
    window.addEventListener('contextmenu', menu);
    window.addEventListener('blur', pause);
    document.addEventListener('pointerlockchange', lockChange);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('beforeunload', guard);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
      window.removeEventListener('mousemove', mouseMove);
      window.removeEventListener('contextmenu', menu);
      window.removeEventListener('blur', pause);
      document.removeEventListener('pointerlockchange', lockChange);
      document.removeEventListener('visibilitychange', hidden);
      resetInput();
    };
  }, []);
}
