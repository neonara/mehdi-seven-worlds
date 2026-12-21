/**
 * The opening cinematic, as data. Nothing here draws or plays anything: the timeline turns this into what is
 * on screen at a given moment, and a later stage draws it.
 *
 * Every text line carries a status, and none of them is final until the owner says so:
 *   new       written for this cinematic, shown to the owner for review
 *   proposed  taken from design/story-bible-proposal.md, still awaiting confirmation
 *   review    wording the owner asked to be reconsidered; `alternatives` lists the other candidates
 *
 * Two versions live here. `SCRIPT` is the classic opening (approved 17 December) and is kept exactly as it was, for
 * review through `?cinematic&version=classic`. `SCRIPT_NOUR` is the revised opening (approved 19 December): Nour's
 * portrait appears in the pool of light and goes out with it, and the ending hands over to the real village.
 *
 * Rules the owner set, and that tests/unit/cinematic-script.test.ts holds:
 *   - Classic: only Mehdi's four approved stills; Nour is never shown, she is the pool of light.
 *   - Revised: the same four stills plus ONE picture of Nour, the portrait panel of her character sheet
 *     (game_media/references/nour/character-sheet-01.png, cut to the panel; the village's framed photograph is another file).
 *     It is drawn whole, never enlarged past its own pixels, never masked, and only in the beats the script lists.
 *   - The Keeper is never shown.
 *   - The title and the World 1 cards stay in the game's own opening, so none of them is repeated here.
 *   - No sound plays until the owner has picked it and it is approved: only the rain cue (C10) has a `sound`.
 */
import type { Bed } from './beds';

/** Seconds. The whole cinematic, from black to the handover to the village. */
export const DURATION = 123;

export type ImageId = 'portrait' | 'front' | 'profile' | 'rear';

export interface StillImage {
  /** Relative to the site root, like the other shipped assets. */
  url: string;
  /** The pixels of the file. They equal the source's, so the picture is never resampled or stretched. */
  width: number;
  height: number;
  /** Where the owner supplied it. */
  source: string;
}

/** The four stills the owner approved for the review version on 17 December 2026. */
export const IMAGES: Record<ImageId, StillImage> = {
  portrait: {
    url: 'assets/cinematic/mehdi-portrait.webp',
    width: 1312,
    height: 1199,
    source: 'game_media/Cinematic Portrait of a Doctor in Scrubs.png',
  },
  front: {
    url: 'assets/cinematic/mehdi-front.webp',
    width: 1536,
    height: 1024,
    source: 'game_media/Confident Doctor in Navy Scrubs.png',
  },
  profile: {
    url: 'assets/cinematic/mehdi-profile.webp',
    width: 1024,
    height: 1536,
    source: 'game_media/Medical Professional in Profile.png',
  },
  rear: {
    url: 'assets/cinematic/mehdi-rear.webp',
    width: 1024,
    height: 1536,
    source: 'game_media/Rear View Medical Professional in Navy Scrubs.png',
  },
};

/**
 * The one picture of Nour the revised opening may show: the large portrait panel of her character sheet
 * (game_media/references/nour/character-sheet-01.png, columns 0-661 and rows 0-769: the panel without the sheet's
 * caption and without its neighbouring panels), lossless, whole, at no more than its own pixels. It is NOT the
 * village's framed photograph (props/nour-photograph.webp), which stays as it was.
 */
export const NOUR_IMAGE: StillImage = {
  url: 'assets/cinematic/nour-portrait.webp',
  width: 662,
  height: 770,
  source: 'game_media/references/nour/character-sheet-01-portrait.png',
};

/** Every picture the cinematic can draw. */
export type PictureId = ImageId | 'nour';
export const PICTURES: Record<PictureId, StillImage> = {
  ...IMAGES,
  nour: NOUR_IMAGE,
};

export type Status = 'new' | 'proposed' | 'review';
export type Tone = 'warm' | 'white' | 'keeper';

/** Pairs of [seconds, value]. Values between two keys ease from one to the other. */
export type Keys = ReadonlyArray<readonly [number, number]>;

/**
 * Where a card sits: in the pool of light, low on the right beside Mehdi, or in the middle of the dark (default: the
 * middle). `below` is the revised opening's: under Nour's portrait, which stands in the pool.
 */
export type Place = 'pool' | 'right' | 'center' | 'below';

export interface Card {
  id: string;
  text: string;
  from: number;
  to: number;
  tone: Tone;
  status: Status;
  place?: Place;
  /** Other wordings, for a line under review. */
  alternatives?: readonly string[];
}

export interface Caption {
  id: string;
  speaker: 'Mehdi';
  text: string;
  from: number;
  to: number;
  status: Status;
}

export interface Still {
  image: ImageId;
  from: number;
  to: number;
  fadeIn: number;
  fadeOut: number;
  /** Where it stands on screen; the empty pool of light is on the left, so he stands on the right. */
  side: 'right' | 'center';
  /** Slow push, as a multiple of the fitted size. The layout never lets it pass the picture's own pixels. */
  push: readonly [number, number];
  /** What lights him: the pool beside him, or the first of the seven lights. */
  lit: 'pool' | 'first-light';
}

/** A brief dip in a light. Short and never more than three a second, for anyone sensitive to flashing. */
export interface Flicker {
  at: number;
  length: number;
  /** 0 to 1: how much of the light goes. */
  depth: number;
}

/** The empty pool of warm light beside Mehdi: the cinematic's picture of Nour's absence. */
export interface Pool {
  level: Keys;
  /** 1 is the warm lamp colour, 0 is cold. */
  warmth: Keys;
  flickers: readonly Flicker[];
  /** The moment the last flicker does not come back. */
  diesAt: number;
}

export interface SevenLight {
  id: string;
  /** Across the screen, 0 to 1. */
  x: number;
  appears: number;
  color: string;
  /** Strongest it ever gets. */
  peak: number;
  /** After the first, a light fades away between these times. The first one stays to the end. */
  fadesOut?: readonly [number, number];
  flickers?: readonly Flicker[];
}

/** The bulbs of the village's street lamps (src/levels/level01/VillageProps.tsx), so the first light is that lamp. */
export const VILLAGE_LAMP = '#ffb869';
const OTHER_LIGHT = '#9aa8c4';

export type CueKind = 'music' | 'ambience' | 'effect' | 'silence';

/** A place where a sound could go. Until the owner picks one from the listening sheet, `sound` is null and it is silent. */
export interface Cue {
  id: string;
  /** The cue number on game_media/review/cinematic-12-17/sounds.html. */
  sheet: string;
  at: number;
  until?: number;
  kind: CueKind;
  /** Sound ids from the audio manifest that the listening sheet offers for this place. */
  candidates: readonly string[];
  /** The chosen sound. Null until approved. */
  sound: string | null;
  /** Shown as a caption, in brackets, only when the sound is chosen, approved and playing. */
  caption?: string;
  note?: string;
  /** Seconds a loop takes to come in (and, when the opening is left, to go out). The engine's default is LOOP_FADE. */
  fade?: number;
}

/** Nour's portrait in the revised opening. It lives in the pool, so the pool's light is her light. */
export interface NourBeat {
  from: number;
  /** After this she is no longer drawn. Her light is gone by then; see `Pool.diesAt`. */
  to: number;
  fadeIn: number;
}

/**
 * How the revised opening ends: the first light travels to the village's real street lamp, then the darkness lifts
 * and the live village is what is on screen. All times are seconds on the opening's clock.
 */
export interface Handover {
  /** The first light glides from its place among the seven to the lamp. */
  travel: readonly [number, number];
  /** The first light is larger than a lamp while it travels, and settles to the lamp's size on arrival. */
  swell: number;
  /** The dark base of the opening lifts away between these, and the live scene shows through. */
  veil: readonly [number, number];
  /** The first light fades out here, as the real lamp under it takes over. */
  lampFade: readonly [number, number];
}

/**
 * The revised opening's silent visual effects and the one thing the viewer can do in it. Every number is here so the
 * look can be tuned without touching the code. Nothing in it makes a sound, and none of it is drawn when the viewer
 * prefers reduced motion.
 */
export interface EffectsConfig {
  /** The pool slowly swells and settles, like breathing. `amount` is the fraction of its size. */
  breathe: { from: number; to: number; period: number; amount: number };
  /** The pool and her portrait lean a little towards the pointer between these times. */
  drift: { from: number; to: number; fadeIn: number; fadeOut: number };
  /** One faint cold wash over the screen as the door opens. `peak` is its opacity at most. */
  doorFlash: { at: number; length: number; peak: number };
  /** A ring spreads from each light as it appears: one per delay, each lasting `length` seconds. */
  ripple: { length: number; delays: readonly number[]; after: number };
  /** A fine line that joins the lights as they appear and fades before the first one leaves for the lamp. */
  thread: { from: number; to: number; extend: number; fadeIn: number; fadeOut: number; peak: number };
  /** A light can be tapped or clicked between these times; it answers with a ring. */
  tap: { from: number; to: number };
  /** The anime-style layer added on 21 December 2026: see `AnimeConfig`. */
  anime: AnimeConfig;
}

/**
 * The anime-style layer of the revised opening (21 December 2026). Pictures made of light only: no new artwork, no text,
 * no sound. Every number is here so the look can be tuned without touching the code. Nothing flashes faster than 3 a
 * second; the quickest thing is the heartbeat, at about 1.1 a second and never brighter than `peak`.
 */
export interface AnimeConfig {
  /** Petals carried from Mehdi's side towards her. They turn cold, and fall faster, as the light fails. */
  petals: { from: number; to: number; count: number; fadeIn: number; fadeOut: number; fall: { from: number; speed: number } };
  /** Slanting shafts of light over her side of the screen, as strong as the pool is. */
  rays: { from: number; to: number; fadeIn: number; fadeOut: number; peak: number };
  /** Four-point stars that twinkle round (never on) her portrait. */
  sparkles: { from: number; to: number; count: number };
  /** A long soft streak of light across a point: the pool when she appears, the lamp when the first light arrives. */
  streaks: ReadonlyArray<{ at: number; length: number; anchor: 'pool' | 'lamp'; peak: number }>;
  /** A thread of light from her to him. It draws out, frays as her light fails, and snaps. */
  fate: { from: number; draw: number; to: number; frayFrom: number; snapAt: number; snapLength: number; cut: number; peak: number };
  /** Lines rushing in towards Mehdi as he calls to her, and out from the door as it opens. */
  speed: ReadonlyArray<{ id: string; mode: 'in' | 'out'; from: number; to: number; peak: number; anchor: 'mehdi' | 'door' }>;
  /** The edges of the screen beat, twice a beat, as her light goes. */
  heartbeat: { from: number; to: number; period: number; peak: number };
  /** Black bars that close in over the Keeper's part and open as the lights come. `size` is each bar's share of the height. */
  letterbox: { in: readonly [number, number]; out: readonly [number, number]; size: number };
  /** One short tremor as the door opens, as a share of the screen's height. */
  shake: { at: number; length: number; amount: number };
  /** A hand of light reaching towards her as he calls to her; it stops short, and lets go as her light goes out. */
  hand: { from: number; to: number; reach: readonly [number, number]; letGo: readonly [number, number] };
  /** Petals thrown out in one burst: from her name as she appears, from the hand as it lets go. */
  bursts: ReadonlyArray<{ id: string; at: number; length: number; count: number; anchor: 'name' | 'hand'; spread: 'sides' | 'up' }>;
  /** The seven lights (86 to 111 s): pillars, key fragments, the living thread and the six lights giving theirs to the first. */
  seven: SevenConfig;
  /** The first light's tail while it travels to the lamp, and the burst of rays as it arrives. */
  finale: { trail: { count: number; gap: number }; burst: { at: number; length: number } };
}

/** The seven lights as seven pieces of one key. Every number here can be tuned without touching the code. */
export interface SevenConfig {
  /** A pillar of light rises from each light as it appears: `height` is a share of the screen's height. */
  pillar: { length: number; height: number };
  /** A key fragment hovers over each light: a crystal that turns on its axis and bobs. Sizes are shares of the height. */
  shard: { size: number; lift: number; spin: number; bob: number };
  /** One tint per light for its fragment (the lights themselves keep their approved colours). The first is the lamp's. */
  tints: readonly string[];
  /** The thread swings in arcs between the lights, anchored at each one; `swing` is a share of the height. */
  ribbon: { swing: number; speed: number };
  /** Pulses of light run along the thread from the first light. */
  packets: { count: number; period: number };
  /** The six cold lights give their light to the first: sparks run along the thread into it, and it flares. */
  absorb: { from: number; to: number; sparks: number; travel: number; gap: number };
}

export interface Script {
  /** Which opening this is. Shown on screen as `data-version`, so a review knows what it is watching. */
  version: 'classic' | 'nour';
  duration: number;
  stills: readonly Still[];
  pool: Pool;
  /** Darkness at the screen's edges, 0 to 1. */
  edge: Keys;
  /** The thin line of pale light that opens and closes like a door. */
  doorLine: { from: number; to: number };
  lights: readonly SevenLight[];
  cards: readonly Card[];
  captions: readonly Caption[];
  cues: readonly Cue[];
  /** Present only in the revised opening. */
  nour?: NourBeat;
  handover?: Handover;
  /**
   * The opening's own sound, from the cinematic-only list (cinematicSounds.ts), approved by the owner on 20 December 2026.
   * Only the revised opening has any; the classic one is silent but for the rain.
   */
  beds?: readonly Bed[];
  /** Present only in the revised opening; the classic one has none. */
  effects?: EffectsConfig;
}

const lightTimes = [86, 87.5, 89, 90.5, 92, 93.5, 95] as const;
const lightX = [0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9] as const;

export const SCRIPT: Script = {
  version: 'classic',
  duration: DURATION,

  stills: [
    {
      image: 'portrait',
      from: 7,
      to: 29.5,
      fadeIn: 2.5,
      fadeOut: 2.5,
      side: 'right',
      push: [1, 1.06],
      lit: 'pool',
    },
    {
      image: 'front',
      from: 27,
      to: 47.5,
      fadeIn: 2.5,
      fadeOut: 2,
      side: 'right',
      push: [1, 1.05],
      lit: 'pool',
    },
    {
      image: 'profile',
      from: 45,
      to: 56,
      fadeIn: 2,
      fadeOut: 3,
      side: 'right',
      push: [1, 1.04],
      lit: 'pool',
    },
    {
      image: 'rear',
      from: 115,
      to: 123,
      fadeIn: 2.5,
      fadeOut: 2,
      side: 'center',
      push: [1, 1.04],
      lit: 'first-light',
    },
  ],

  pool: {
    level: [
      [0, 0],
      [1, 0],
      [4.5, 0.85],
      [27, 0.9],
      [44, 0.5],
      [51.7, 0.5],
      [52.4, 0],
    ],
    warmth: [
      [0, 1],
      [27, 1],
      [44, 0.1],
    ],
    flickers: [
      { at: 30, length: 0.3, depth: 0.25 },
      { at: 33.5, length: 0.3, depth: 0.3 },
      { at: 37, length: 0.35, depth: 0.35 },
      { at: 41, length: 0.35, depth: 0.4 },
      { at: 48, length: 0.4, depth: 0.6 },
      { at: 50, length: 0.4, depth: 0.7 },
    ],
    diesAt: 52,
  },

  edge: [
    [0, 0.55],
    [27, 0.55],
    [44, 0.85],
    [52, 1],
  ],

  doorLine: { from: 55, to: 59 },

  lights: lightTimes.map((appears, i): SevenLight => ({
    id: `light.${i + 1}`,
    x: lightX[i],
    appears,
    // The first is the village lamp: the only warm one, and it stays. The other six are cold and are never named.
    color: i === 0 ? VILLAGE_LAMP : OTHER_LIGHT,
    peak: i === 0 ? 1 : 0.4,
    ...(i === 0
      ? {
          flickers: [
            { at: 112, length: 0.35, depth: 0.3 },
            { at: 118.5, length: 0.35, depth: 0.3 },
          ],
        }
      : { fadesOut: [106, 111] as const }),
  })),

  cards: [
    {
      id: 'card.nour',
      text: 'Nour.',
      from: 2,
      to: 6,
      tone: 'warm',
      status: 'new',
      place: 'pool',
    },
    {
      id: 'card.mehdi',
      text: 'Mehdi.',
      from: 9,
      to: 13,
      tone: 'warm',
      status: 'new',
      place: 'right',
    },
    {
      id: 'card.light',
      // Reworded: the owner asked for her importance to be clear without any invented memory or relationship detail.
      // It says only what the picture shows: the light beside him is hers.
      text: 'The light beside him was hers.',
      from: 18,
      to: 26,
      tone: 'warm',
      place: 'pool',
      status: 'review',
      alternatives: ['Where she was, the dark kept its distance.', 'Her name was the light he walked toward.'],
    },
    {
      id: 'card.three',
      text: 'Three nights ago, Nour disappeared.',
      from: 60,
      to: 64,
      tone: 'white',
      status: 'proposed',
    },
    {
      id: 'card.nomessage',
      text: 'No message. No goodbye.',
      from: 65,
      to: 68.5,
      tone: 'white',
      status: 'proposed',
    },
    {
      id: 'card.door',
      text: 'Only a door that was never there before.',
      from: 69,
      to: 73.5,
      tone: 'white',
      status: 'proposed',
    },
    {
      id: 'card.road',
      text: 'No road leads where she went.',
      from: 75,
      to: 79,
      tone: 'white',
      status: 'new',
    },
    {
      id: 'card.nobody',
      text: 'Nobody comes.',
      from: 81,
      to: 85,
      tone: 'keeper',
      status: 'new',
    },
    {
      id: 'card.places',
      text: 'Seven sealed places.',
      from: 87,
      to: 91,
      tone: 'white',
      status: 'new',
    },
    {
      id: 'card.key',
      text: 'Seven pieces of one key.',
      from: 92,
      to: 96,
      tone: 'white',
      status: 'new',
    },
    {
      id: 'card.whole',
      text: 'Only the whole key opens the door to her.',
      from: 97,
      to: 102,
      tone: 'white',
      status: 'new',
    },
  ],

  captions: [
    {
      id: 'cap.someone',
      speaker: 'Mehdi',
      text: 'Is someone there?',
      from: 40,
      to: 44,
      status: 'new',
    },
    {
      id: 'cap.nour',
      speaker: 'Mehdi',
      text: 'Nour?',
      from: 47,
      to: 50,
      status: 'new',
    },
    {
      id: 'cap.promise',
      speaker: 'Mehdi',
      text: "Nour… wherever you are, I'm not leaving without you.",
      from: 106,
      to: 113,
      status: 'proposed',
    },
  ],

  cues: [
    {
      id: 'cue.warm',
      sheet: 'C1',
      at: 0,
      until: 27,
      kind: 'music',
      candidates: ['music.opening', 'music.ending'],
      sound: null,
    },
    {
      id: 'cue.unease',
      sheet: 'C2',
      at: 27,
      until: 45,
      kind: 'music',
      candidates: ['music.suspense', 'radio.static'],
      sound: null,
    },
    {
      id: 'cue.creak',
      sheet: 'C4',
      at: 31,
      kind: 'effect',
      candidates: ['amb.creak'],
      sound: null,
    },
    {
      id: 'cue.knock',
      sheet: 'C3',
      at: 35,
      kind: 'effect',
      candidates: ['door.locked'],
      sound: null,
      caption: '[Something knocks, once.]',
      note: 'The project has no real knock; if the rattle is wrong the knock is left out.',
    },
    {
      id: 'cue.heartbeat',
      sheet: 'C6',
      at: 48.5,
      until: 52,
      kind: 'effect',
      candidates: ['player.heartbeat'],
      sound: null,
    },
    {
      id: 'cue.light-dies',
      sheet: 'C5',
      at: 52,
      kind: 'effect',
      candidates: ['torch.off', 'generator.spark'],
      sound: null,
    },
    {
      id: 'cue.silence',
      sheet: 'C8',
      at: 52,
      until: 54.5,
      kind: 'silence',
      candidates: [],
      sound: null,
      note: 'Deliberate: nothing plays.',
    },
    {
      id: 'cue.door',
      sheet: 'C7',
      at: 55,
      until: 59,
      kind: 'effect',
      candidates: ['door.open', 'door.close'],
      sound: null,
    },
    {
      id: 'cue.keeper',
      sheet: 'C9',
      at: 80,
      until: 106,
      kind: 'music',
      candidates: ['music.suspense'],
      sound: null,
    },
    ...lightTimes.map((at, i): Cue => ({
      id: `cue.light-note.${i + 1}`,
      sheet: 'C9',
      at,
      kind: 'effect',
      candidates: [],
      sound: null,
      note: 'The listening sheet offers a soft pluck that is not in the game manifest yet; adding it needs approval.',
    })),
    // The one cue that is heard: the rain is in the game's approved list (turned on by the owner on 17 December),
    // and it is the same rain the village has, so the handover is seamless. The wind is not approved.
    {
      id: 'cue.rain',
      sheet: 'C10',
      at: 115,
      until: 123,
      kind: 'ambience',
      candidates: ['amb.rain', 'amb.wind'],
      sound: 'amb.rain',
    },
  ],
};

// ---- The revised opening (approved 19 December 2026) ------------------------------------------------------------------

/** The revised opening ends once the light has become the lamp and the darkness has lifted. */
export const DURATION_NOUR = 121.5;

/** The same story beats as the classic opening: only what the storyboard changed is different below. */
export const SCRIPT_NOUR: Script = {
  ...SCRIPT,
  version: 'nour',
  duration: DURATION_NOUR,

  // Her portrait is in the pool from the start, so the pool is lit for her, and goes out with her at 52 s.
  nour: { from: 2, to: 52.6, fadeIn: 4 },

  stills: [
    SCRIPT.stills[0],
    SCRIPT.stills[1],
    SCRIPT.stills[2],
    // Mehdi from behind, looking at the lamp the first light is travelling to; he dims as the darkness lifts.
    {
      image: 'rear',
      from: 113,
      to: 120,
      fadeIn: 2.5,
      fadeOut: 3.5,
      side: 'center',
      push: [1, 1.04],
      lit: 'first-light',
    },
  ],

  pool: {
    ...SCRIPT.pool,
    // The light fails over a little longer than the classic's, so she visibly goes out with it.
    level: [
      [0, 0],
      [1, 0],
      [4.5, 0.85],
      [27, 0.9],
      [44, 0.5],
      [51.2, 0.5],
      [52.5, 0],
    ],
  },

  // Her name and the line about her light sit under her portrait, not on top of it.
  cards: SCRIPT.cards.map((c) => (c.place === 'pool' ? { ...c, place: 'below' as const } : c)),

  lights: SCRIPT.lights.map((l, i) => (i === 0 ? { ...l, flickers: [{ at: 112, length: 0.35, depth: 0.3 }] } : l)),

  effects: {
    breathe: { from: 4, to: 27, period: 6, amount: 0.02 },
    drift: { from: 4, to: 52, fadeIn: 3, fadeOut: 6 },
    doorFlash: { at: 55, length: 1.2, peak: 0.07 },
    ripple: { length: 3.2, delays: [0, 0.8], after: 0.3 },
    thread: { from: 87.5, to: 110.5, extend: 1.5, fadeIn: 1.5, fadeOut: 4.5, peak: 0.28 },
    tap: { from: 86.8, to: 112 },
    anime: {
      petals: { from: 3, to: 52, count: 22, fadeIn: 4, fadeOut: 4, fall: { from: 27, speed: 1.6 } },
      rays: { from: 4, to: 52, fadeIn: 4, fadeOut: 5, peak: 0.17 },
      sparkles: { from: 5, to: 50, count: 14 },
      streaks: [
        { at: 4.6, length: 2.6, anchor: 'pool', peak: 0.5 },
        { at: 118.2, length: 1.9, anchor: 'lamp', peak: 0.5 },
      ],
      fate: { from: 14, draw: 6, to: 52.6, frayFrom: 45, snapAt: 50.6, snapLength: 1.5, cut: 0.5, peak: 0.6 },
      speed: [
        { id: 'call', mode: 'in', from: 47, to: 50.2, peak: 0.38, anchor: 'mehdi' },
        { id: 'door', mode: 'out', from: 55, to: 56.8, peak: 0.5, anchor: 'door' },
      ],
      heartbeat: { from: 48.5, to: 52, period: 0.9, peak: 0.22 },
      letterbox: { in: [59.5, 61.5], out: [85.5, 87.5], size: 0.085 },
      shake: { at: 55, length: 0.9, amount: 0.004 },
      seven: {
        pillar: { length: 1.8, height: 0.34 },
        shard: { size: 0.036, lift: 0.085, spin: 0.55, bob: 0.008 },
        tints: ['#ffcf8a', '#8fd6ff', '#a9b6ff', '#82e6d2', '#c9a8ff', '#9fd0f2', '#b9c9ff'],
        ribbon: { swing: 0.03, speed: 0.33 },
        packets: { count: 3, period: 3.4 },
        absorb: { from: 106, to: 111.5, sparks: 5, travel: 1.1, gap: 0.2 },
      },
      hand: { from: 46.6, to: 52.6, reach: [47, 50], letGo: [50.6, 52.4] },
      bursts: [
        { id: 'name', at: 4.6, length: 3.8, count: 26, anchor: 'name', spread: 'sides' },
        { id: 'let-go', at: 50.7, length: 2.6, count: 16, anchor: 'hand', spread: 'up' },
      ],
      finale: { trail: { count: 6, gap: 0.045 }, burst: { at: 118.5, length: 1.8 } },
    },
  },

  handover: {
    travel: [113.5, 118.5],
    swell: 2.4,
    veil: [118, 121],
    lampFade: [119.5, 121],
  },

  // Cues are the classic ones, except the rain. It is the game's own rain (the village has the same), and it does not stop:
  // it comes in under the wind from 1:53.5, fully by 1:59 (the owner's approved mix of 20 December), and carries through
  // the prompt until the village's own rain takes over, so there is no silence between the opening and the village.
  cues: SCRIPT.cues.map((c) => (c.id === 'cue.rain' ? { ...c, at: 113.5, until: Number.POSITIVE_INFINITY, fade: 5.5 } : c)),

  // The rest of the sound is the approved mix, in three parts cut where it is silent (see cinematicSounds.ts). Between them
  // there is true silence: 52.3 to 55.3 s, after Nour's light goes out, and 106 to 109.5 s, before the faint wind.
  beds: [
    { id: 'bed.a', sound: 'opening.a', at: 0 },
    { id: 'bed.b', sound: 'opening.b', at: 55.3 },
    { id: 'bed.c', sound: 'opening.c', at: 109.5 },
  ],
};

export type ScriptVersion = Script['version'];

/** `?version=classic` selects the classic opening; anything else is the revised one. */
export function scriptFor(search: string): Script {
  return new URLSearchParams(search).get('version') === 'classic' ? SCRIPT : SCRIPT_NOUR;
}
