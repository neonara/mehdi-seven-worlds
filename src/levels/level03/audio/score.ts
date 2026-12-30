/** Which music World 3 wants now. Pure. Quiet is the rule: nothing plays until the Matron walks, so her steps are heard first. */
export interface Scene { ended: boolean; fighting: boolean; hunted: boolean; prowling: boolean }
export interface Tune { id: 'music.suspense' | 'music.chase' | 'music.ending'; volume: number; fade: number }

export function musicFor(s: Scene): Tune | null {
  if (s.ended) return { id: 'music.ending', volume: 1, fade: 3 };
  if (s.fighting) return { id: 'music.chase', volume: 0.7, fade: 2 };
  if (s.hunted) return { id: 'music.chase', volume: 0.5, fade: 1.5 };
  if (s.prowling) return { id: 'music.suspense', volume: 0.6, fade: 4 };
  return null;
}
/** Seconds the chase goes on after he has been lost, so that it does not start and stop at every corner. */
export const CHASE_HOLD = 6;
