/**
 * The mission countdown. No three.js or React: plain functions of the seconds
 * played, which the story advances in simulated steps (so a slow frame rate
 * cannot make it run faster or slower) and which stops when the game is not
 * being played.
 */

export const MISSION = {
  /** Ten minutes of play. The opening and every pause are not counted. */
  seconds: 600,
  /** Seconds left at which the player is told, largest first. */
  warnings: [300, 120, 60, 30],
} as const;

export type MissionLimits = { seconds: number; warnings: readonly number[] };

/** Seconds left, never below zero. */
export const secondsLeft = (played: number, limit = MISSION.seconds) => Math.max(0, limit - Math.max(0, played));

/** Whole seconds shown: rounds up, so 0:00 appears only when time has run out. */
export const shownSeconds = (played: number, limit = MISSION.seconds) => Math.ceil(secondsLeft(played, limit));

export const timeUp = (played: number, limit = MISSION.seconds) => played >= limit;

/** "m:ss". */
export function clockText(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The warnings passed going from `before` to `after` seconds left (largest first). */
export const warningsPassed = (before: number, after: number, warnings: readonly number[] = MISSION.warnings) =>
  warnings.filter((w) => before > w && after <= w);

/** How urgent the clock looks. Colour and a slow pulse only: nothing that covers the view. */
export type Urgency = 'calm' | 'low' | 'high' | 'critical';

/** Each warning in turn raises the urgency one step: 5:00 amber, 2:00 orange, 1:00 red and pulsing. */
export function urgency(left: number, warnings: readonly number[] = MISSION.warnings): Urgency {
  const passed = warnings.filter((w) => left <= w).length;
  return (['calm', 'low', 'high', 'critical', 'critical'] as const)[Math.min(passed, 4)];
}

/** What the warning says. */
export function warningText(left: number): string {
  return left >= 60 ? `${Math.round(left / 60)} minute${left >= 120 ? 's' : ''} left` : `${left} seconds left`;
}
