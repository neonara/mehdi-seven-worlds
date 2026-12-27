/**
 * What the use key does in a world other than the first: that world registers its handlers here while it is mounted, and
 * the keyboard and touch controls call them. World 1 has its own (the story's `act`), so these stay empty there.
 */
export const worldActions: {
  /** E, or the touch Use button, pressed. */
  use: (() => void) | null;
  /** Space or Enter pressed: closes whatever card is open, if one is. */
  dismiss: (() => void) | null;
} = { use: null, dismiss: null };
