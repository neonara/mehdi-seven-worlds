/** What an explosion does at a distance. Pure. */
import { BAZOOKA } from './config';

/** The share of the full damage `distance` metres from the middle: all of it close in, `edge` at the rim, none past it. */
export function blastShare(distance: number): number {
  const { radius, core, edge } = BAZOOKA.blast;
  if (distance > radius) return 0;
  if (distance <= core) return 1;
  return 1 - (1 - edge) * ((distance - core) / (radius - core));
}
