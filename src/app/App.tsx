import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../core/appStore';
import { assetUrl, loadImage } from '../core/assets';
import { installAudioUnlock } from '../core/audio/context';
import { strikePlayer } from '../levels/level01/danger';
import { NO_WEBGL_MESSAGE, probeGpu } from '../core/gpu';
import { resetInput } from '../core/input';
import type { Save } from '../levels/level01/story/save';
import { readSave, useGame } from '../levels/level01/story/store';
import { goFullscreen, requestPointerLock, resume } from '../player/session';
import { useDesktopInput } from '../player/useDesktopInput';
import { useVitals } from '../player/vitals';
import { useBell } from '../levels/level01/bell';
import { useScore } from '../levels/level01/score';
import { useArsenal } from '../levels/level01/arsenal';
import { useLoadout } from '../levels/level01/loadout';
import { directorDebug } from '../levels/level01/director/debug';
import { Ending } from '../ui/Ending';
import { FpsMeter } from '../ui/FpsMeter';
import { Hud } from '../ui/Hud';
import { Journal } from '../ui/Journal';
import { ErrorScreen, GameOver, LoadingScreen, PauseMenu, ReadyScreen, TitleScreen, WorldsScreen } from '../ui/Screens';
import { RotatePrompt, TouchControls } from '../ui/TouchControls';
import { useMap } from '../ui/mapStore';
import { useIsTouch } from '../ui/useMediaQuery';
import { HitFlash, LowHealth } from '../ui/Vitals';

const importGame = () => import('./GameCanvas');
const GameCanvas = lazy(importGame);

const query = new URLSearchParams(location.search);
const NavBench = lazy(() => import('../ui/NavBench'));
const AudioDebug = lazy(() => import('../ui/AudioDebug'));
const Practice = lazy(() => import('../ui/Practice'));

/** Catches a failed chunk download, a missing WebGL context or a render crash. */
class GameErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  componentDidCatch(error: Error) {
    useApp.getState().fail(error.message);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function App() {
  const phase = useApp((s) => s.phase);
  const [started, setStarted] = useState(false);
  const sceneReady = useRef(false);
  const loadStart = useRef(0);
  const isTouch = useIsTouch();
  useDesktopInput();
  // Sound may only start once the player has touched the page.
  useEffect(installAudioUnlock, []);

  /** Starts the level from a checkpoint, or from the beginning. */
  const begin = useCallback(async (save?: Save | null) => {
    const { setPhase, setProgress, fail } = useApp.getState();
    // Say so up front rather than failing inside the renderer after a download.
    if (probeGpu() === null) return fail(NO_WEBGL_MESSAGE);
    resetInput();
    if (save) useGame.getState().resume(save);
    else useGame.getState().newGame();
    if (sceneReady.current) return setPhase('ready');
    setPhase('loading');
    loadStart.current = performance.now();
    try {
      // Three real steps: game code, images, then the first rendered frame.
      let done = 0;
      const step = () => setProgress(++done / 3);
      await Promise.all([importGame().then(step), loadImage('UI_BACKDROP').then(step)]);
      setStarted(true);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  }, []);

  const onReady = useCallback(() => {
    sceneReady.current = true;
    useApp.setState({ loadMs: performance.now() - loadStart.current });
    useApp.getState().setProgress(1);
    useApp.getState().setPhase('ready');
  }, []);

  const play = useCallback(() => {
    goFullscreen();
    useApp.getState().setPhase('playing');
    requestPointerLock();
  }, []);

  // A locked mouse cannot press buttons, so every screen but the game gives it back.
  useEffect(() => {
    if (phase !== 'playing' && document.pointerLockElement) document.exitPointerLock();
  }, [phase]);

  // Keep the place and play time when the player pauses or leaves the page.
  useEffect(() => {
    if (phase === 'paused' || phase === 'journal') useGame.getState().checkpoint();
  }, [phase]);

  useEffect(() => {
    if (!query.has('debug')) return;
    window.__story = useGame;
    window.__vitals = useVitals;
    window.__score = useScore;
    window.__strike = strikePlayer;
    window.__bell = useBell;
    window.__arsenal = useArsenal;
    window.__loadout = useLoadout;
    window.__director = directorDebug();
  }, []);

  const save = phase === 'title' ? readSave() : null;

  return (
    <main className={isTouch ? 'app touch-ui' : 'app'}>
      {started && (
        <GameErrorBoundary>
          <Suspense fallback={null}>
            <GameCanvas onReady={onReady} />
          </Suspense>
        </GameErrorBoundary>
      )}
      {phase === 'title' && (
        <TitleScreen
          backdrop={assetUrl('UI_BACKDROP')}
          isTouch={isTouch}
          onNewGame={() => begin()}
          onContinue={save ? () => begin(save) : undefined}
        />
      )}
      {phase === 'worlds' && <WorldsScreen onPlay={() => begin(readSave())} />}
      {phase === 'loading' && <LoadingScreen />}
      {phase === 'ready' && <ReadyScreen isTouch={isTouch} onStart={play} />}
      <HitFlash />
      <LowHealth />
      <Hud isTouch={isTouch} />
      {phase === 'playing' && isTouch && <TouchControls />}
      {phase === 'paused' && (
        <PauseMenu
          isTouch={isTouch}
          onResume={resume}
          onMap={() => {
            useMap.getState().show();
            resume();
          }}
          onRestart={() => begin()}
          onMenu={() => useApp.getState().setPhase('title')}
        />
      )}
      {phase === 'journal' && <Journal />}
      {phase === 'over' && <GameOver onRetry={() => begin()} onMenu={() => useApp.getState().setPhase('title')} />}
      {query.has('practice') && (
        <Suspense fallback={null}>
          <Practice />
        </Suspense>
      )}
      {phase === 'complete' && <Ending />}
      {phase === 'error' && <ErrorScreen />}
      {query.has('fps') && <FpsMeter />}
      {query.has('navbench') && (
        <Suspense fallback={null}>
          <NavBench />
        </Suspense>
      )}
      {query.has('audiodebug') && (
        <Suspense fallback={null}>
          <AudioDebug />
        </Suspense>
      )}
      <RotatePrompt />
    </main>
  );
}
