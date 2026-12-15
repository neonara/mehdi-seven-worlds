/** Which way a dodge goes. Pure, so it is tested in Node. */

export interface Vec2 {
  x: number;
  z: number;
}

/** Something a dodge must not end within the reach of: where it stands and how far its blow reaches. */
export interface Threat extends Vec2 {
  reach: number;
}

const unit = (v: Vec2): Vec2 => {
  const length = Math.hypot(v.x, v.z);
  return length > 1e-6 ? { x: v.x / length, z: v.z / length } : { x: 0, z: 0 };
};

/**
 * The direction of a dodge, as a unit vector.
 *
 * `way` is what the controls ask for: where the player steers, or straight back when they do not.
 * A steered dodge always goes where it is steered. An unsteered one goes straight back, except when
 * that would leave the player still within the threat's reach (it is behind them, or nearly): then it
 * goes straight away from the threat instead. `distance` is how far a dodge carries.
 */
export function dodgeWay(way: Vec2, steered: boolean, from: Vec2, threat: Threat | null, distance: number): Vec2 {
  const chosen = unit(way);
  if (steered || !threat) return chosen;
  const end = { x: from.x + chosen.x * distance, z: from.z + chosen.z * distance };
  if (Math.hypot(end.x - threat.x, end.z - threat.z) > threat.reach) return chosen;
  const away = unit({ x: from.x - threat.x, z: from.z - threat.z });
  return away.x === 0 && away.z === 0 ? chosen : away;
}
