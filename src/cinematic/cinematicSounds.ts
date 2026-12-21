/**
 * The sounds only the opening cinematic may play: its own list, apart from the game's (src/levels/level01/audio/approved.ts,
 * which this file never touches). A sound here is not in the village's sound table, so the village cannot play it, and
 * adding one here turns on nothing in World 1.
 *
 * They are the three parts of the mix the owner approved on 20 December 2026 after listening to it
 * (game_media/review/cinematic-12-17/sound-mix-1/index.html), rendered by `node tools/cinematic-sound-mix-1.mjs --export`.
 * The mix is cut where it is silent, so the parts are separated by true silence, and the rain is not in them: it is the
 * game's own rain (`amb.rain`, on the game's approved list), played by the game's engine, so the handover to the village
 * is the same rain.
 */
export interface CinematicSoundFile {
  /** Relative to the site's base. */
  url: string;
  /** Seconds, as the file's own header says. A test checks it. */
  duration: number;
  /** Where it comes from, in words: sources and licences are in public/assets/PROVENANCE.md. */
  about: string;
}

export const CINEMATIC_SOUNDS = {
  'opening.a': {
    url: 'assets/cinematic-audio/opening-a.mp3',
    duration: 52.3,
    about: 'From 0:00 to the light going out: air, the shimmer for Mehdi and Nour, the hum, three sparks, the click. Ends in silence.',
  },
  'opening.b': {
    url: 'assets/cinematic-audio/opening-b.mp3',
    duration: 50.7,
    about: 'From the door at 0:55.3 to 1:46: the door, the story-tension bed, the seven glass notes. Ends in silence.',
  },
  'opening.c': {
    url: 'assets/cinematic-audio/opening-c.mp3',
    duration: 12,
    about: 'From 1:49.5 to the end: faint wind that opens up as the first light reaches the lamp (the rain is the game\'s own).',
  },
} as const satisfies Record<string, CinematicSoundFile>;

export type CinematicSoundId = keyof typeof CINEMATIC_SOUNDS;

/** The ids, for a test and for anything that wants to ask "is this one of the opening's own?". */
export const CINEMATIC_SOUND_IDS: ReadonlySet<string> = new Set(Object.keys(CINEMATIC_SOUNDS));
