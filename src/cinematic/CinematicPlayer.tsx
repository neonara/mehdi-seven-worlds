/**
 * The opening cinematic, drawn. Opened with `?cinematic` in the address; nothing else shows it yet (the menu and the
 * game's flow are not connected to it). It is a plain overlay of pictures, light and text: no second WebGL canvas, and
 * every moving part is opacity or transform.
 *
 * Two versions: the revised opening (default) and the classic one, `?cinematic&version=classic`. The root carries
 * `data-version` so a review knows which it is watching.
 *
 * Review aids: `?cinematic&at=42.5` shows that second and nothing moves, `&from=112` plays on from that second,
 * `&captions=off` hides Mehdi's lines.
 *
 * Handover: when the game gives `onEnter`, the opening ends on the real village (it dissolves into it) and then shows
 * one prompt, "Click to enter" or "Tap to begin"; without it (title menu, `?cinematic`) it ends by fading to what is
 * underneath.
 * The root carries `data-ready="1"` once the pictures that frame needs are decoded.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SoundSettings } from '../ui/SoundSettings';
import { useIsTouch, useMediaQuery } from '../ui/useMediaQuery';
import './cinematic.css';
import { AnimeBehind, AnimeOver, AnimeTrail, Letterbox, Ribbon, SevenFx } from './AnimeFx';
import { PICTURES, VILLAGE_LAMP, scriptFor, type PictureId, type Script } from './script';
import { openCinematicAudio, type CinematicAudio } from './soundEngine';
import { useCinematic } from './store';
import { frameAt, POOL_COLD, stillLayout, type FrameState, type Viewport } from './timeline';
import {
  BACKDROP,
  belowCardTop,
  cardPlace,
  hexToRgba,
  isName,
  LIGHT_Y,
  lampScreen,
  lightPoint,
  nourLayout,
  nourPlacement,
  parseAt,
  poolBox,
  pushRatio,
  stillPlacement,
  stillsDue,
  type ScreenPoint,
} from './view';

const BASE = import.meta.env.BASE_URL;
/** Start fetching a picture this many seconds before it appears. */
const PRELOAD_LEAD = 12;
/** Wait for a picture that would show within this many seconds. */
const NEEDED_WITHIN = 0.4;
/** How long the controls stay up after the last touch or movement. */
const CONTROLS_SECONDS = 4;

const ALT: Record<PictureId, string> = {
  nour: 'Nour, a portrait',
  portrait: 'Mehdi, a close portrait',
  front: 'Mehdi, standing, facing us',
  profile: 'Mehdi, from the side, looking to the left',
  rear: 'Mehdi, from behind',
};

// ---- Pictures: fetched ahead, decoded before they are shown ----------------------------------------------------

type Load = 'loading' | 'ready' | 'failed';
const loads = new Map<PictureId, Load>();
const kept = new Map<PictureId, HTMLImageElement>();
const listeners = new Set<() => void>();
/** Counts every change, so a component that subscribes late still sees that something happened. */
let version = 0;

function settle(id: PictureId, state: Load) {
  loads.set(id, state);
  version++;
  listeners.forEach((f) => f());
}

function ensure(id: PictureId) {
  if (loads.has(id)) return;
  loads.set(id, 'loading');
  const img = new Image();
  img.decoding = 'async';
  img.src = BASE + PICTURES[id].url;
  kept.set(id, img);
  img.decode().then(
    () => settle(id, 'ready'),
    (error: unknown) => {
      console.error(`The opening could not load ${PICTURES[id].url}`, error);
      settle(id, 'failed');
    },
  );
}

/**
 * Re-renders when a picture finishes loading. Through useSyncExternalStore, which checks again once it has subscribed:
 * a picture that was already cached can finish before the component is listening.
 */
function useLoads() {
  useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => void listeners.delete(onChange);
    },
    () => version,
  );
}

const failedPictures = () => [...loads].filter(([, v]) => v === 'failed').map(([id]) => id);

function useViewport(): Viewport {
  const [v, set] = useState<Viewport>({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  useEffect(() => {
    const f = () => set({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return v;
}

/**
 * Nour's portrait, in the pool of light. The whole rectangle of the original picture, never drawn larger than its own
 * pixels, with no mask: only a soft glow round it. The pool lights her, so she dims with it and goes out with it.
 */
function NourPortrait({ nour, viewport }: { nour: NonNullable<FrameState['nour']>; viewport: Viewport }) {
  const layout = nourLayout(viewport);
  const at = nourPlacement(viewport, layout);
  const blur = layout.height * 0.14;
  return (
    <div
      className="cin-nour"
      data-nour="1"
      style={{
        left: at.left,
        top: at.top,
        width: layout.width,
        height: layout.height,
        opacity: nour.opacity,
        boxShadow: `0 0 ${blur}px ${blur * 0.3}px ${hexToRgba(nour.color, 0.55 * nour.glow)}`,
      }}
    >
      <img src={BASE + PICTURES.nour.url} alt={ALT.nour} draggable={false} />
      <div className="cin-dim" style={{ opacity: 1 - nour.brightness }} />
    </div>
  );
}

// ---- One frame ----------------------------------------------------------------------------------------------

/**
 * A light the viewer can tap or click. It answers with a ring, once per touch, and makes no sound. It is not a button:
 * it is left out of the keyboard and the reading order, so Space (which skips) and Tab are never taken from the opening.
 */
function TapLight({ x, size, color }: { x: number; size: number; color: string }) {
  const [taps, setTaps] = useState(0);
  return (
    <div
      className="cin-tap"
      aria-hidden="true"
      data-taps={taps}
      style={{ left: `${x * 100}%`, top: `${LIGHT_Y * 100}%` }}
      onPointerDown={(e) => {
        e.preventDefault();
        setTaps((n) => n + 1);
      }}
    >
      {taps > 0 && (
        <span
          key={taps}
          className="cin-pulse"
          style={{ width: size, height: size, borderColor: hexToRgba(color, 0.7) }}
        />
      )}
    </div>
  );
}

const POOL = (color: string) =>
  `radial-gradient(closest-side, ${hexToRgba(color, 0.95)}, ${hexToRgba(color, 0.5)} 40%, ${hexToRgba(color, 0.16)} 72%, ${hexToRgba(color, 0)})`;

function Stage({
  frame,
  viewport,
  script,
  lamp,
}: {
  frame: FrameState;
  viewport: Viewport;
  script: Script;
  /** Where the village's street lamp is on this screen, when the opening is handing over to the real village. */
  lamp: ScreenPoint | null;
}) {
  const pool = poolBox(viewport);
  const lightSize = Math.min(20, Math.max(10, viewport.height * 0.022));
  const fx = frame.effects;
  const warm = frame.pool.level * frame.pool.warmth;
  const cold = frame.pool.level * (1 - frame.pool.warmth);
  const poolStyle = (opacity: number, color: string) => ({
    left: pool.cx - pool.radius,
    top: pool.cy - pool.radius,
    width: pool.radius * 2,
    height: pool.radius * 2,
    opacity,
    background: POOL(color),
    ...(fx.breathe !== 1 ? { transform: `scale(${fx.breathe})` } : null),
  });

  return (
    <>
      {/* The empty pool of light beside Mehdi. It is warm, and goes cold as it fails. */}
      <div className="cin-layer cin-pool" style={poolStyle(warm, VILLAGE_LAMP)} />
      <div className="cin-layer cin-pool" style={poolStyle(cold, POOL_COLD)} />

      <AnimeBehind anime={fx.anime} viewport={viewport} warmth={frame.pool.warmth} />

      {frame.nour && loads.get('nour') === 'ready' && <NourPortrait nour={frame.nour} viewport={viewport} />}

      {frame.stills.map((s) => {
        if (loads.get(s.image) !== 'ready') return null;
        const image = PICTURES[s.image];
        const rest = stillLayout(image, viewport, 1, s.side);
        const at = stillPlacement(viewport, rest, s.side);
        return (
          <div
            key={s.image}
            className={s.side === 'center' ? 'cin-still centred' : 'cin-still'}
            style={{
              ['--backdrop' as string]: BACKDROP[s.image],
              left: at.left,
              top: at.top,
              width: rest.width,
              height: rest.height,
              opacity: s.opacity,
              transform: `scale(${pushRatio(s.image, viewport, s.push, s.side)})`,
            }}
          >
            <img src={BASE + image.url} alt={ALT[s.image]} draggable={false} />
            <div className="cin-dim" style={{ opacity: 1 - s.brightness }} />
          </div>
        );
      })}

      <div className="cin-layer cin-vignette" style={{ opacity: frame.edge }} />

      {fx.doorFlash > 0 && <div className="cin-layer cin-flash" style={{ opacity: fx.doorFlash }} />}

      {fx.thread &&
        (script.effects ? (
          <Ribbon
            thread={fx.thread}
            viewport={viewport}
            time={frame.time}
            lightXs={script.lights.map((l) => l.x)}
            config={script.effects.anime.seven.ribbon}
          />
        ) : (
          <div
            className="cin-layer cin-thread"
            style={{
              left: `${fx.thread.from * 100}%`,
              width: `${(fx.thread.to - fx.thread.from) * 100}%`,
              top: `${LIGHT_Y * 100}%`,
              opacity: fx.thread.opacity,
            }}
          />
        ))}

      {fx.ripples.map((r) => (
        <div
          key={r.id}
          className="cin-layer cin-ring"
          style={{
            left: `${r.x * 100}%`,
            top: `${LIGHT_Y * 100}%`,
            width: lightSize * (1 + r.progress * 9),
            height: lightSize * (1 + r.progress * 9),
            opacity: 0.5 * (1 - r.progress) ** 2,
            borderColor: r.color,
          }}
        />
      ))}

      {frame.doorLine > 0 && (
        <div
          className="cin-layer cin-door"
          style={{
            opacity: frame.doorLine,
            transform: `scaleX(${0.3 + frame.doorLine * 1.7})`,
          }}
        />
      )}

      <AnimeTrail anime={fx.anime} lamp={lamp} lightX={frame.lights[0].x} lightSize={lightSize} />

      {frame.lights.map((l, i) => {
        if (l.opacity <= 0) return null;
        // The first light is the village's lamp: it swells and glides to where that lamp is on this screen.
        const size = i === 0 ? lightSize * 1.5 * frame.handover.swell : lightSize;
        const at = i === 0 ? lightPoint(l.x, frame.handover.travel, lamp) : lightPoint(l.x, 0, null);
        return (
          <div
            key={l.id}
            className="cin-layer cin-light"
            style={{
              left: `${at.x * 100}%`,
              top: `${at.y * 100}%`,
              width: size,
              height: size,
              opacity: l.opacity,
              background: l.color,
              boxShadow: `0 0 ${size * 2.4}px ${size * 0.9}px ${hexToRgba(l.color, 0.55)}`,
            }}
          />
        );
      })}

      {fx.tappable &&
        frame.lights.map((l) =>
          l.opacity > 0.3 && frame.handover.travel === 0 ? (
            <TapLight key={l.id} x={l.x} size={lightSize} color={l.color} />
          ) : null,
        )}

      {script.effects && (
        <SevenFx
          anime={fx.anime}
          viewport={viewport}
          time={frame.time}
          lightXs={script.lights.map((l) => l.x)}
          config={script.effects.anime.seven}
        />
      )}

      <AnimeOver anime={fx.anime} viewport={viewport} lamp={lamp} lightX={frame.lights[0].x} lightSize={lightSize} />

      <Letterbox closed={fx.anime.letterbox} size={script.effects?.anime.letterbox.size ?? 0} />

      {frame.cards.map((c) => {
        const place = cardPlace(script.cards.find((x) => x.id === c.id)!);
        return (
          <p
            key={c.id}
            className={`cin-card ${c.tone} ${place}${isName(c.text) ? ' name' : ''}`}
            style={place === 'below' ? { opacity: c.opacity, top: belowCardTop(viewport) } : { opacity: c.opacity }}
          >
            {c.text}
          </p>
        );
      })}

      {frame.captions.length > 0 && (
        <div className={frame.stills.length > 0 ? 'cin-captions aside' : 'cin-captions'} aria-live="polite">
          {frame.captions.map((c) => (
            <p key={c.id} className={`cin-caption ${c.kind}`} style={{ opacity: c.opacity }}>
              {c.speaker && <b>{c.speaker.toUpperCase()}</b>}
              {c.text}
            </p>
          ))}
        </div>
      )}
    </>
  );
}

// ---- Review freeze-frame ------------------------------------------------------------------------------------

function Frozen({ at }: { at: number }) {
  const viewport = useViewport();
  useLoads();
  const captions = new URLSearchParams(location.search).get('captions') !== 'off';
  const script = scriptFor(location.search);
  const frame = frameAt(script, at, { captions });
  for (const s of frame.stills) ensure(s.image);
  if (frame.nour) ensure('nour');
  const ready =
    frame.stills.every((s) => loads.get(s.image) === 'ready') && (!frame.nour || loads.get('nour') === 'ready');
  return (
    <div
      className="cin"
      role="region"
      aria-label="Opening cinematic, frozen frame"
      data-frozen="1"
      data-version={script.version}
      data-time={at}
      data-ready={ready ? '1' : '0'}
      style={{ background: veilColor(frame.handover.veil) }}
    >
      <Stage frame={frame} viewport={viewport} script={script} lamp={null} />
    </div>
  );
}

// ---- Playing -------------------------------------------------------------------------------------------------

const veilColor = (veil: number) => `rgb(4 5 10 / ${Math.round(veil * 1000) / 10}%)`;

interface Handoff {
  /** The player pressed the prompt: the game begins. Its presence is what makes this opening end on the real village. */
  onEnter: () => void;
  /** The village is built and showing underneath. */
  villageReady: boolean;
}

function Playing({ onDone, handoff }: { onDone?: () => void; handoff?: Handoff }) {
  const viewport = useViewport();
  const script = useMemo(() => scriptFor(location.search), []);
  const touch = useIsTouch();
  const lamp = handoff ? lampScreen(viewport) : null;
  const villageReady = useRef(false);
  villageReady.current = handoff?.villageReady ?? true;
  const handsOver = !!handoff && !!script.handover;
  useLoads();
  const { time, status, captions, skipArmed } = useCinematic();
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const portrait = useMediaQuery('(pointer: coarse) and (orientation: portrait)');
  const [buffering, setBuffering] = useState(false);
  const [controls, setControls] = useState(true);
  const [gone, setGone] = useState(false);
  const hold = useRef(false);
  const poke = useRef<number | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const audio = useRef<CinematicAudio | null>(null);

  // Held still while the phone is upright (the rotate prompt covers us) or the page is hidden.
  hold.current = portrait;
  useEffect(() => {
    const f = () => void (hold.current = portrait || document.hidden);
    f();
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [portrait]);

  // The pool and her portrait lean a little towards the pointer. It is a CSS variable, not React state: nothing renders.
  const lean = (e: React.PointerEvent) => {
    const r = root.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return;
    root.current!.style.setProperty('--lean-x', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    root.current!.style.setProperty('--lean-y', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  };

  const touchControls = () => {
    setControls(true);
    window.clearTimeout(poke.current);
    poke.current = window.setTimeout(() => setControls(false), CONTROLS_SECONDS * 1000);
  };

  // The clock: one step per frame, never while held, paused or waiting for a picture.
  useEffect(() => {
    const store = useCinematic.getState();
    store.start(parseAt(new URLSearchParams(location.search).get('from')) ?? 0, script.duration);
    ensure('portrait');
    if (script.nour) ensure('nour');
    touchControls();
    // Focus leaves the menu button that started us: otherwise Space or Enter would press it again (and restart the
    // opening) instead of arming the skip.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    audio.current = openCinematicAudio(script);
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = (now - last) / 1000;
      last = now;
      const s = useCinematic.getState();
      // Sound goes quiet with the picture: paused, or held because the page is hidden or the phone upright.
      audio.current?.hold(s.status === 'paused' || hold.current);
      if (s.status !== 'playing') return;
      for (const id of stillsDue(script, s.time, PRELOAD_LEAD)) ensure(id);
      if (hold.current || failedPictures().length) return;
      // It must not dissolve into a village that is not there yet: it waits at the last dark moment.
      const village = handsOver && script.handover && s.time >= script.handover.veil[0] && !villageReady.current;
      const waiting = village || stillsDue(script, s.time, NEEDED_WITHIN).some((id) => loads.get(id) !== 'ready');
      setBuffering((b) => (b === waiting ? b : waiting));
      if (!waiting) {
        s.tick(dt);
        audio.current?.step(useCinematic.getState().time);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(poke.current);
      audio.current?.close();
      audio.current = null;
    };
  }, []);

  // Keyboard: Escape or P pauses, C switches captions, Space or Enter asks to skip (a second press does it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useCinematic.getState();
      // The prompt after the opening belongs to the game: its keys are not ours.
      if (s.status === 'ended' || s.status === 'skipped') return;
      const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        return s.status === 'paused' ? s.resume() : s.pause();
      }
      if (e.code === 'KeyC' && !onButton) {
        e.stopPropagation();
        if (!e.repeat) s.toggleCaptions();
        return;
      }
      if ((e.code === 'Space' || e.code === 'Enter') && !onButton) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) s.requestSkip();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const leaving = status === 'ended' || status === 'skipped';
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!leaving) return;
    // Handing over to the village: the opening stays (invisible) until the player presses the prompt, and its rain
    // goes on until the game's own rain takes over.
    if (handsOver) return;
    // Ended or skipped: the rain fades out now, not after the picture has gone.
    audio.current?.close();
    const fade = window.setTimeout(() => setGone(true), 750);
    return () => window.clearTimeout(fade);
  }, [leaving, handsOver]);
  // Gone from the screen: the app carries on (it unmounts this).
  useEffect(() => {
    if (gone) done.current?.();
  }, [gone]);
  if (gone) return null;

  const frame = frameAt(script, time, { captions, reducedMotion: reduced });
  const handing = leaving && handsOver;
  const paused = status === 'paused';
  const failed = failedPictures();
  const state = useCinematic.getState();

  return (
    <div
      ref={root}
      className={handing ? 'cin handing' : leaving ? 'cin leaving' : 'cin'}
      role="region"
      aria-label="Opening cinematic"
      data-version={script.version}
      data-handover={handsOver ? 'village' : 'none'}
      data-status={status}
      data-time={time.toFixed(2)}
      data-captions={captions ? 'on' : 'off'}
      onPointerMove={(e) => {
        touchControls();
        lean(e);
      }}
      onPointerDown={touchControls}
      style={{
        background: handing ? veilColor(0) : veilColor(frame.handover.veil),
        ['--drift' as string]: frame.effects.drift.toFixed(3),
        ['--shake-x' as string]: `${(frame.effects.anime.shake.x * viewport.height).toFixed(2)}px`,
        ['--shake-y' as string]: `${(frame.effects.anime.shake.y * viewport.height).toFixed(2)}px`,
        ['--lean-room' as string]: `${Math.round(Math.min(viewport.width, viewport.height) * 0.02)}px`,
      }}
    >
      <div className="cin-stage">
        <Stage frame={frame} viewport={viewport} script={script} lamp={lamp} />
      </div>
      {buffering && <div className="cin-buffering">…</div>}
      {skipArmed > 0 && <div className="cin-hint">Press Space again to skip</div>}

      {handing && handoff?.villageReady && (
        <section className="cin-enter" aria-label="Enter the village">
          <button ref={(el) => el?.focus({ preventScroll: true })} onClick={() => handoff.onEnter()}>
            {touch ? 'Tap to begin' : 'Click to enter'}
          </button>
          <p>
            {touch
              ? 'Left thumb to move · drag on the right to look'
              : 'WASD / ZQSD or arrows to move · mouse to look · Esc pause'}
          </p>
        </section>
      )}

      {!handing && (
        <>
          <div className={controls || paused ? 'cin-controls shown' : 'cin-controls'}>
            <button onClick={() => (paused ? state.resume() : state.pause())}>{paused ? 'Resume' : 'Pause'}</button>
            <button aria-pressed={captions} onClick={() => state.toggleCaptions()}>
              Captions: {captions ? 'on' : 'off'}
            </button>
          </div>
          <button className="cin-skip" onClick={() => state.skipNow()}>
            Skip
          </button>
        </>
      )}

      {paused && (
        <section className="screen" aria-label="Paused">
          <h2>Paused</h2>
          <div className="menu">
            <button onClick={() => state.resume()}>Resume</button>
            <button aria-pressed={captions} onClick={() => state.toggleCaptions()}>
              Captions: {captions ? 'on' : 'off'}
            </button>
            <button onClick={() => state.skipNow()}>Skip the opening</button>
          </div>
          <SoundSettings />
        </section>
      )}

      {failed.length > 0 && !leaving && (
        <section className="screen" role="alert">
          <h2>The opening could not be loaded</h2>
          <p>{failed.map((id) => PICTURES[id].url).join(', ')}</p>
          <button onClick={() => state.skipNow()}>Continue</button>
        </section>
      )}
    </div>
  );
}

/** `onDone` is called once the opening has played out or been skipped and has faded from the screen. */
export default function CinematicPlayer({ onDone, handoff }: { onDone?: () => void; handoff?: Handoff }) {
  const at = parseAt(new URLSearchParams(location.search).get('at'));
  return at === null ? <Playing onDone={onDone} handoff={handoff} /> : <Frozen at={at} />;
}
