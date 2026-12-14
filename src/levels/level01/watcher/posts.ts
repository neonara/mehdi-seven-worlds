/** Where the Watcher walks, enters and leaves, and what it can see past. */
import type { Vec2 } from '../../../core/collision';
import { BUILDINGS, CAR } from '../level01.config';
import { footprint, modelBounds, PROPS } from '../props';
import { CHURCH_DOOR, toWorld } from '../structures';

const point = (x: number, z: number): Vec2 => ({ x, z });

/** The round it walks, in order. */
export const PATROL: readonly Vec2[] = [
  point(-19, 2),
  point(-8, 1),
  point(-2, 9),
  point(10, 11),
  point(19, 3),
  point(9, -4),
  point(3, -13),
  point(-4, -20),
  point(-17, -16),
  point(-17, -3),
];

/** A step outside and a step inside each building that can be entered. */
const doorways = BUILDINGS.filter((b) => b.enterable).flatMap((b) => {
  const x = b.id === 'church' ? CHURCH_DOOR.x : 0;
  return [toWorld(b, x, b.depth / 2 + 1.2), toWorld(b, x, b.depth / 2 - 1.8), toWorld(b, 0, 0)];
});

/** Used only when the grid is unavailable. */
export const WAYPOINTS: readonly Vec2[] = [
  ...PATROL,
  ...doorways,
  point(-27, 4),
  point(0, 5),
  point(-6, -5),
  point(6, -26),
  point(20, -23),
  point(24, -27),
  point(27, -4),
  point(-8, 17),
  point(13, 18),
];

/** Dark edges of the village: it comes from one of these and leaves to one. */
export const EDGES: readonly Vec2[] = [point(-30, -30), point(-30, 26), point(32, 24), point(33, -12), point(6, -35), point(8, 29)];

/** The first sighting: it steps out, shows itself, and walks off. */
export const GLIMPSES: ReadonlyArray<{ from: Vec2; show: Vec2; exit: Vec2 }> = [
  { from: point(-22, -20), show: point(-17, -4), exit: point(-30, -30) },
  { from: point(-22, 24), show: point(-9, 8), exit: point(-30, 26) },
  { from: point(30, 22), show: point(14, 9), exit: point(32, 24) },
  { from: point(30, -16), show: point(8, -3), exit: point(33, -12) },
];

/** Where it stands watching as you leave. */
export const FAREWELL: readonly Vec2[] = [point(-30, -30), point(33, -12), point(6, -35), point(32, 24)];

/** Things tall enough to hide a crouching player: solid props above waist height, and the car. */
export const COVER = [
  ...PROPS.filter((p) => p.solid && p.model !== 'PROP_GateRear' && modelBounds(p.model).max[1] * p.scale + p.y >= 0.75).map(
    footprint,
  ),
  { kind: 'box' as const, ...CAR },
];
