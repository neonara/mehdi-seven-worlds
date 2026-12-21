/**
 * The anime-style layer of the revised opening, drawn. Everything is a plain element moved with opacity and transform (the
 * thread is one small SVG), made of light only: no artwork, no text and no sound. It draws what `animeAt` says and nothing
 * else, so with reduced motion (which gives it nothing) none of it is on the page.
 *
 * Three parts: `AnimeBehind` goes under the pictures (shafts, petals, the thread, which passes behind both of them),
 * `AnimeOver` over them (stars round her portrait, streaks, speed lines, the heartbeat, the finale's tail and burst), and
 * `Letterbox` for the bars, which sit under the cards.
 */
import type { AnimeState } from './anime';
import type { SevenConfig } from './script';
import { VILLAGE_LAMP } from './script';
import { mixHex, type Viewport } from './timeline';
import {
  LIGHT_Y,
  ribbonOffset,
  HAND,
  belowCardTop,
  bezierAt,
  fateCurve,
  handPose,
  handTip,
  hexToRgba,
  lightPoint,
  mehdiPoint,
  nourLayout,
  nourPlacement,
  poolBox,
  type ScreenPoint,
} from './view';

const PETAL_WARM: readonly [string, string] = ['#ffe6c8', '#ffab88'];
const PETAL_COLD: readonly [string, string] = ['#c4d0ea', '#8b9fc6'];
/** The thread: warm rose-gold while her light lasts, pale blue as it fails. */
const FATE_WARM = '#ffb08a';
const FATE_COLD = '#a9bde6';

interface Props {
  anime: AnimeState;
  viewport: Viewport;
}

/** Shafts, petals, speed lines and the thread of fate: under her portrait and Mehdi's pictures. */
export function AnimeBehind({ anime, viewport, warmth }: Props & { warmth: number }) {
  const unit = viewport.height * 0.022;
  const petalA = mixHex(PETAL_COLD[0], PETAL_WARM[0], warmth);
  const petalB = mixHex(PETAL_COLD[1], PETAL_WARM[1], warmth);
  const f = anime.fate;
  const mehdi = mehdiPoint(viewport);
  const door = { x: viewport.width / 2, y: viewport.height / 2 };
  const speedAnchor = (a: 'mehdi' | 'door') => (a === 'mehdi' ? mehdi : door);
  // Her name sits under her portrait, centred on the pool.
  const nameAnchor = { x: poolBox(viewport).cx, y: belowCardTop(viewport) + viewport.height * 0.05 };
  const handAnchor = (a: AnimeState) =>
    a.hand ? handTip(handPose(viewport, a.hand.reach, a.hand.letGo, a.hand.tremble)) : a.bursts.some((b) => b.anchor === 'hand') ? handTip(handPose(viewport, 1, 1, 0)) : null;
  return (
    <>
      {anime.rays.opacity > 0.002 && (
        <div
          className="cin-layer cin-rays"
          style={{
            opacity: anime.rays.opacity,
            transform: `translateX(${anime.rays.sway * viewport.width * 0.012}px) rotate(-18deg)`,
          }}
        />
      )}

      {/* Behind both pictures: the lines show only in the dark, and never cross her face or his. */}
      {anime.speed.map((s) => {
        const at = speedAnchor(s.anchor);
        const w = viewport.width * 1.5;
        const h = viewport.height * 1.5;
        // Lines that rush in start wide and close up on him; lines that burst out start small and open past the screen.
        const scale = s.mode === 'in' ? 1.3 - 0.3 * s.progress : 0.85 + 0.4 * s.progress;
        return (
          <div
            key={s.id}
            className="cin-layer cin-speed"
            data-mode={s.mode}
            style={{
              left: at.x - w / 2,
              top: at.y - h / 2,
              width: w,
              height: h,
              opacity: s.opacity,
              transform: `rotate(${(s.progress * 6).toFixed(2)}deg) scale(${scale.toFixed(3)})`,
            }}
          />
        );
      })}


      {f && <Fate fate={f} viewport={viewport} />}

      {/* Petals thrown out of her name as she appears, and out of the hand as it lets go. Behind her portrait, so none cross it. */}
      {anime.bursts.map((b) => {
        const at = b.anchor === 'name' ? nameAnchor : handAnchor(anime);
        if (!at) return null;
        const a = mixHex(PETAL_COLD[0], PETAL_WARM[0], b.warmth);
        const c = mixHex(PETAL_COLD[1], PETAL_WARM[1], b.warmth);
        return b.petals.map((p, i) => (
          <div
            key={`${b.id}.${i}`}
            className="cin-layer cin-petal"
            data-burst={b.id}
            style={{
              left: at.x + p.dx * viewport.height,
              top: at.y + p.dy * viewport.height,
              width: unit * p.size,
              height: unit * p.size * 0.62,
              opacity: p.opacity,
              background: `linear-gradient(135deg, ${a}, ${c})`,
              transform: `translate(-50%, -50%) rotate(${p.rot.toFixed(1)}deg)`,
            }}
          />
        ));
      })}

      {anime.petals.map((p) => (
        <div
          key={p.id}
          className="cin-layer cin-petal"
          style={{
            left: `${p.x * 100}%`,
            top: `${p.y * 100}%`,
            width: unit * p.size,
            height: unit * p.size * 0.62,
            opacity: p.opacity,
            background: `linear-gradient(135deg, ${petalA}, ${petalB})`,
            transform: `translate(-50%, -50%) rotate(${p.rot.toFixed(1)}deg)`,
          }}
        />
      ))}
    </>
  );
}

/** The thread of fate: a glowing line from her to him, drawn on as two pieces of one path so that it can part. */
function Fate({ fate, viewport }: { fate: NonNullable<AnimeState['fate']>; viewport: Viewport }) {
  const [p0, p1, p2, p3] = fateCurve(viewport, fate.sway);
  const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
  const color = mixHex(FATE_COLD, FATE_WARM, fate.warmth);
  // `pathLength` 1: a dash is a share of the whole thread. The first piece is [0, a], the second [b, 1].
  const first = Math.max(0, Math.min(1, fate.a));
  const second = fate.b === null ? null : Math.max(0, Math.min(1, fate.b));
  const pieces = (width: number, alpha: number) => (
    <>
      <path
        d={d}
        pathLength={1}
        fill="none"
        stroke={hexToRgba(color, alpha)}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={`${first} ${1 - first}`}
      />
      {second !== null && second < 1 && (
        <path
          d={d}
          pathLength={1}
          fill="none"
          stroke={hexToRgba(color, alpha)}
          strokeWidth={width}
          strokeLinecap="round"
          strokeDasharray={`0 ${second} ${1 - second} 0`}
        />
      )}
    </>
  );
  // The bead at the thread's growing end, while it is still being drawn out.
  const tip = fate.b === null && first < 0.995 ? bezierAt([p0, p1, p2, p3], first) : null;
  const cut = fate.snap !== null ? bezierAt([p0, p1, p2, p3], fate.cut) : null;
  const unit = viewport.height * 0.01;
  return (
    <svg
      className="cin-layer cin-fate"
      width={viewport.width}
      height={viewport.height}
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      style={{ left: 0, top: 0, opacity: fate.opacity }}
      aria-hidden="true"
    >
      {pieces(9, 0.2)}
      {pieces(2.2, 1)}
      {tip && <circle cx={tip.x} cy={tip.y} r={unit * 0.55} fill={hexToRgba('#fff1dc', 0.95)} />}
      {cut &&
        SNAP_SPARKS.map(([angle, far], i) => {
          const s = fate.snap!;
          const run = unit * far * (1 - (1 - s) ** 2);
          return (
            <circle
              key={i}
              cx={cut.x + Math.cos(angle) * run}
              cy={cut.y + Math.sin(angle) * run}
              r={unit * 0.28 * (1 - s)}
              fill={hexToRgba('#fff1dc', 1 - s)}
            />
          );
        })}
    </svg>
  );
}

/**
 * A hand of light: a dark silhouette with a rim of her light on the side that faces her. Plain outline, no detail: it is
 * not anyone's hand in particular. Drawn in its own space (see HAND in view.ts) and turned about its wrist.
 */
const HAND_PATH =
  'M 42 340 L 42 190 C 40 170 34 150 28 134 C 18 124 6 108 4 92 C 4 84 14 82 18 90 C 22 98 28 108 34 112 ' +
  'C 33 90 36 60 38 40 C 38 26 53 26 53 40 C 53 52 53 70 54 84 C 54 60 55 30 56 14 C 56 0 71 0 71 14 ' +
  'C 71 30 71 60 71 80 C 72 60 73 40 74 28 C 74 16 88 16 88 28 C 88 44 88 64 88 82 ' +
  'C 89 70 91 58 93 50 C 93 40 105 40 105 52 C 105 70 104 100 98 124 C 94 140 90 160 88 190 L 88 340 Z';

function Hand({ hand, viewport }: { hand: NonNullable<AnimeState['hand']>; viewport: Viewport }) {
  const pose = handPose(viewport, hand.reach, hand.letGo, hand.tremble);
  const rim = mixHex(FATE_COLD, FATE_WARM, hand.warmth);
  return (
    <svg
      className="cin-layer cin-hand"
      aria-hidden="true"
      viewBox={`0 0 ${HAND.width} ${HAND.height}`}
      style={{
        left: pose.wrist.x - HAND.pivot.x * pose.scale,
        top: pose.wrist.y - HAND.pivot.y * pose.scale,
        width: HAND.width * pose.scale,
        height: HAND.height * pose.scale,
        opacity: hand.opacity,
        transformOrigin: `${HAND.pivot.x * pose.scale}px ${HAND.pivot.y * pose.scale}px`,
        transform: `rotate(${pose.rot.toFixed(2)}deg)`,
      }}
    >
      <defs>
        {/* Her light falls on the left edge (the side towards her) and has gone by the middle of the hand. */}
        <linearGradient id="cin-hand-rim" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="110" y2="0">
          <stop offset="0" stopColor={rim} stopOpacity="1" />
          <stop offset="0.55" stopColor={rim} stopOpacity="0.18" />
          <stop offset="1" stopColor={rim} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={HAND_PATH} fill="rgb(6 8 14 / 94%)" />
      <path d={HAND_PATH} fill="none" stroke="url(#cin-hand-rim)" strokeWidth="5" strokeLinejoin="round" opacity="0.35" />
      <path d={HAND_PATH} fill="none" stroke="url(#cin-hand-rim)" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/** Eight sparks when the thread parts: [direction in radians, how far, in 1% of the screen's height]. */
const SNAP_SPARKS: ReadonlyArray<readonly [number, number]> = [
  [0.2, 5.2], [1.1, 3.6], [1.9, 5.8], [2.7, 4.1], [3.5, 5.4], [4.3, 3.8], [5.0, 5.9], [5.8, 4.4],
];

/** Stars, streaks, speed lines, the heartbeat, and the finale's tail and burst: over the pictures. */
export function AnimeOver({
  anime,
  viewport,
  lamp,
  lightX,
  lightSize,
}: Props & {
  /** Where the village's lamp is on this screen, when the opening is handing over to it. */
  lamp: ScreenPoint | null;
  /** The first light's resting place across the screen, and its resting size in pixels. */
  lightX: number;
  lightSize: number;
}) {
  const pool = poolBox(viewport);
  const layout = nourLayout(viewport);
  const nour = nourPlacement(viewport, layout);
  const nourCentre = { x: nour.left + layout.width / 2, y: nour.top + layout.height / 2 };
  const star = viewport.height * 0.04;
  const arrival = lightPoint(lightX, 1, lamp);
  const streakAnchor = (a: 'pool' | 'lamp') =>
    a === 'pool' ? { x: pool.cx, y: pool.cy } : { x: arrival.x * viewport.width, y: arrival.y * viewport.height };

  return (
    <>
      {anime.hand && <Hand hand={anime.hand} viewport={viewport} />}

      {anime.heartbeat > 0.003 && <div className="cin-layer cin-beat" style={{ opacity: anime.heartbeat }} />}

      {anime.sparkles.map((s) => (
        <div
          key={s.id}
          className="cin-layer cin-star"
          style={{
            left: nourCentre.x + s.dx * layout.width,
            top: nourCentre.y + s.dy * layout.height,
            width: star,
            height: star,
            opacity: s.opacity,
            transform: `translate(-50%, -50%) rotate(${s.rot.toFixed(1)}deg) scale(${s.scale.toFixed(3)})`,
          }}
        />
      ))}

      {anime.streaks.map((s) => {
        const at = streakAnchor(s.anchor);
        return (
          <div
            key={s.id}
            className="cin-layer cin-streak"
            style={{
              left: at.x,
              top: at.y,
              width: viewport.width * 0.95,
              opacity: s.opacity,
              transform: `translate(-50%, -50%) scaleX(${(0.12 + 0.88 * s.grow).toFixed(3)})`,
            }}
          />
        );
      })}

      {anime.burst !== null && (
        <Burst
          progress={anime.burst}
          x={arrival.x * viewport.width}
          y={arrival.y * viewport.height}
          size={lightSize * 1.5}
        />
      )}
    </>
  );
}

/** The first light's ghosts while it travels: a tail that thins out behind it. */
export function AnimeTrail({
  anime,
  lamp,
  lightX,
  lightSize,
}: {
  anime: AnimeState;
  lamp: ScreenPoint | null;
  lightX: number;
  lightSize: number;
}) {
  return (
    <>
      {anime.trail.map((g, i) => {
        const at = lightPoint(lightX, g.travel, lamp);
        const size = lightSize * 1.5 * g.size;
        return (
          <div
            key={i}
            className="cin-layer cin-light"
            style={{
              left: `${at.x * 100}%`,
              top: `${at.y * 100}%`,
              width: size,
              height: size,
              opacity: g.opacity,
              background: VILLAGE_LAMP,
              boxShadow: `0 0 ${size * 2}px ${size * 0.7}px ${hexToRgba(VILLAGE_LAMP, 0.4)}`,
            }}
          />
        );
      })}
    </>
  );
}

const BURST_RAYS = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324];

/** Rays and a ring, thrown out once as the first light becomes the lamp. */
function Burst({ progress, x, y, size }: { progress: number; x: number; y: number; size: number }) {
  const reach = size * 7;
  const out = 1 - (1 - progress) ** 3;
  return (
    <div
      className="cin-layer cin-burst"
      style={{ left: x, top: y, opacity: (1 - progress) ** 1.5, transform: `rotate(${(progress * 14).toFixed(2)}deg)` }}
    >
      {BURST_RAYS.map((a, i) => (
        <div
          key={a}
          className="cin-burst-ray"
          style={{
            height: reach * (i % 2 === 0 ? 1 : 0.62) * out,
            transform: `rotate(${a}deg)`,
          }}
        />
      ))}
      <div
        className="cin-burst-ring"
        style={{ width: size * (1 + out * 9), height: size * (1 + out * 9) }}
      />
    </div>
  );
}

/** The bars that close in over the Keeper's part of the story. */
export function Letterbox({ closed, size }: { closed: number; size: number }) {
  if (closed <= 0.001) return null;
  const bar = `${size * 100}%`;
  return (
    <>
      <div className="cin-layer cin-bar top" style={{ height: bar, transform: `scaleY(${closed.toFixed(3)})` }} />
      <div className="cin-layer cin-bar bottom" style={{ height: bar, transform: `scaleY(${closed.toFixed(3)})` }} />
    </>
  );
}

// ---- The seven lights ------------------------------------------------------------------------------------------

/**
 * The thread that joins the lights: not a straight line but a ribbon of light that swings in an arc between each pair, always
 * passing through the lights themselves. It is the `.cin-thread` of the earlier opening, drawn as a curve; its state (how far
 * it has grown, how bright) is unchanged.
 */
export function Ribbon({
  thread,
  viewport,
  time,
  lightXs,
  config,
}: {
  thread: { from: number; to: number; opacity: number };
  viewport: Viewport;
  time: number;
  lightXs: readonly number[];
  config: SevenConfig['ribbon'];
}) {
  const x0 = thread.from * viewport.width;
  const x1 = thread.to * viewport.width;
  const width = Math.max(1, x1 - x0);
  const pad = viewport.height * (config.swing + 0.02);
  const y = LIGHT_Y * viewport.height;
  const steps = Math.max(8, Math.round(width / 14));
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const px = x0 + (width * i) / steps;
    const py = y + ribbonOffset(lightXs, px / viewport.width, time, config.swing, config.speed) * viewport.height;
    d += `${i === 0 ? 'M' : 'L'} ${(px - x0).toFixed(1)} ${(py - (y - pad)).toFixed(1)} `;
  }
  const shown = Math.min(1, thread.opacity * 2.8);
  return (
    <svg
      className="cin-layer cin-thread"
      aria-hidden="true"
      width={width}
      height={pad * 2}
      viewBox={`0 0 ${width} ${pad * 2}`}
      style={{ left: x0, top: y - pad, opacity: shown, overflow: 'visible' }}
    >
      <path d={d} fill="none" stroke="rgb(190 210 255 / 28%)" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="rgb(226 235 255 / 95%)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Pillars of light, key fragments, pulses along the thread, and the sparks the cold lights give to the first. */
export function SevenFx({
  anime,
  viewport,
  time,
  lightXs,
  config,
}: {
  anime: AnimeState;
  viewport: Viewport;
  time: number;
  lightXs: readonly number[];
  config: SevenConfig;
}) {
  const s = anime.seven;
  if (!s) return null;
  const W = viewport.width;
  const H = viewport.height;
  const y = LIGHT_Y * H;
  const onRibbon = (x: number) => y + ribbonOffset(lightXs, x, time, config.ribbon.swing, config.ribbon.speed) * H;
  const shardH = H * config.shard.size;
  return (
    <>
      {s.pillars.map((p) => (
        <div
          key={p.id}
          className="cin-layer cin-pillar"
          style={{
            left: p.x * W,
            top: y - H * config.pillar.height,
            height: H * config.pillar.height,
            opacity: p.opacity,
            transform: `translateX(-50%) scaleY(${p.rise.toFixed(3)})`,
            background: `linear-gradient(to top, ${hexToRgba(p.color, 0.9)}, ${hexToRgba(p.color, 0.25)} 45%, ${hexToRgba(p.color, 0)})`,
            boxShadow: `0 0 14px 3px ${hexToRgba(p.color, 0.25)}`,
          }}
        />
      ))}

      {s.shards.map((sh) => (
        <div
          key={sh.id}
          className="cin-layer cin-shard"
          style={{
            left: sh.x * W,
            top: y - H * config.shard.lift + sh.bob * H,
            width: shardH * 0.62,
            height: shardH,
            opacity: sh.opacity,
            ['--tint' as string]: sh.tint,
            background: `radial-gradient(closest-side, ${hexToRgba(sh.tint, 0.5)}, ${hexToRgba(sh.tint, 0)})`,
          }}
        >
          <i style={{ transform: `scaleX(${sh.turn.toFixed(3)})`, background: `linear-gradient(160deg, #fff, ${sh.tint} 60%, ${hexToRgba(sh.tint, 0.55)})` }} />
        </div>
      ))}

      {s.packets.map((p, i) => (
        <div
          key={i}
          className="cin-layer cin-packet"
          style={{ left: p.x * W, top: onRibbon(p.x), opacity: p.opacity }}
        />
      ))}

      {s.flare > 0.01 && (
        <div
          className="cin-layer cin-flare"
          style={{
            left: lightXs[0] * W,
            top: y,
            width: H * 0.3,
            height: H * 0.3,
            opacity: s.flare * 0.75,
            transform: `translate(-50%, -50%) scale(${(0.7 + 0.5 * s.flare).toFixed(3)})`,
          }}
        />
      )}

      {s.sparks.map((sp) => {
        const x = sp.from + (sp.to - sp.from) * sp.u;
        const lift = Math.sin(Math.PI * sp.u) * H * 0.045;
        return (
          <div
            key={sp.id}
            className="cin-layer cin-spark"
            style={{ left: x * W, top: onRibbon(x) - lift, opacity: sp.opacity }}
          />
        );
      })}
    </>
  );
}
