/**
 * The anime-style layer of the revised opening, as numbers. Pure like the rest of the timeline: the same script and second
 * always give the same state, nothing reads a clock or draws anything, and the petals' and stars' places come from a fixed
 * seed, so seeking to any second agrees with playing up to it. AnimeFx.tsx turns these numbers into light on the screen.
 */
import type { AnimeConfig } from './script';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const windowed = (t: number, from: number, to: number, fadeIn: number, fadeOut: number) => {
  if (t < from || t > to) return 0;
  return Math.min(fadeIn > 0 ? smooth((t - from) / fadeIn) : 1, fadeOut > 0 ? smooth((to - t) / fadeOut) : 1);
};
const frac = (x: number) => x - Math.floor(x);

/** A small fixed-seed generator (mulberry32): the same numbers every time. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PetalState {
  id: string;
  /** Fractions of the screen, 0 to 1 from the left and from the top. */
  x: number;
  y: number;
  /** Degrees. */
  rot: number;
  /** 1 is the usual petal; the screen's height sets how big that is. */
  size: number;
  opacity: number;
}

export interface SparkleState {
  id: string;
  /** Offsets from the centre of her portrait, in widths and heights of it. They always lie outside the picture. */
  dx: number;
  dy: number;
  scale: number;
  opacity: number;
  rot: number;
}

export interface StreakState {
  id: string;
  anchor: 'pool' | 'lamp';
  /** How much of its full length is drawn, 0 to 1. */
  grow: number;
  opacity: number;
}

/** The thread from her to him. `a` and `b` are shares of its length: one piece is [0, a], the other [b, 1]. */
export interface FateState {
  a: number;
  /** Null until it snaps. */
  b: number | null;
  opacity: number;
  /** 1 is the warm lamp colour of the pool, 0 is cold. */
  warmth: number;
  /** -1 to 1: how the thread sways. */
  sway: number;
  /** Where along the thread it parts, as a share of its length. */
  cut: number;
  /** 0 to 1 over the burst of sparks at the break; null before and after. */
  snap: number | null;
}

export interface SpeedState {
  id: string;
  mode: 'in' | 'out';
  anchor: 'mehdi' | 'door';
  /** 0 to 1 over its time. */
  progress: number;
  opacity: number;
}

export interface TrailState {
  /** How far the first light had travelled when this ghost of it was left behind. */
  travel: number;
  opacity: number;
  /** Share of the light's size. */
  size: number;
}

/** The hand of light. `reach` is 0 off the screen to 1 at its resting reach; `letGo` is 0 held to 1 gone. */
export interface HandState {
  reach: number;
  letGo: number;
  opacity: number;
  warmth: number;
  /** Degrees of tremble, small. */
  tremble: number;
}

/** One petal of a burst: its place is an offset from the burst's anchor, in screen heights. */
export interface BurstPetalState {
  dx: number;
  dy: number;
  rot: number;
  size: number;
  opacity: number;
}

export interface BurstState {
  id: string;
  anchor: 'name' | 'hand';
  warmth: number;
  petals: BurstPetalState[];
}

export interface PillarState {
  id: string;
  x: number;
  color: string;
  /** 0 to 1: how far up it has risen. */
  rise: number;
  opacity: number;
}

export interface ShardState {
  id: string;
  x: number;
  tint: string;
  opacity: number;
  /** How wide it is drawn as it turns on its axis, 0.12 to 1. */
  turn: number;
  /** Shares of the screen's height: how far it has bobbed. */
  bob: number;
}

export interface SevenState {
  pillars: PillarState[];
  shards: ShardState[];
  /** Pulses along the thread: `x` is a fraction of the screen's width, along the thread from the first light. */
  packets: { x: number; opacity: number }[];
  /** Sparks on their way from a cold light to the first: `from` and `to` are the lights' x, `u` how far they have gone. */
  sparks: { id: string; from: number; to: number; u: number; opacity: number }[];
  /** 0 to 1: how much the first light flares as the others arrive. */
  flare: number;
}

export interface AnimeState {
  seven: SevenState | null;
  petals: PetalState[];
  hand: HandState | null;
  bursts: BurstState[];
  rays: { opacity: number; sway: number };
  sparkles: SparkleState[];
  streaks: StreakState[];
  fate: FateState | null;
  speed: SpeedState[];
  /** 0 to 1: the edges' glow with each beat. */
  heartbeat: number;
  /** 0 open, 1 closed: how far the bars have closed in. */
  letterbox: number;
  /** In shares of the screen's height. */
  shake: { x: number; y: number };
  trail: TrailState[];
  /** 0 to 1 over the burst as the first light arrives; null before and after. */
  burst: number | null;
}

export const NO_ANIME: AnimeState = {
  seven: null,
  petals: [],
  hand: null,
  bursts: [],
  rays: { opacity: 0, sway: 0 },
  sparkles: [],
  streaks: [],
  fate: null,
  speed: [],
  heartbeat: 0,
  letterbox: 0,
  shake: { x: 0, y: 0 },
  trail: [],
  burst: null,
};

/** What the layer needs to know about the rest of the frame. */
export interface AnimeContext {
  /** The pool's light now, 0 to 1 (it dips with each flicker, so everything that is lit by her follows it). */
  poolLevel: number;
  poolWarmth: number;
  /** The first light's journey to the lamp, 0 to 1. */
  travel: number;
  /** The seven lights as they are now: where, how bright, how bright they get at most, and when they appeared. */
  lights: readonly { x: number; opacity: number; peak: number; appears: number }[];
  /** The line that joins the lights: from, to (shares of the width) and opacity; null when it is not there. */
  thread: { from: number; to: number; opacity: number } | null;
}

const PETAL_SEED = 0x1d0c7;
const SPARKLE_SEED = 0x57a2;
const BURST_SEED = 0x9b17;

/** One beat of the heart: a strong thump, then a softer one a third of a second later. */
export function beat(phaseSeconds: number): number {
  const thump = (at: number, width: number) => Math.exp(-(((phaseSeconds - at) / width) ** 2));
  return Math.min(1, thump(0.05, 0.07) + 0.6 * thump(0.33, 0.08));
}

export function animeAt(cfg: AnimeConfig, t: number, ctx: AnimeContext): AnimeState {
  const level = clamp01(ctx.poolLevel);

  // ---- Petals: carried right to left, from Mehdi's side to hers. Faster and colder once her light begins to fail.
  const petalEnv = windowed(t, cfg.petals.from, cfg.petals.to, cfg.petals.fadeIn, cfg.petals.fadeOut);
  const petals: PetalState[] = [];
  if (petalEnv > 0) {
    const f = cfg.petals.fall;
    const clock = t < f.from ? t : f.from + (t - f.from) * f.speed;
    const r = rng(PETAL_SEED);
    for (let i = 0; i < cfg.petals.count; i++) {
      const x0 = 0.05 + r() * 0.9;
      const y0 = -0.1 + r() * 0.6;
      const period = 11 + r() * 8;
      const phase = r() * period;
      const sway = r() * Math.PI * 2;
      const spin = (r() < 0.5 ? -1 : 1) * (200 + r() * 260);
      const size = 0.8 + r() * 0.9;
      const reach = 0.6 + r() * 0.8;
      const u = frac((clock + phase) / period);
      const life = Math.sin(Math.PI * u) ** 0.7;
      const opacity = petalEnv * life * 0.8;
      if (opacity < 0.01) continue;
      petals.push({
        id: `petal.${i}`,
        x: x0 + 0.3 - 0.6 * u + 0.025 * Math.sin(2 * Math.PI * (u * 2.3) + sway),
        y: y0 + 0.5 * reach * u + 0.03 * Math.sin(2 * Math.PI * (u * 3.1) + sway * 2),
        rot: sway * 57.3 + spin * u,
        size,
        opacity,
      });
    }
  }

  // ---- Light shafts, lit by the pool.
  const rc = cfg.rays;
  const rayEnv = windowed(t, rc.from, rc.to, rc.fadeIn, rc.fadeOut);
  const rays = { opacity: rc.peak * rayEnv * level, sway: Math.sin((2 * Math.PI * t) / 11) };

  // ---- Stars round her portrait: twinkle one after another, never on the picture itself.
  const sparkleEnv = windowed(t, cfg.sparkles.from, cfg.sparkles.to, 3, 4) * clamp01(level * 1.4);
  const sparkles: SparkleState[] = [];
  if (sparkleEnv > 0) {
    const r = rng(SPARKLE_SEED);
    for (let i = 0; i < cfg.sparkles.count; i++) {
      const angle = r() * Math.PI * 2;
      // Between 0.62 and 0.95 of the portrait's size from its centre, along a rounded square: always clear of the picture.
      const reach = 0.62 + r() * 0.33;
      const dx = Math.max(-0.85, Math.min(0.85, Math.cos(angle) * reach * 1.3));
      const dy = Math.sin(angle) * reach * 1.15;
      const outside = Math.abs(dx) > 0.55 || Math.abs(dy) > 0.55;
      const period = 2.4 + r() * 2.6;
      const phase = r();
      const rot = r() * 30 - 15;
      const twinkle = (0.5 + 0.5 * Math.sin(2 * Math.PI * (t / period + phase))) ** 3;
      const opacity = sparkleEnv * twinkle;
      if (!outside || opacity < 0.02) continue;
      sparkles.push({ id: `sparkle.${i}`, dx, dy, scale: 0.45 + 0.75 * twinkle, opacity, rot });
    }
  }

  // ---- Streaks of light: one sweep each, out from the middle.
  const streaks: StreakState[] = [];
  cfg.streaks.forEach((s, i) => {
    const u = (t - s.at) / s.length;
    if (u <= 0 || u >= 1) return;
    streaks.push({ id: `streak.${i}`, anchor: s.anchor, grow: 1 - (1 - u) ** 3, opacity: s.peak * Math.sin(Math.PI * u) ** 2 });
  });

  // ---- The thread of fate.
  const fc = cfg.fate;
  let fate: FateState | null = null;
  if (t >= fc.from && t <= fc.to) {
    const draw = smooth((t - fc.from) / fc.draw);
    const fray = smooth((t - fc.frayFrom) / (fc.snapAt - fc.frayFrom));
    const flutter = 1 - 0.55 * fray * (0.5 + 0.5 * Math.sin(2 * Math.PI * 1.7 * t));
    const lit = clamp01(level * 1.6);
    const sinceSnap = (t - fc.snapAt) / fc.snapLength;
    const common = { warmth: ctx.poolWarmth, sway: Math.sin((2 * Math.PI * t) / 7), cut: fc.cut };
    if (sinceSnap < 0) {
      fate = { ...common, a: draw, b: null, opacity: fc.peak * windowed(t, fc.from, fc.to, 1.5, 0) * flutter * lit, snap: null };
    } else {
      // Two ends let go: each draws back to its own side and fades.
      const e = smooth(sinceSnap);
      fate = {
        ...common,
        a: fc.cut * (1 - e),
        b: fc.cut + (1 - fc.cut) * e,
        opacity: fc.peak * (1 - smooth((sinceSnap - 0.3) / 0.7)) * lit,
        snap: sinceSnap < 1 ? sinceSnap : null,
      };
    }
    if (fate.opacity <= 0.003) fate = null;
  }

  // ---- Speed lines.
  const speed: SpeedState[] = [];
  for (const s of cfg.speed) {
    if (t <= s.from || t >= s.to) continue;
    const progress = (t - s.from) / (s.to - s.from);
    speed.push({ id: s.id, mode: s.mode, anchor: s.anchor, progress, opacity: s.peak * Math.sin(Math.PI * progress) ** 1.5 });
  }

  // ---- Heartbeat.
  const hb = cfg.heartbeat;
  const heartbeat = windowed(t, hb.from, hb.to, 0.6, 0.4) * hb.peak * beat(frac((t - hb.from) / hb.period) * hb.period);

  // ---- Letterbox and the door's tremor.
  const lb = cfg.letterbox;
  const letterbox = clamp01(smooth((t - lb.in[0]) / (lb.in[1] - lb.in[0])) - smooth((t - lb.out[0]) / (lb.out[1] - lb.out[0])));
  const sh = cfg.shake;
  const s = t - sh.at;
  const shaking = s >= 0 && s < sh.length;
  const decay = shaking ? Math.exp(-3.2 * s) * sh.amount : 0;
  const shake = shaking ? { x: decay * Math.sin(2 * Math.PI * 13 * s), y: decay * 0.6 * Math.cos(2 * Math.PI * 11 * s) } : { x: 0, y: 0 };

  // ---- The hand of light: reaches in as he calls, stops short, lets go as her light goes out.
  const hc = cfg.hand;
  let hand: HandState | null = null;
  if (t >= hc.from && t <= hc.to) {
    const letGo = smooth((t - hc.letGo[0]) / (hc.letGo[1] - hc.letGo[0]));
    const reach = smooth((t - hc.reach[0]) / (hc.reach[1] - hc.reach[0]));
    const opacity = windowed(t, hc.from, hc.to, 1.2, 0) * (1 - letGo) * clamp01(level * 1.6);
    // A faint tremble once it has reached as far as it will, and none once it has let go.
    const tremble = reach >= 0.98 ? 0.7 * Math.sin(2 * Math.PI * 4.3 * t) * (1 - letGo) : 0;
    if (opacity > 0.003) hand = { reach, letGo, opacity, warmth: ctx.poolWarmth, tremble };
  }

  // ---- Bursts of petals: thrown out fast, slowing, then falling.
  const bursts: BurstState[] = [];
  cfg.bursts.forEach((b, bi) => {
    const u = (t - b.at) / b.length;
    if (u <= 0 || u >= 1) return;
    const r = rng(BURST_SEED + bi * 101);
    const petals: BurstPetalState[] = [];
    for (let i = 0; i < b.count; i++) {
      const side = b.spread === 'sides' ? (i % 2 === 0 ? -1 : 1) : 1;
      // Sideways: 8 to 70 degrees above the horizontal, left or right. Upward: a fan from 25 to 155 degrees.
      const angle = b.spread === 'sides' ? (8 + r() * 62) * (Math.PI / 180) : (25 + r() * 130) * (Math.PI / 180);
      const dist = (b.spread === 'sides' ? 0.22 + r() * 0.5 : 0.12 + r() * 0.3) * (1 - (1 - u) ** 2.4);
      const dirX = b.spread === 'sides' ? side * Math.cos(angle) : Math.cos(angle);
      const dirY = -Math.sin(angle);
      const wobble = r() * Math.PI * 2;
      const fall = (b.spread === 'sides' ? 0.14 : 0.1) * (0.6 + r() * 0.8) * u * u;
      const spin = (r() < 0.5 ? -1 : 1) * (240 + r() * 360);
      const size = 0.7 + r() * 0.9;
      const opacity = smooth(u / 0.06) * (1 - u) ** 1.3 * 0.9;
      petals.push({
        dx: dirX * dist + 0.012 * Math.sin(wobble + u * 9),
        dy: dirY * dist + fall,
        rot: wobble * 57.3 + spin * u,
        size,
        opacity,
      });
    }
    bursts.push({ id: b.id, anchor: b.anchor, warmth: ctx.poolWarmth, petals });
  });

  // ---- The seven lights as seven pieces of one key.
  const sc = cfg.seven;
  let seven: SevenState | null = null;
  const first = ctx.lights[0];
  if (first && t >= first.appears) {
    const pillars: PillarState[] = [];
    const shards: ShardState[] = [];
    ctx.lights.forEach((l, i) => {
      const since = t - l.appears;
      const tint = sc.tints[i % sc.tints.length];
      const color = i === 0 ? sc.tints[0] : tint;
      const p = since / sc.pillar.length;
      if (p > 0 && p < 1) pillars.push({ id: `pillar.${i}`, x: l.x, color, rise: 1 - (1 - p) ** 3, opacity: 0.85 * Math.sin(Math.PI * p) ** 1.2 });
      const visible = clamp01(l.opacity / l.peak) * smooth((since - 0.5) / 0.9);
      if (visible > 0.01) {
        const turn = Math.max(0.12, Math.abs(Math.cos(2 * Math.PI * sc.shard.spin * (t - l.appears) + i * 0.9)));
        shards.push({ id: `shard.${i}`, x: l.x, tint, opacity: visible, turn, bob: sc.shard.bob * Math.sin(2 * Math.PI * 0.45 * t + i * 1.3) });
      }
    });

    // Pulses run from the first light along the thread, as far as it has grown.
    const packets: { x: number; opacity: number }[] = [];
    if (ctx.thread && ctx.thread.opacity > 0.01) {
      for (let k = 0; k < sc.packets.count; k++) {
        const u = frac(t / sc.packets.period + k / sc.packets.count);
        const x = ctx.thread.from + (ctx.thread.to - ctx.thread.from) * u;
        packets.push({ x, opacity: Math.sin(Math.PI * u) ** 0.8 * clamp01(ctx.thread.opacity / 0.2) });
      }
    }

    // The six cold lights give theirs to the first: sparks run into it one after another, and it flares as each arrives.
    const sparks: SevenState['sparks'] = [];
    let flare = 0;
    const ab = sc.absorb;
    if (t > ab.from && t < ab.to + sc.absorb.travel) {
      ctx.lights.forEach((l, i) => {
        if (i === 0) return;
        for (let k = 0; k < ab.sparks; k++) {
          const start = ab.from + (i - 1) * 0.22 + k * ab.gap;
          const u = (t - start) / ab.travel;
          if (u > 0 && u < 1) sparks.push({ id: `spark.${i}.${k}`, from: l.x, to: first.x, u: u * u * (3 - 2 * u), opacity: Math.sin(Math.PI * u) ** 0.6 });
          flare += Math.exp(-(((t - (start + ab.travel)) / 0.16) ** 2)) * 0.3;
        }
      });
      flare = Math.min(1, flare);
    }
    seven = { pillars, shards, packets, sparks, flare };
  }

  // ---- The first light's comet tail, and the burst as it arrives.
  const trail: TrailState[] = [];
  const { count, gap } = cfg.finale.trail;
  if (ctx.travel > 0 && ctx.travel < 1) {
    const edge = smooth(ctx.travel / 0.12) * (1 - smooth((ctx.travel - 0.88) / 0.12));
    for (let k = 1; k <= count; k++) {
      const at = Math.max(0, ctx.travel - k * gap);
      trail.push({ travel: at, opacity: 0.55 * (1 - k / (count + 1)) * edge, size: 1 - 0.55 * (k / (count + 1)) });
    }
  }
  const b = cfg.finale.burst;
  const bu = (t - b.at) / b.length;
  const burst = bu >= 0 && bu < 1 ? bu : null;

  return { seven, petals, hand, bursts, rays, sparkles, streaks, fate, speed, heartbeat, letterbox, shake, trail, burst };
}
