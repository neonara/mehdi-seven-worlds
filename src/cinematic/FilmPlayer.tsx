/**
 * The opening film, played over the game while it loads. The video is the clock: the cinematic's store follows it, so
 * the village's loading gate, pause and skip work as they do for the drawn openings (CinematicPlayer.tsx).
 *
 * With `handoff` (New Game) it ends holding its last frame, whose painted "Click to enter" is a real button; skipped,
 * it lifts away to the same prompt over the village. Without it (title menu, `?cinematic`) it ends by fading out.
 *
 * Review aids: `?cinematic&at=42.5` shows that second and nothing moves, `&from=112` plays on from it.
 */
import { useEffect, useRef, useState } from 'react';
import { useVolumes } from '../core/audio/settings';
import { SoundSettings } from '../ui/SoundSettings';
import { useIsTouch, useMediaQuery } from '../ui/useMediaQuery';
import './cinematic.css';
import { FILM, filmUrl } from './film';
import { useCinematic } from './store';
import { parseAt } from './view';

const FADE_MS = 750;
/** A video driver can crash while decoding; the browser then decodes in software, if the film is opened again. */
const DECODE_RETRIES = 2;
const CONTROLS_MS = 4000;

const param = (name: string) => parseAt(new URLSearchParams(location.search).get(name));
const source = (touch: boolean) => import.meta.env.BASE_URL + filmUrl(touch, window.innerWidth * window.devicePixelRatio);

export interface FilmHandoff {
  /**
   * Starts the game. Called inside the press, for fullscreen and the mouse lock; the film then fades off it.
   * `titleShown`: entered from the film's last frame, which shows the game's title; false when it was skipped.
   */
  onPlay: (titleShown: boolean) => void;
  /** The village is built and showing underneath. */
  villageReady: boolean;
}

function Frozen({ at }: { at: number }) {
  const touch = useIsTouch();
  const [ready, setReady] = useState(false);
  return (
    <div className="cin" role="region" aria-label="Opening film, frozen frame" data-version="film" data-frozen="1" data-time={at} data-ready={ready ? '1' : '0'}>
      <video
        className="cin-film"
        src={source(touch)}
        muted
        playsInline
        preload="auto"
        onLoadedMetadata={(e) => void (e.currentTarget.currentTime = Math.min(at, FILM.duration - 0.05))}
        onSeeked={() => setReady(true)}
      />
    </div>
  );
}

function Playing({ onDone, handoff }: { onDone?: () => void; handoff?: FilmHandoff }) {
  const touch = useIsTouch();
  const portrait = useMediaQuery('(pointer: coarse) and (orientation: portrait)');
  const status = useCinematic((s) => s.status);
  const armed = useCinematic((s) => s.skipArmed > 0);
  const prompting = useCinematic((s) => s.time >= FILM.promptAt) && status !== 'skipped' && !!handoff;
  const { master, muted } = useVolumes();
  const [hidden, setHidden] = useState(() => document.hidden);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [controls, setControls] = useState(true);
  const [entered, setEntered] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const poke = useRef<number | undefined>(undefined);
  const retries = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;

  const touchControls = () => {
    setControls(true);
    window.clearTimeout(poke.current);
    poke.current = window.setTimeout(() => setControls(false), CONTROLS_MS);
  };

  // The film's own clock, followed once a frame. Its source is set here so that leaving really stops the download.
  useEffect(() => {
    const v = video.current!;
    const from = param('from') ?? 0;
    useCinematic.getState().start(from, FILM.duration);
    if (from > 0) v.addEventListener('loadedmetadata', () => void (v.currentTime = Math.min(from, FILM.duration - 0.05)), { once: true });
    v.src = source(touch);
    touchControls();
    // Otherwise Space or Enter would press the menu button that started us again.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1000;
      last = now;
      if (v.readyState >= 2 && !v.seeking) useCinematic.getState().follow(v.currentTime, dt);
      root.current?.setAttribute('data-time', useCinematic.getState().time.toFixed(2));
    };
    raf = requestAnimationFrame(frame);
    const onHidden = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(poke.current);
      document.removeEventListener('visibilitychange', onHidden);
      v.pause();
      v.removeAttribute('src');
      v.load();
    };
  }, []);

  // Held still while paused, while the page is hidden, or while the phone is upright (the rotate prompt covers us).
  const running = status === 'playing' && !hidden && !portrait && !blocked && !failed && !entered;
  useEffect(() => {
    const v = video.current!;
    if (!running) return v.pause();
    v.play().catch((error: unknown) => {
      // The browser wants a press before it will play sound (iPhones, or a page opened straight on the film).
      if (error instanceof DOMException && error.name === 'NotAllowedError') setBlocked(true);
    });
  }, [running, attempt]);

  useEffect(() => {
    video.current!.volume = master;
    video.current!.muted = muted;
  }, [master, muted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useCinematic.getState();
      // The prompt after the film belongs to the game: its keys are not ours.
      if (s.status !== 'playing' && s.status !== 'paused') return;
      const onControl = e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
      const skip = (e.code === 'Space' || e.code === 'Enter') && !onControl;
      if (e.code !== 'Escape' && e.code !== 'KeyP' && !skip) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (skip) s.requestSkip();
      else if (s.status === 'paused') s.resume();
      else s.pause();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Over: with the village underneath it waits for the press, otherwise it fades and goes.
  const leaving = entered || (!handoff && (status === 'ended' || status === 'skipped'));
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => done.current?.(), FADE_MS);
    return () => window.clearTimeout(t);
  }, [leaving]);

  const enter = () => {
    if (entered || !handoff?.villageReady) return;
    handoff.onPlay(status !== 'skipped');
    setEntered(true);
  };

  const { pause, resume, skipNow } = useCinematic.getState();
  const paused = status === 'paused';
  const skipped = status === 'skipped' && !!handoff;
  const help = touch ? 'Left thumb to move · drag on the right to look' : 'WASD / ZQSD or arrows to move · mouse to look · Esc pause';
  const enterText = touch ? 'Tap to begin' : 'Click to enter';

  return (
    <div
      ref={root}
      className={leaving ? 'cin leaving' : skipped ? 'cin handing' : 'cin'}
      role="region"
      aria-label="Opening film"
      data-version="film"
      data-handover={handoff ? 'village' : 'none'}
      data-status={status}
      onPointerMove={touchControls}
      onPointerDown={touchControls}
      style={skipped ? { background: 'transparent' } : undefined}
    >
      <div className="cin-stage">
        <video
          ref={video}
          className="cin-film"
          playsInline
          preload="auto"
          onWaiting={() => setBuffering(true)}
          onPlaying={() => setBuffering(false)}
          onEnded={() => useCinematic.getState().follow(FILM.duration, 0)}
          onError={() => {
            const v = video.current;
            if (!v?.error) return;
            if (v.error.code === MediaError.MEDIA_ERR_DECODE && retries.current < DECODE_RETRIES) {
              retries.current++;
              console.warn('The opening film stopped decoding; opening it again', v.error.message);
              const { time } = useCinematic.getState();
              v.addEventListener('loadedmetadata', () => void (v.currentTime = time), { once: true });
              v.load();
              setAttempt((n) => n + 1);
              return;
            }
            console.error('The opening film could not be played', v.error.message);
            setFailed(true);
          }}
        />
      </div>

      {(status === 'playing' || paused) && !prompting && (
        <>
          <div className={controls || paused ? 'cin-controls shown' : 'cin-controls'}>
            <button onClick={paused ? resume : pause}>{paused ? 'Resume' : 'Pause'}</button>
          </div>
          <button className="cin-skip" onClick={skipNow}>
            Skip
          </button>
        </>
      )}
      {armed && status === 'playing' && !prompting && <div className="cin-hint">Press Space again to skip</div>}
      {((buffering && running) || (prompting && !handoff?.villageReady)) && <div className="cin-buffering">…</div>}

      {/* The last frame has the words painted on it, so the button over it is the whole screen and has none of its own. */}
      {prompting && handoff?.villageReady && !leaving && !paused && (
        <>
          <button className="cin-film-enter" aria-label={enterText} ref={(el) => el?.focus({ preventScroll: true })} onClick={enter} />
          <p className="cin-film-help">{help}</p>
        </>
      )}
      {skipped && handoff?.villageReady && !leaving && (
        <section className="cin-enter" aria-label="Enter the village">
          <button ref={(el) => el?.focus({ preventScroll: true })} onClick={enter}>
            {enterText}
          </button>
          <p>{help}</p>
        </section>
      )}

      {paused && (
        <section className="screen" aria-label="Paused">
          <h2>Paused</h2>
          <div className="menu">
            <button onClick={resume}>Resume</button>
            <button onClick={skipNow}>Skip the opening</button>
          </div>
          <SoundSettings />
        </section>
      )}

      {blocked && status === 'playing' && (
        <section className="screen" aria-label="Play the opening">
          <button onClick={() => setBlocked(false)}>Play the opening</button>
        </section>
      )}

      {failed && !leaving && !skipped && (
        <section className="screen" role="alert">
          <h2>The opening could not be loaded</h2>
          <button onClick={skipNow}>Continue</button>
        </section>
      )}
    </div>
  );
}

/** `onDone` is called once the film has faded from the screen. */
export default function FilmPlayer({ onDone, handoff }: { onDone?: () => void; handoff?: FilmHandoff }) {
  const at = param('at');
  return at === null ? <Playing onDone={onDone} handoff={handoff} /> : <Frozen at={at} />;
}
