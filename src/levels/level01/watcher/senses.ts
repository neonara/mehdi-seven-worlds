/**
 * The only way the Watcher learns anything about the player. Whatever is not
 * returned here, it does not know.
 */
import { segmentHitsBox, type Vec2 } from '../../../core/collision';
import { NOISE, WATCHER } from './watcher.config';

export type Box = Parameters<typeof segmentHitsBox>[2];

export interface Noise {
  x: number;
  z: number;
  radius: number;
}

/** What the game knows about the player this frame. */
export interface PlayerSense {
  x: number;
  z: number;
  /** As the camera: 0 faces -Z. */
  yaw: number;
  crouching: boolean;
  sprinting: boolean;
  flashlightOn: boolean;
  /** Holding the light button to stun. */
  flare: boolean;
  /** Id of the hiding place the player is in. */
  hiddenIn: string | null;
}

export interface Sightlines {
  walls: readonly Box[];
  cover: readonly Box[];
}

export const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Smallest angle between the way `yaw` faces and the direction to `to`. */
export function angleTo(from: Vec2, yaw: number, to: Vec2) {
  const d = distance(from, to);
  if (d === 0) return 0;
  const dot = (-Math.sin(yaw) * (to.x - from.x) - Math.cos(yaw) * (to.z - from.z)) / d;
  return Math.acos(Math.max(-1, Math.min(1, dot)));
}

export const yawTowards = (from: Vec2, to: Vec2) => Math.atan2(from.x - to.x, from.z - to.z);

export const blocked = (a: Vec2, b: Vec2, boxes: readonly Box[]) => boxes.some((w) => segmentHitsBox(a, b, w));

export const sightRange = (p: PlayerSense) =>
  p.flashlightOn ? WATCHER.sight.rangeFlashlight : p.crouching ? WATCHER.sight.rangeCrouched : WATCHER.sight.range;

export function canSee(watcher: Vec2 & { yaw: number }, player: PlayerSense, lines: Sightlines) {
  if (player.hiddenIn) return false;
  const d = distance(watcher, player);
  if (d > sightRange(player)) return false;
  if (d > WATCHER.sight.touch && angleTo(watcher, watcher.yaw, player) > WATCHER.sight.halfAngle) return false;
  if (blocked(watcher, player, lines.walls)) return false;
  return !(player.crouching && blocked(watcher, player, lines.cover));
}

/** Whether the player's flashlight is on the Watcher, as a plain beam or a held flare. */
export function inBeam(
  watcher: Vec2,
  player: PlayerSense,
  beam: { range: number; halfAngle: number },
  lines: Sightlines,
) {
  if (!player.flashlightOn || player.hiddenIn) return false;
  return (
    distance(player, watcher) <= beam.range &&
    angleTo(player, player.yaw, watcher) <= beam.halfAngle &&
    !blocked(player, watcher, lines.walls)
  );
}

export function canHear(watcher: Vec2, noise: Noise, walls: readonly Box[]) {
  const carry = blocked(watcher, noise, walls) ? noise.radius / 2 : noise.radius;
  return distance(watcher, noise) <= carry;
}

/** The sound of the player's own movement, or null when still. */
export function footstepNoise(p: PlayerSense, speed: number): Noise | null {
  if (speed < 0.4 || p.hiddenIn) return null;
  const radius = p.crouching ? NOISE.crouchStep : p.sprinting ? NOISE.sprintStep : NOISE.step;
  return { x: p.x, z: p.z, radius };
}
