/**
 * What the opening cinematic looks like at a given second. Pure: the same script and time always give the same
 * frame, nothing is drawn, no clock is read and no three.js or React is involved. Seeking to any time and playing
 * up to it therefore agree, and a review capture can freeze any moment.
 */
import {
  IMAGES,
  VILLAGE_LAMP,
  type Cue,
  type Flicker,
  type ImageId,
  type Keys,
  type NourBeat,
  type Script,
  type StillImage,
  type Tone,
} from './script';

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A value that eases between keys, and holds the first before it and the last after it. */
export function sample(keys: Keys, t: number): number {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (t <= first[0]) return first[1];
  if (t >= last[0]) return last[1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
    }
  }
  return last[1];
}

/** 0 outside [from, to]; fades in over `fadeIn` and out over `fadeOut`. */
export function windowed(t: number, from: number, to: number, fadeIn: number, fadeOut: number): number {
  if (t < from || t > to) return 0;
  const up = fadeIn > 0 ? smooth((t - from) / fadeIn) : 1;
  const down = fadeOut > 0 ? smooth((to - t) / fadeOut) : 1;
  return Math.min(up, down);
}

/** 1 when the light is whole, less during a dip. Each dip is one smooth swell. */
function steady(flickers: readonly Flicker[] | undefined, t: number): number {
  let level = 1;
  for (const f of flickers ?? []) {
    if (t >= f.at && t < f.at + f.length) level *= 1 - f.depth * Math.sin((Math.PI * (t - f.at)) / f.length) ** 2;
  }
  return level;
}

/** How a card or caption is faded. */
const TEXT_FADE = 0.8;

export interface StillState {
  image: ImageId;
  opacity: number;
  /** A multiple of the fitted size: the slow push. Pass it to `stillLayout`. */
  push: number;
  side: 'right' | 'center';
  /** 0 to 1: how much light there is on him. */
  brightness: number;
}

export interface CardState {
  id: string;
  text: string;
  tone: Tone;
  opacity: number;
}

export interface CaptionState {
  id: string;
  kind: 'speech' | 'sound';
  speaker: string | null;
  text: string;
  opacity: number;
}

export interface LightState {
  id: string;
  x: number;
  color: string;
  opacity: number;
}

/** Nour's portrait (revised opening only). It is lit by the pool, so it dims, flickers and goes out with it. */
export interface NourState {
  /** 0 to 1: gone when her light is gone. */
  opacity: number;
  /** 0 to 1: how much light there is on her. */
  brightness: number;
  /** 0 to 1: strength of the soft glow round the picture. */
  glow: number;
  /** The glow's colour: warm while the light is, cold as it fails. */
  color: string;
}

/** The revised opening's ending. In the classic opening `veil` is 1 and the rest is 0 or 1, so nothing changes. */
export interface HandoverState {
  /** 0 to 1: how far the first light has travelled towards the village's lamp. */
  travel: number;
  /** How many times larger than its resting size the first light is drawn. */
  swell: number;
  /** 1 while the dark base is whole, 0 once it has lifted and the live scene is all that is there. */
  veil: number;
}

export interface FrameState {
  time: number;
  ended: boolean;
  stills: StillState[];
  nour: NourState | null;
  handover: HandoverState;
  pool: { level: number; warmth: number; color: string };
  /** Darkness at the edges of the screen, 0 to 1. */
  edge: number;
  /** 0 closed, 1 fully open: the line of light like a door. */
  doorLine: number;
  lights: LightState[];
  cards: CardState[];
  captions: CaptionState[];
  /** True while the script holds a deliberate silence. */
  silence: boolean;
}

export interface FrameOptions {
  /** Mehdi's lines and sound captions. Cards are the story and always show. Default true. */
  captions?: boolean;
  /** No push and no flicker: dissolves only. Default false. */
  reducedMotion?: boolean;
  /** Sound ids the game may play. A sound caption appears only for a chosen, approved sound. Default none. */
  approved?: ReadonlySet<string>;
}

/** The cold end of the pool's colour; its warm end is the village lamp. */
export const POOL_COLD = '#8aa0c8';

function mixHex(a: string, b: string, t: number): string {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const channel = (i: number) => Math.round(lerp(part(a, i), part(b, i), clamp01(t)));
  return `#${[0, 1, 2].map((i) => channel(i).toString(16).padStart(2, '0')).join('')}`;
}

/** A sound that is chosen and allowed. */
export const isAudible = (cue: Cue, approved: ReadonlySet<string>) => cue.sound !== null && approved.has(cue.sound);

/** How long a sound caption stays up. */
export const SOUND_CAPTION_SECONDS = 3;

/**
 * Her portrait stands in the pool and is lit by it: where the pool's light goes, so does she. Her opacity follows the
 * light all the way down (a dip dims her, the last flicker that does not come back takes her with it), so there is
 * nothing of her left once her light has gone.
 */
function nourAt(beat: NourBeat, t: number, poolLevel: number, warmth: number): NourState {
  const present = windowed(t, beat.from, beat.to, beat.fadeIn, 0);
  return {
    opacity: present * clamp01(poolLevel * 2.2),
    brightness: 0.3 + 0.7 * poolLevel,
    glow: poolLevel,
    color: mixHex(POOL_COLD, VILLAGE_LAMP, warmth),
  };
}

export function frameAt(script: Script, time: number, options: FrameOptions = {}): FrameState {
  const { captions = true, reducedMotion = false, approved = new Set<string>() } = options;
  const t = Math.min(script.duration, Math.max(0, Number.isFinite(time) ? time : 0));

  const poolFlickers = reducedMotion ? [] : script.pool.flickers;
  const poolLevel = sample(script.pool.level, t) * steady(poolFlickers, t);
  const warmth = sample(script.pool.warmth, t);

  // The revised opening's ending: the first light travels to the lamp, then the dark base lifts.
  const h = script.handover;
  const progress = (span: readonly [number, number]) => smooth((t - span[0]) / (span[1] - span[0]));
  const travel = h ? progress(h.travel) : 0;
  const veil = h ? 1 - progress(h.veil) : 1;
  const lampTakesOver = h ? 1 - progress(h.lampFade) : 1;

  const lights = script.lights.map((l): LightState => {
    const rise = windowed(t, l.appears, script.duration, 0.8, 0);
    const fade = l.fadesOut ? 1 - smooth((t - l.fadesOut[0]) / (l.fadesOut[1] - l.fadesOut[0])) : 1;
    const dip = reducedMotion ? 1 : steady(l.flickers, t);
    return {
      id: l.id,
      x: l.x,
      color: l.color,
      opacity: l.peak * rise * fade * dip * lampTakesOver,
    };
  });
  const firstLight = lights[0]?.opacity ?? 0;

  const stills = script.stills
    .map((s): StillState => {
      const opacity = windowed(t, s.from, s.to, s.fadeIn, s.fadeOut);
      const progress = clamp01((t - s.from) / (s.to - s.from));
      const lit = s.lit === 'pool' ? 0.3 + 0.7 * poolLevel : 0.25 + 0.4 * firstLight;
      return {
        image: s.image,
        opacity,
        push: reducedMotion ? s.push[0] : lerp(s.push[0], s.push[1], progress),
        side: s.side,
        brightness: lit,
      };
    })
    .filter((s) => s.opacity > 0);

  const nour = script.nour ? nourAt(script.nour, t, poolLevel, warmth) : null;

  const cards = script.cards
    .map((c): CardState => ({
      id: c.id,
      text: c.text,
      tone: c.tone,
      opacity: windowed(t, c.from, c.to, TEXT_FADE, TEXT_FADE),
    }))
    .filter((c) => c.opacity > 0);

  const shown: CaptionState[] = [];
  if (captions) {
    for (const c of script.captions) {
      const opacity = windowed(t, c.from, c.to, 0.4, 0.4);
      if (opacity > 0)
        shown.push({
          id: c.id,
          kind: 'speech',
          speaker: c.speaker,
          text: c.text,
          opacity,
        });
    }
    for (const cue of script.cues) {
      if (!cue.caption || !isAudible(cue, approved)) continue;
      const opacity = windowed(t, cue.at, cue.at + SOUND_CAPTION_SECONDS, 0.3, 0.4);
      if (opacity > 0)
        shown.push({
          id: `${cue.id}.caption`,
          kind: 'sound',
          speaker: null,
          text: cue.caption,
          opacity,
        });
    }
  }

  const { from, to } = script.doorLine;
  const door = t < from || t > to ? 0 : Math.sin((Math.PI * (t - from)) / (to - from)) ** 2;

  return {
    time: t,
    ended: t >= script.duration,
    stills,
    nour: nour && nour.opacity > 0 ? nour : null,
    handover: {
      travel,
      swell: h ? 1 + (h.swell - 1) * Math.sin(Math.PI * travel) : 1,
      veil,
    },
    pool: {
      level: poolLevel,
      warmth,
      color: mixHex(POOL_COLD, VILLAGE_LAMP, warmth),
    },
    edge: sample(script.edge, t) * veil,
    doorLine: door,
    lights,
    cards,
    captions: shown,
    silence: script.cues.some((c) => c.kind === 'silence' && t >= c.at && t < (c.until ?? c.at)),
  };
}

/**
 * The cues that start in [from, to). Called with each frame's previous and new time, every cue comes up exactly once
 * however the frames fall, at 30 or 144 fps. A cue at exactly 0 is covered by starting from 0.
 */
export function cuesBetween(script: Script, from: number, to: number): Cue[] {
  return script.cues.filter((c) => c.at >= from && c.at < to);
}

/** The cues that make a sound now: chosen, and on the allowed list. Silence is not a sound. */
export function audibleCues(script: Script, approved: ReadonlySet<string>): Cue[] {
  return script.cues.filter((c) => c.kind !== 'silence' && isAudible(c, approved));
}

export interface Viewport {
  width: number;
  height: number;
}

export interface StillLayout {
  width: number;
  height: number;
  /** Displayed size over the picture's own pixels. Never above 1, so it is never enlarged. */
  scale: number;
}

/**
 * Share of the screen a still may fill. A still beside the pool of light leaves the left side to the pool; it takes
 * 50% of the width, inside the 55% strip it stands in, so the slow push (up to 6%) never reaches the screen's edge.
 */
const FILL = {
  right: { width: 0.5, height: 0.92 },
  center: { width: 0.7, height: 0.92 },
} as const;

/**
 * How big a still is drawn. It keeps its proportions exactly, is fitted inside the share of the screen it may fill,
 * is pushed slowly, and is never drawn larger than its own pixels: a bigger screen gets a smaller picture, not a
 * soft one.
 */
export function stillLayout(
  image: StillImage,
  viewport: Viewport,
  push = 1,
  side: 'right' | 'center' = 'right',
): StillLayout {
  const fill = FILL[side];
  const fit = Math.min((viewport.height * fill.height) / image.height, (viewport.width * fill.width) / image.width);
  const scale = Math.min(1, fit * push);
  return { width: image.width * scale, height: image.height * scale, scale };
}

/** The picture a still names. */
export const imageOf = (id: ImageId): StillImage => IMAGES[id];
