/** Things that break: how much each takes and when it goes. Pure. */
import { BREAKABLES } from './config';

export type BreakableKind = keyof typeof BREAKABLES;

export interface Breakable {
  kind: BreakableKind;
  health: number;
  broken: boolean;
}

export const newBreakable = (kind: BreakableKind): Breakable => ({ kind, health: BREAKABLES[kind].health, broken: false });

/** A hit. Something already broken takes nothing and breaks no more. */
export function hurt(b: Breakable, damage: number): { breakable: Breakable; broke: boolean } {
  if (b.broken || damage <= 0) return { breakable: b, broke: false };
  const health = Math.max(0, b.health - damage);
  return health === 0 ? { breakable: { ...b, health, broken: true }, broke: true } : { breakable: { ...b, health }, broke: false };
}
