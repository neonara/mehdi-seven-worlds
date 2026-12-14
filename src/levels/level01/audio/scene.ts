/**
 * What the village should sound like right now, worked out from plain facts.
 * No Web Audio, three.js or React, so all of it is tested in Node.
 */
import type { LoopSpec, Position } from '../../../core/audio/engine';
import { createGait } from '../../../player/gait';
import { spot } from '../interactables';
import { BOUNDS, BUILDINGS, CHURCH_TOWER, FOUNTAIN, type Building } from '../level01.config';
import type { WatcherStage } from '../story/story';
import { toWorld, underRoof } from '../structures';
import type { SoundId } from './sounds';

const EAR = 1.65;
const at = (p: { x: number; z: number }, y: number): Position => ({ x: p.x, y, z: p.z });
const building = (id: string) => BUILDINGS.find((b) => b.id === id)!;

export const RADIO_AT = at(spot('radio'), spot('radio').y);
export const GENERATOR_AT = at(spot('generator'), 1);
export const BELL_AT = at(toWorld(building('church'), CHURCH_TOWER.offsetX, CHURCH_TOWER.offsetZ), 14);
export const CHURCH_DOOR_AT = at(spot('church-door'), 1.5);
export const spotAt = (id: Parameters<typeof spot>[0]) => at(spot(id), spot(id).y);

/** Places where water runs off the roofs, and one leak inside the garage. */
export const DRIPS: readonly Position[] = [
  at(toWorld(building('house-a'), 3.2, 4.3), 2.6),
  at(toWorld(building('church'), -5.3, 1), 3),
  at(toWorld(building('garage'), 3.6, -2.6), 2.4),
];

export type Surface = 'cobble' | 'wood' | 'stone' | 'mud';

function inside(b: Building, x: number, z: number) {
  const cos = Math.cos(b.rotation);
  const sin = Math.sin(b.rotation);
  const lx = (x - b.x) * cos - (z - b.z) * sin;
  const lz = (x - b.x) * sin + (z - b.z) * cos;
  return Math.abs(lx) <= b.width / 2 && Math.abs(lz) <= b.depth / 2;
}

/** Matches the floors that are drawn: cobbles inside the walls, mud outside. */
export function surfaceAt(x: number, z: number): Surface {
  const room = BUILDINGS.find((b) => b.enterable && inside(b, x, z));
  if (room) return room.kind === 'house' ? 'wood' : 'stone';
  const paved = x >= BOUNDS.minX - 0.5 && x <= BOUNDS.maxX + 0.5 && z >= BOUNDS.minZ - 0.5 && z <= BOUNDS.maxZ + 0.5;
  return paved ? 'cobble' : 'mud';
}

export const indoors = (x: number, z: number) => underRoof(x, EAR, z);

export interface Footstep {
  surface: Surface;
  running: boolean;
}

/** Steps come from distance actually covered, so walking into a wall is silent. */
export function createFootsteps() {
  const gait = createGait();
  return {
    reset: () => gait.reset(),
    update(x: number, z: number, dt: number, grounded = true): Footstep | null {
      const { footfall, running } = gait.update(x, z, dt, grounded);
      return footfall ? { surface: surfaceAt(x, z), running } : null;
    },
  };
}

/** What the body does besides stepping, each heard once. */
export type Move = 'jump' | 'land' | 'crouch' | 'stand' | 'dodge';

export function createMoves() {
  let last: { airborne: boolean; crouched: boolean; dashing: boolean } | null = null;
  return {
    reset: () => void (last = null),
    update(y: number, crouch: number, dash: number): Move[] {
      const now = { airborne: y > 0, crouched: crouch > 0.5, dashing: dash > 0 };
      const before = last;
      last = now;
      if (!before) return [];
      const moves: Move[] = [];
      if (now.airborne !== before.airborne) moves.push(now.airborne ? 'jump' : 'land');
      if (now.crouched !== before.crouched) moves.push(now.crouched ? 'crouch' : 'stand');
      if (now.dashing && !before.dashing) moves.push('dodge');
      return moves;
    },
  };
}

/** 0 rested to 1 winded. Heard only: it does not slow anyone down. */
export function createExertion() {
  let value = 0;
  return {
    reset: () => void (value = 0),
    update(running: boolean, dt: number) {
      value = Math.max(0, Math.min(1, value + (running ? dt / 7 : -dt / 9)));
      return value;
    },
  };
}

export const breathVolume = (exertion: number) => Math.max(0, Math.min(1, (exertion - 0.45) * 2.5));

/** Something that happens now and then. `hold` puts it off, e.g. while someone is speaking. */
export function createOccasional(first: number, min: number, max: number, random: () => number = Math.random) {
  let wait = first;
  return {
    reset: () => void (wait = first),
    update(dt: number, hold = false) {
      wait -= dt;
      if (wait > 0) return false;
      if (hold) {
        wait = 4;
        return false;
      }
      wait = min + random() * (max - min);
      return true;
    },
  };
}

export interface Scene {
  x: number;
  z: number;
  /** Game time, for the gusting of the wind. */
  time: number;
  /** True during the title cards and narration. */
  intro: boolean;
  /** The dialogue line on screen. */
  line: string | null;
  stage: WatcherStage;
  generatorOn: boolean;
  /** Seconds since the generator was started; Infinity when resumed already running. */
  generatorFor: number;
  complete: boolean;
  exertion: number;
  /** From the Watcher. Null while it is not in the game. */
  chase: boolean;
  danger: number;
}

/** The radio's own lines, as opposed to what Mehdi says about it. */
export const onRadio = (line: string | null) => /^radio\.\d/.test(line ?? '');

type Track = LoopSpec & { id: SoundId };

function score(s: Scene): Track | null {
  if (s.complete) return { id: 'music.ending', fade: 3 };
  if (s.chase) return { id: 'music.chase', fade: 1 };
  if (s.intro) return { id: 'music.opening', fade: 2 };
  return s.stage === 'hunting' ? { id: 'music.suspense', fade: 6 } : null;
}

/** Every loop that should be sounding, by name. */
export function sceneLoops(s: Scene): Record<string, Track> {
  const sheltered = indoors(s.x, s.z);
  const loops: Record<string, Track> = {};
  const gust = 0.7 + 0.3 * Math.sin(s.time * 0.21) * Math.sin(s.time * 0.077 + 1);

  loops.rain = { id: 'amb.rain', volume: sheltered ? 0.5 : 1, lowpass: sheltered ? 1100 : 20_000, fade: 2 };
  loops.wind = { id: 'amb.wind', volume: (sheltered ? 0.3 : 1) * gust, lowpass: sheltered ? 600 : 20_000, fade: 3 };

  const near = (p: { x: number; z: number }, reach: number) => Math.hypot(p.x - s.x, p.z - s.z) < reach;
  if (near(FOUNTAIN, 28)) loops.fountain = { id: 'amb.fountain', position: at(FOUNTAIN, 0.8) };
  DRIPS.forEach((p, i) => {
    if (near(p, 16)) loops[`drip-${i}`] = { id: 'amb.drip', position: p };
  });

  if (s.generatorOn) {
    // The motor takes three seconds to come up to speed.
    const spin = Math.max(0, Math.min(1, (s.generatorFor - 0.8) / 3));
    if (s.generatorFor >= 0.8) {
      loops.generator = { id: 'generator.run', position: GENERATOR_AT, rate: 0.45 + 0.55 * spin, volume: 0.5 + 0.5 * spin, fade: 0.6 };
    }
  }
  if (onRadio(s.line)) loops.radio = { id: 'radio.static', position: RADIO_AT, fade: 0.25 };

  const breath = breathVolume(s.exertion);
  if (breath > 0) loops.breath = { id: 'player.breath', volume: breath, fade: 0.8 };
  if (s.danger > 0.2) loops.heartbeat = { id: 'player.heartbeat', volume: s.danger, rate: 0.9 + s.danger * 0.4, fade: 1 };

  const track = score(s);
  if (track) loops.music = track;
  return loops;
}
