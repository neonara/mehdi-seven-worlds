/**
 * What the use key does in a world other than the first: that world registers its handlers here while it is mounted, and
 * the keyboard and touch controls call them. World 1 has its own (the story's `act`), so these stay empty there.
 */
export const worldActions: {
  /** E, or the touch Use button, pressed. */
  use: (() => void) | null;
  /** Space or Enter pressed: closes whatever card is open. True when one was, and then Space is not also a jump. */
  dismiss: (() => boolean) | null;
  /** H, or the touch Heal button. */
  heal: (() => void) | null;
  /** F, or the touch Light button. */
  torch: (() => void) | null;
  /** Any other key while something on screen wants it (a keypad). True when it was used up. */
  key: ((code: string) => boolean) | null;
  /** Whether a click swings the pipe now, in a world that has no other fighting in it. */
  strikes: (() => boolean) | null;
} = { use: null, dismiss: null, heal: null, torch: null, key: null, strikes: null };
