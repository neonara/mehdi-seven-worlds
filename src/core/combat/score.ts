/**
 * Points. Every award has an id and counts once, and fighting awards have a
 * ceiling, so nothing can be farmed by doing it again.
 */
export const POINTS = {
  /** An important find: the flashlight, a generator part, the pipe, the key, the fragment. */
  item: 100,
  /** A bandage. */
  supply: 50,
  secret: 100,
  objective: 200,
  photograph: 100,
  dodge: 25,
  stun: 150,
  escape: 300,
  /** Its Resolve run out: the Watcher driven off with the pipe. */
  driven: 300,
  level: 500,
  /** A bug killed, once each (its spawn point is its id). The numbers match BUGS in config.ts. */
  crawler: 50,
  shellback: 150,
  /** World 3's staff, once each. */
  orderly: 100,
  matron: 1000,
} as const;

export type Award = keyof typeof POINTS;

/** Most of these that can score in one attempt at a level. */
export const LIMITS: Partial<Record<Award, number>> = { dodge: 10, stun: 5, driven: 3, crawler: 8, shellback: 2, orderly: 7 };
/** Fighting awards this close together multiply: ×1, ×1.5, ×2, up to ×3. */
export const COMBO = { seconds: 4, step: 0.5, max: 3 };

const FIGHTING: ReadonlySet<Award> = new Set<Award>(['dodge', 'stun', 'driven']);

export interface Score {
  total: number;
  /** "kind:id" of everything already counted. */
  given: readonly string[];
  chain: number;
  chainLeft: number;
}

export const newScore = (): Score => ({ total: 0, given: [], chain: 0, chainLeft: 0 });

export const multiplier = (chain: number) => Math.min(COMBO.max, 1 + COMBO.step * Math.max(0, chain - 1));

export function award(score: Score, kind: Award, id: string): { score: Score; points: number } {
  const key = `${kind}:${id}`;
  const count = score.given.filter((g) => g.startsWith(`${kind}:`)).length;
  if (score.given.includes(key) || count >= (LIMITS[kind] ?? Infinity)) return { score, points: 0 };
  const fighting = FIGHTING.has(kind);
  const chain = fighting ? (score.chainLeft > 0 ? score.chain + 1 : 1) : score.chain;
  const points = Math.round(POINTS[kind] * (fighting ? multiplier(chain) : 1));
  return {
    score: {
      total: score.total + points,
      given: [...score.given, key],
      chain,
      chainLeft: fighting ? COMBO.seconds : score.chainLeft,
    },
    points,
  };
}

/** How many bugs of each kind have been killed, from what was awarded. */
export const bugsKilled = (score: Score) => ({
  crawler: score.given.filter((g) => g.startsWith('crawler:')).length,
  shellback: score.given.filter((g) => g.startsWith('shellback:')).length,
});

export const tickScore = (score: Score, dt: number): Score =>
  score.chainLeft > 0 ? { ...score, chainLeft: Math.max(0, score.chainLeft - dt) } : score;
