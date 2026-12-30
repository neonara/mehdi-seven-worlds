/**
 * The Drowned Choir, as approved on 28 December 2026 (game_media/review/choir-design-12-28): the look, a lantern that leaves
 * the player's back dark, and 3.8 m/s. The beach and the quay came
 * first; the causeway and the lighthouse stair were added on the owner's word the same day.
 */
export type Outfit = 'coat' | 'dress' | 'cap';

export const CHOIR = {
  /** Metres a second, in the dark. Faster than walking (3.2), far slower than running (8.1). */
  speed: 3.8,
  /** The carried lantern's light, as they feel it: ahead of the player only. `half` is degrees either side of straight ahead. */
  lantern: { reach: 7, half: 60 },
  /** Nothing that is not lit may come nearer to the burning beacon than this, and nothing in it may move. */
  beacon: 6,
  /** Half a body's width: light on any part of one holds it. */
  body: 0.25,
  /** The embrace: within `contact`, `damage`, `under` seconds under water, and `back` metres back toward the last light. */
  embrace: { contact: 0.8, damage: 20, under: 1.2, back: 2 },
  /** Seconds one is gone after an embrace, and the least time between two embraces. */
  gone: 45,
  every: 8,
  /** While it may not embrace, one waits this far off. */
  wait: 1.4,
  /** One that comes back does so unseen and at least this far away. */
  clear: 10,
  /** Seconds one hangs back after a dodge slips it. */
  slipped: 1.5,
  /** How solid one is, and how close two stand to each other. */
  radius: 0.28,
  apart: 1,
  /** What counts as looking at one, in degrees either side of straight ahead. */
  view: 58,
  /** The mark at the edge of the screen: something is this near, in the dark. */
  mark: 6,
} as const;

/**
 * The lantern's flame (flame.ts). `lasts` seconds of holding one still, `recovers` seconds back to full; out for `dark` seconds, then
 * it catches again at `again`. `low` is how much light is left just before it goes.
 */
export const FLAME = { lasts: 7, recovers: 6, dark: 3, again: 0.6, low: 0.3 } as const;

/**
 * Lighting the quay beacon: `seconds` of holding the key, kept when it is let go but lost at `dies` a second. From `helps` of the way
 * the young fire holds the Choir off as a lit one does, from `first` metres. An embrace puts it out, and there `every` seconds pass before the next.
 */
export const KINDLE = { seconds: 7, dies: 0.03, helps: 0.6, first: 3.4, every: 4 } as const;

/**
 * Driven under: the lantern kept on one for `after` seconds, within `near` metres. It is gone for `gone` seconds. On the quay and the
 * causeway only: on the stair one has to be passed.
 */
export const DRIVEN = { near: 5, after: 1.5, gone: 6 } as const;

/** Seconds one takes to go down when it is sent away, and seconds the line about them stays the first time they come. */
export const SINK = 2;
export const TOLD = 7;

/**
 * Out of the cannery (escape.ts). Each comes up through the water over `rise` seconds, and can do nothing until it has; never within
 * `room` metres of the player. `every`: the least time between two embraces there. Past `out` (z) the player is clear.
 */
export const ESCAPE = { rise: 1.4, room: 2.2, every: 5, out: -0.7 } as const;

/** Which part of the story one belongs to: each comes and goes with it (live.ts). */
export type Group = 'beach' | 'quay' | 'cannery' | 'causeway' | 'stair';

export interface Post {
  id: string;
  group: Group;
  outfit: Outfit;
  x: number;
  z: number;
  yaw: number;
  /** On the lighthouse stair: how far round and up, in radians from its foot, instead of a place on the ground. */
  turn?: number;
  /** In the cannery: seconds after the sluice gives way that it begins to come up. */
  comes?: number;
}

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** On the low flats beside the causeway. It comes closer when it is not watched, and keeps its distance. */
export const BEACH: Post = { id: 'beach', group: 'beach', outfit: 'dress', x: -9, z: -36, yaw: 0 };
export const BEACH_ZONE = { x0: -13, x1: -5, z0: -46, z1: -21 } as const;
export const BEACH_KEEPS = 9;

/** The pier's mouth is the only way onto it. */
export const PIER = { x0: 4, x1: 8, z: -14, mouth: { x: 6, z: -12.6 } } as const;

/**
 * Where those on the ground can walk (`zone`), where the player is for them to stir (`stir`), and how near (`near`). The
 * refuge posts stand above the causeway's reach: nobody is taken from one.
 */
export const GROUND: Record<'quay' | 'cannery' | 'causeway', { zone: Rect; stir: Rect; near: number }> = {
  quay: { zone: { x0: -3, x1: 22, z0: -33.5, z1: -8.5 }, stir: { x0: 1, x1: 11, z0: -34, z1: -12 }, near: 60 },
  // The flooded floor and its steps, not the yard at their head.
  cannery: { zone: { x0: -21.6, x1: -10.4, z0: -11.6, z1: -1.2 }, stir: { x0: -22, x1: -10, z0: -12, z1: ESCAPE.out }, near: 60 },
  causeway: { zone: { x0: -13, x1: 0.7, z0: -69, z1: -21 }, stir: { x0: -14, x1: 2.4, z0: -70, z1: -20 }, near: 13 },
};
/** More than this above or below the player, one cannot reach. */
export const REACH_UP = 1.2;

const TURN = Math.PI * 2;
/** On the stair. `near` is along the steps, in metres; the lower one rises once the player has climbed past `passed`, and is told how to pass one from `told`. */
export const STAIR = { from: 0.3 * TURN, to: 3.05 * TURN, near: 9, middle: 1.6, wall: 2.15, passed: 1.35 * TURN, told: 0.15 * TURN } as const;

export const POSTS: readonly Post[] = [
  BEACH,
  // On the way to the beacon: one ahead on the pier, one that will be behind.
  { id: 'pier', group: 'quay', outfit: 'coat', x: 5.1, z: -24.5, yaw: 0 },
  { id: 'wall', group: 'quay', outfit: 'cap', x: 2.4, z: -12.6, yaw: 0.35 },
  // Between the paraffin and the door: one to the side, one on the steps in line with the door, one behind.
  { id: 'floor', group: 'cannery', outfit: 'cap', x: -19, z: -7, yaw: 2.4, comes: 0.6 },
  { id: 'steps', group: 'cannery', outfit: 'coat', x: -15.7, z: -3.4, yaw: Math.PI, comes: 1.2 },
  { id: 'wheel', group: 'cannery', outfit: 'dress', x: -12.6, z: -10.6, yaw: -1.6, comes: 2.6 },
  // Between the refuge posts, two on the stones and two out on the mud.
  { id: 'near', group: 'causeway', outfit: 'cap', x: -2.3, z: -33.5, yaw: 0.1 },
  { id: 'mud', group: 'causeway', outfit: 'dress', x: -6.5, z: -43, yaw: 0.4 },
  { id: 'stones', group: 'causeway', outfit: 'coat', x: 0.2, z: -48, yaw: 0 },
  { id: 'far', group: 'causeway', outfit: 'dress', x: -5.5, z: -58.5, yaw: 0.4 },
  // One above, one below.
  { id: 'above', group: 'stair', outfit: 'dress', x: 0, z: 0, yaw: 0, turn: 2.3 * TURN },
  { id: 'below', group: 'stair', outfit: 'coat', x: 0, z: 0, yaw: 0, turn: 0.3 * TURN },
];
