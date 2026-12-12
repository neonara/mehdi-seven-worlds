import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { useApp } from '../core/appStore';
import { assetUrl, loadImage } from '../core/assets';
import { requestPointerLock, useDesktopInput } from '../player/useDesktopInput';
import { ErrorScreen, LoadingScreen, PauseMenu, ReadyScreen, TitleScreen } from '../ui/Screens';
import { RotatePrompt, TouchControls } from '../ui/TouchControls';
import { useIsTouch } from '../ui/useMediaQuery';

const importGame = () => import('./GameCanvas');
const GameCanvas = lazy(importGame);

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
  const isTouch = useIsTouch();
  useDesktopInput();

  const newGame = useCallback(async () => {
    const { setPhase, setProgress, fail } = useApp.getState();
    setPhase('loading');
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
    useApp.getState().setProgress(1);
    useApp.getState().setPhase('ready');
  }, []);

  const play = useCallback(() => {
    useApp.getState().setPhase('playing');
    requestPointerLock();
  }, []);

  return (
    <main className="app">
      {started && (
        <GameErrorBoundary>
          <Suspense fallback={null}>
            <GameCanvas onReady={onReady} />
          </Suspense>
        </GameErrorBoundary>
      )}
      {phase === 'title' && <TitleScreen backdrop={assetUrl('UI_BACKDROP')} onNewGame={newGame} />}
      {phase === 'loading' && <LoadingScreen />}
      {phase === 'ready' && <ReadyScreen isTouch={isTouch} onStart={play} />}
      {phase === 'playing' && isTouch && <TouchControls />}
      {phase === 'playing' && !isTouch && (
        <p className="hint">WASD / ZQSD to move · Shift to run · Esc to pause</p>
      )}
      {phase === 'paused' && <PauseMenu isTouch={isTouch} onResume={play} />}
      {phase === 'error' && <ErrorScreen />}
      <RotatePrompt />
    </main>
  );
}
