/**
 * The opening film (chosen by the owner, 28 December 2026): one finished video with its own sound, subtitles, title and
 * painted "Click to enter". It is the default opening; the two drawn ones stay, for review and as a backup, behind
 * `?version=nour` and `?version=classic`.
 */
export const FILM = {
  duration: 161.333,
  /** The painted "Click to enter" is on screen from here to the end: a press now enters the game. */
  promptAt: 160,
  /**
   * The longest black in the film (68.6 to 69.8 s). The village is built under it, so the freeze that building causes
   * is not seen.
   */
  sceneMountAt: 68.7,
  large: 'assets/cinematic/opening-film-1080.mp4',
  small: 'assets/cinematic/opening-film-720.mp4',
} as const;

/** Phones and small windows get the lighter copy. `pixels` is the window's width in real screen pixels. */
export const filmUrl = (touch: boolean, pixels: number) => (touch || pixels <= 1280 ? FILM.small : FILM.large);
