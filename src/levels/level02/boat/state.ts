/** The crossing under way, if one is: kept apart from live.ts so the story can see it. */
export interface Voyage {
  phase: 'board' | 'sail' | 'land';
  /** Seconds into the phase. */
  t: number;
  from: { x: number; z: number; ground: number };
}
export const liveBoat: { v: Voyage | null } = { v: null };
/** He has stepped over the rope: he is the boat's until it sets him down. */
export const boards = (from: Voyage['from']) => void (liveBoat.v = { phase: 'board', t: 0, from: { ...from } });
