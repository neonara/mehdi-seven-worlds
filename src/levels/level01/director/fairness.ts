/**
 * The rules that keep the village fair. Nothing here is rendered: each one is a
 * question the director asks before it lets something happen, and each is
 * tested on its own. Most of this stage's events cannot hurt anyone; the rules
 * are written and tested now so hostile events, when they are approved, start
 * from them.
 */
export const FAIR = {
  /** Nothing hostile appears closer than this, in metres. */
  spawnDistance: 20,
  /** Half the angle, in degrees, of what counts as in view. Nothing spawns inside it. */
  viewHalfAngle: 65,
  /** Seconds of play before anything hostile may start, and seconds left before it must stop. */
  noHostileBefore: 45,
  noHostileLast: 30,
  /** No more hits than this may be possible from one event. */
  hitBudget: 6,
  /** Most extra seconds the whole run may cost the player. */
  timeTax: 45,
  /** Nothing starts in the first seconds, and nothing starts in the last. */
  firstQuiet: 20,
  lastQuiet: 30,
};

/** The way a camera with this yaw looks, on the ground. */
export const forward = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

/** The angle, in degrees, between where the player looks and the direction to a point. 180 is directly behind. */
export function angleOff(p: { x: number; z: number; yaw: number }, at: { x: number; z: number }): number {
  const dx = at.x - p.x;
  const dz = at.z - p.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return 0;
  const f = forward(p.yaw);
  const cos = Math.min(1, Math.max(-1, (f.x * dx + f.z * dz) / length));
  return (Math.acos(cos) * 180) / Math.PI;
}

export const inView = (p: { x: number; z: number; yaw: number }, at: { x: number; z: number }, half: number = FAIR.viewHalfAngle) =>
  angleOff(p, at) <= half;

/** Whether something hostile may appear at `at`: far enough, and out of sight. */
export function canSpawnAt(
  p: { x: number; z: number; yaw: number },
  at: { x: number; z: number },
  rules: { minDistance?: number; half?: number } = {},
): boolean {
  const { minDistance = FAIR.spawnDistance, half = FAIR.viewHalfAngle } = rules;
  return Math.hypot(at.x - p.x, at.z - p.z) >= minDistance && !inView(p, at, half);
}

/** Whether anything hostile may start at all, given the clock. */
export function hostileAllowed(played: number, left: number): boolean {
  return played >= FAIR.noHostileBefore && left > FAIR.noHostileLast;
}

/** Whether anything at all may start: not in the opening seconds, not in the last. */
export function mayStartAnything(played: number, left: number): boolean {
  return played >= FAIR.firstQuiet && left > FAIR.lastQuiet;
}

export interface Budget {
  hits: number;
  tax: number;
}

export const emptyBudget = (): Budget => ({ hits: 0, tax: 0 });

/** Whether an event that could land `hits` and cost `seconds` still fits what the run has left. */
export function fitsBudget(spent: Budget, hits: number, seconds = 0): boolean {
  return spent.hits + hits <= FAIR.hitBudget && spent.tax + seconds <= FAIR.timeTax;
}
