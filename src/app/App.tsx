import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { FILM } from '../cinematic/film';
import { cinematicEnabled, openingVersion, readOpening, sceneMayMount, shouldPlayOpening, type Entry } from '../cinematic/flow';
import { useApp } from '../core/appStore';
import { useWorld } from '../core/activeWorld';
import { isUnlocked } from '../core/worlds';
import { resumeQuest, startQuest } from '../levels/level02/quest/store';
import { HarbourEnding, HarbourOver } from '../levels/level02/HarbourEnding';
import { resumeWard, startWard } from '../levels/level03/store';
import { WardEnding, WardOver } from '../levels/level03/WardEnd';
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
/** World 2's HUD, fetched only when World 2 is entered. */
const HarbourHud = lazy(() => import('../levels/level02/HarbourHud'));
/** World 3's HUD, likewise. */
const WardHud = lazy(() => import('../levels/level03/WardHud'));
// The opening cinematic: its own chunk, fetched only when it is going to play (New Game, Watch the opening, ?cinematic).
const CinematicPlayer = lazy(() => import('../cinematic/CinematicPlayer'));
const FilmPlayer = lazy(() => import('../cinematic/FilmPlayer'));
/** The film is the opening; `?version=nour` and `?version=classic` bring back the drawn ones. */
const isFilm = openingVersion(location.search) === 'film';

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
  /** The world whose scene is mounted, once loading has reached it; null before the first load. */
  const [started, setStarted] = useState<number | null>(null);
  // The opening over the top of whatever is loading underneath. `?cinematic` mounts it by itself, for review.
  // `village` is true when the opening is the way into the game (it ends on the real village and its own prompt), false when
  // it is only being watched (the title menu, `?cinematic`): that one ends by fading back to what is underneath.
  const [opening, setOpening] = useState<{ id: number; village: boolean } | null>(() =>
    cinematicEnabled(location.search) ? { id: 0, village: false } : null,
  );
  const openings = useRef(0);
  /** True from the moment the opening is asked for until it has left the screen. */
  const openingActive = useRef(false);
  const sceneReady = useRef(false);
  /** The world being played: its HUD and screens show. Its scene is mounted by `load`. */
  const world = useWorld((s) => s.number);
  const loadStart = useRef(0);
  const isTouch = useIsTouch();
  useDesktopInput();
  // Sound may only start once the player has touched the page.
  useEffect(installAudioUnlock, []);

  /** Loads the active world's scene, unless it is already there. */
  const load = useCallback(async () => {
    const { setPhase, setProgress, fail } = useApp.getState();
    if (sceneReady.current) return setPhase('ready');
    setPhase('loading');
    loadStart.current = performance.now();
    try {
      // Three real steps: game code, images, then the first rendered frame.
      let done = 0;
      const step = () => setProgress(++done / 3);
      await Promise.all([importGame().then(step), loadImage('UI_BACKDROP').then(step)]);
      // Building the village freezes the picture for a moment, so under the opening it waits for the dark beat.
      if (openingActive.current) {
        const { useCinematic } = await import('../cinematic/store');
        await sceneMayMount(useCinematic, () => openingActive.current, isFilm ? FILM.sceneMountAt : undefined);
      }
      // Mounted (or remounted, for another world) only now that loading is under way, so its first frame reports here.
      setStarted(useWorld.getState().number);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  }, []);

  /** Makes `number` the active world; a different one than is mounted must be loaded afresh. */
  const enter = useCallback((number: number) => {
    if (useWorld.getState().number !== number) {
      sceneReady.current = false;
      useWorld.getState().enter(number);
    }
  }, []);

  /** Starts World 1 from a checkpoint, or from the beginning. */
  const begin = useCallback(
    async (save?: Save | null) => {
      // Say so up front rather than failing inside the renderer after a download.
      if (probeGpu() === null) return useApp.getState().fail(NO_WEBGL_MESSAGE);
      resetInput();
      enter(1);
      if (save) useGame.getState().resume(save);
      else useGame.getState().newGame();
      return load();
    },
    [enter, load],
  );

  /** Starts World 2 (Step A) at the gate, or continues it from its saved checkpoint. */
  const beginHarbour = useCallback(
    async (mode: 'new' | 'continue' = 'new') => {
      if (probeGpu() === null) return useApp.getState().fail(NO_WEBGL_MESSAGE);
      resetInput();
      enter(2);
      if (mode === 'new' || !resumeQuest()) startQuest();
      return load();
    },
    [enter, load],
  );

  /** Starts World 3 in the courtyard, or continues it from its saved checkpoint. Never before World 2 is complete. */
  const beginWard = useCallback(
    async (mode: 'new' | 'continue' = 'new') => {
      if (!isUnlocked(3)) return;
      if (probeGpu() === null) return useApp.getState().fail(NO_WEBGL_MESSAGE);
      resetInput();
      enter(3);
      if (mode === 'new' || !resumeWard()) startWard();
      return load();
    },
    [enter, load],
  );

  /** Plays the opening if the flow says this way in should. The game loads underneath it either way. */
  const playOpening = useCallback((entry: Entry) => {
    if (!shouldPlayOpening({ entry, enabled: true, setting: readOpening(), hasSave: readSave() !== null })) return;
    openingActive.current = true;
    setOpening({ id: ++openings.current, village: entry !== 'watch' });
  }, []);

  // Whatever went wrong while it played, the player must see it.
  useEffect(() => {
    if (phase === 'error') {
      openingActive.current = false;
      setOpening(null);
    }
  }, [phase]);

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
    // World 1's checkpoint only: another world must never write over World 1's save.
    if ((phase === 'paused' || phase === 'journal') && useWorld.getState().number === 1) useGame.getState().checkpoint();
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
      {started !== null && (
        <GameErrorBoundary>
          <Suspense fallback={null}>
            <GameCanvas key={started} onReady={onReady} />
          </Suspense>
        </GameErrorBoundary>
      )}
      {phase === 'title' && (
        <TitleScreen
          backdrop={assetUrl('UI_BACKDROP')}
          isTouch={isTouch}
          onNewGame={() => {
            playOpening('new-game');
            void begin();
          }}
          onContinue={save ? () => begin(save) : undefined}
          onWatchOpening={() => playOpening('watch')}
        />
      )}
      {phase === 'worlds' && (
        <WorldsScreen
          onPlay={(number, mode) => {
            if (number === 2) return void beginHarbour(mode);
            if (number === 3) return void beginWard(mode);
            if (number !== 1) return;
            playOpening('worlds');
            void begin(readSave());
          }}
        />
      )}
      {phase === 'loading' && <LoadingScreen world={world} />}
      {/* Under the opening the prompt is the opening's own, so the game's Ready screen is not shown as well. */}
      {phase === 'ready' && !opening?.village && <ReadyScreen isTouch={isTouch} onStart={play} world={world} />}
      <HitFlash />
      <LowHealth />
      {world === 1 && <Hud isTouch={isTouch} />}
      {world === 2 && (
        <Suspense fallback={null}>
          <HarbourHud isTouch={isTouch} />
        </Suspense>
      )}
      {world === 3 && (
        <Suspense fallback={null}>
          <WardHud isTouch={isTouch} />
        </Suspense>
      )}
      {phase === 'playing' && isTouch && <TouchControls />}
      {phase === 'paused' && (
        <PauseMenu
          isTouch={isTouch}
          world={world}
          onResume={resume}
          onMap={() => {
            useMap.getState().show();
            resume();
          }}
          onRestart={() => (world === 3 ? beginWard('new') : world === 2 ? beginHarbour('new') : begin())}
          onMenu={() => useApp.getState().setPhase('title')}
        />
      )}
      {phase === 'journal' && <Journal />}
      {phase === 'over' &&
        (world === 3 ? (
          <WardOver onMenu={() => useApp.getState().setPhase('title')} />
        ) : world === 2 ? (
          <HarbourOver onMenu={() => useApp.getState().setPhase('title')} />
        ) : (
          <GameOver onRetry={() => begin()} onMenu={() => useApp.getState().setPhase('title')} />
        ))}
      {query.has('practice') && (
        <Suspense fallback={null}>
          <Practice />
        </Suspense>
      )}
      {phase === 'complete' && (world === 3 ? <WardEnding /> : world === 2 ? <HarbourEnding /> : <Ending />)}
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
      {opening && isFilm && (
        <Suspense fallback={null}>
          <FilmPlayer
            key={opening.id}
            onDone={() => {
              openingActive.current = false;
              setOpening(null);
            }}
            handoff={
              opening.village
                ? {
                    villageReady: phase === 'ready',
                    onPlay: (titleShown) => {
                      if (titleShown) useGame.getState().dropTitle();
                      play();
                    },
                  }
                : undefined
            }
          />
        </Suspense>
      )}
      {opening && !isFilm && (
        <Suspense fallback={null}>
          <CinematicPlayer
            key={opening.id}
            onDone={() => {
              openingActive.current = false;
              setOpening(null);
            }}
            handoff={
              opening.village
                ? {
                    villageReady: phase === 'ready',
                    // The same entry as the Ready screen's button: it must run inside the press, for fullscreen and the mouse lock.
                    onEnter: () => {
                      play();
                      openingActive.current = false;
                      setOpening(null);
                    },
                  }
                : undefined
            }
          />
        </Suspense>
      )}
      <RotatePrompt />
    </main>
  );
}
