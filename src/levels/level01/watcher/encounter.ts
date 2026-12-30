/**
 * How the Watcher and the player meet: what it is told about them, and what its
 * actions mean for the story. No three.js or React, so it is tested in Node.
 */
import type { Collider } from '../../../core/collision';
import { createGait, RUNNING } from '../../../player/gait';
import { watcherStage, type LineId, type StoryState } from '../story/story';
import { createWatcher, summon, updateWatcher, type BlowRecord, type Stimulus, type WatcherEvent, type WatcherState, type World } from './brain';
import { angleTo, blocked, distance, footstepNoise, type Noise, type PlayerSense } from './senses';
import { NOISE, WATCHER } from './watcher.config';

/**
 * What stops the player walking into it. The view keeps it where the Watcher is;
 * far off and without size, it blocks nothing.
 */
export const watcherBody: Extract<Collider, { kind: 'circle' }> = { kind: 'circle', x: 1e6, z: 1e6, radius: 0 };
/** Where its head is as drawn, for a shot to the head: the hood and what is in it. No radius while there is none to hit. */
export const watcherHead = { x: 0, y: 0, z: 0, radius: 0 };

/**
 * What the Watcher is doing, for the sound only: its state and speed, and the brain events since the sound last
 * looked. Nothing in the game reads it back.
 */
export const watcherSignal: { present: boolean; state: WatcherState; speed: number; events: WatcherEvent[] } = {
  present: false,
  state: 'idle',
  speed: 0,
  events: [],
};

/** Whether a light or a heavy pipe blow would tell on it right now (brain `feelsBlow`), for the pipe. */
export const watcherGuard = { light: false, heavy: false };

/** A dodge that took you out of reach still counts, if it was this close. */
const NEAR_MISS = 3.5;

export interface Body {
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouch: number;
  dash: { left: number };
}

export type Happening =
  | { kind: 'say'; lines: LineId[]; urgent?: boolean }
  | { kind: 'spotted' }
  | { kind: 'escaped' }
  | { kind: 'strike'; id: string; damage: number }
  | { kind: 'dodged'; id: string }
  | { kind: 'stunned'; id: string }
  /** A pipe blow reached it: what it did, for the view and the camera. */
  | { kind: 'blow'; blow: BlowRecord }
  /** Its Resolve ran out. */
  | { kind: 'driven'; id: string }
  /** The player's power took hold of it. */
  | { kind: 'frozen' }
  /** It is dead, and does not come back. */
  | { kind: 'killed'; id: string }
  /** The third weapon has brought it back, and it is on its way. */
  | { kind: 'back' };

export function createEncounter(seed = 1) {
  return {
    watcher: createWatcher((seed % 2147483646) + 1),
    gait: createGait(),
    seed,
    grace: WATCHER.grace as number,
    swing: 0,
    stuns: 0,
    drives: 0,
    kills: 0,
    /** Seconds until it is sent for the player, once the third weapon has called it. Null: not called, or already sent. */
    call: null as number | null,
    called: false,
    dodgedSwing: false,
    sighted: false,
    unseenFor: 0,
    chased: false,
    /** You walked up to the first glimpse: it hunts you for this one fight, whatever the story says. */
    provoked: false,
    /** That fight has happened; it does not come again before the story's own hunt. */
    fought: false,
    wasWithdrawing: false,
    airborne: false,
    last: null as { x: number; z: number } | null,
  };
}

export type Encounter = ReturnType<typeof createEncounter>;

/** Advances by one frame of play. */
export function stepEncounter(
  e: Encounter,
  body: Body,
  story: StoryState,
  world: World,
  dt: number,
  /** What the player has done to it since the last frame. */
  stimuli: readonly Stimulus[] = [],
  /** Every bug is dead, so it can be killed. */
  mortal = false,
): Happening[] {
  const out: Happening[] = [];
  const natural = watcherStage(story);
  // Killed, and called back: a new one, with nothing of the old fight in it.
  if (e.watcher.dead && natural !== 'absent') e.watcher = createWatcher((e.seed % 2147483646) + 2 + e.kills);
  const w = e.watcher;
  if (story.watcherBack !== e.called) {
    e.called = story.watcherBack;
    e.call = e.called ? WATCHER.back.after : null;
  }

  const speed = e.last && dt > 0 ? Math.hypot(body.x - e.last.x, body.z - e.last.z) / dt : 0;
  e.last = { x: body.x, z: body.z };
  const player: PlayerSense = {
    x: body.x,
    z: body.z,
    yaw: body.yaw,
    crouching: body.crouch > 0.5,
    sprinting: speed > RUNNING,
    flashlightOn: story.flashlightOn,
    // Stunning it with the light has no control yet.
    flare: false,
    hiddenIn: null,
  };

  const noises: Noise[] = [];
  const stride = e.gait.update(body.x, body.z, dt, body.y === 0);
  const step = stride.footfall ? footstepNoise(player, speed) : null;
  if (step) noises.push(step);
  if (e.airborne && body.y === 0) noises.push({ x: body.x, z: body.z, radius: NOISE.landing });
  e.airborne = body.y > 0;

  e.grace = Math.max(0, e.grace - dt);
  // The first close encounter is a fight: walk up to the glimpse (nothing between you) and it hunts you.
  if (
    !e.provoked && !e.fought && natural === 'glimpse' && e.grace === 0 && w.present && w.stage === 'glimpse' &&
    distance(w, player) <= WATCHER.glimpse.provoke && !blocked(w, player, world.lines.walls)
  ) {
    e.provoked = true;
  }
  // The story's own hunt, or the bell, takes over from a provoked one.
  if (e.provoked && natural !== 'glimpse') e.provoked = false;
  const stage = e.grace > 0 ? 'absent' : e.provoked ? 'hunting' : natural;
  for (const event of updateWatcher(w, { player, stage, noises, stimuli, mortal }, world, dt)) {
    if (watcherSignal.events.length < 32) watcherSignal.events.push(event);
    // A stagger does not score. Breaking a segment of its Resolve does, and driving it off scores more.
    if (event === 'blow') {
      out.push({ kind: 'blow', blow: { ...w.blow } });
    } else if (event === 'stunned') {
      out.push({ kind: 'stunned', id: `watcher-${e.seed}-stun-${++e.stuns}` });
    } else if (event === 'driven') {
      out.push({ kind: 'driven', id: `watcher-${e.seed}-driven-${++e.drives}` });
    } else if (event === 'frozen') {
      out.push({ kind: 'frozen' });
    } else if (event === 'killed') {
      out.push({ kind: 'killed', id: `watcher-${e.seed}-killed-${++e.kills}` });
    } else if (event === 'windup') {
      e.swing++;
      e.dodgedSwing = false;
    } else if (event === 'spotted' && !e.chased) {
      e.chased = true;
      out.push({ kind: 'spotted' }, { kind: 'say', lines: ['watcher.chase'], urgent: true });
    } else if (event === 'hit') {
      out.push({ kind: 'strike', id: `watcher-${e.seed}-${e.swing}`, damage: WATCHER.attack.damage });
    } else if (event === 'missed' && e.dodgedSwing && distance(w, player) <= NEAR_MISS) {
      out.push({ kind: 'dodged', id: `watcher-${e.seed}-${e.swing}` });
    }
  }
  if (w.state === 'attack' && !w.struck && body.dash.left > 0) e.dodgedSwing = true;

  // Driven off by a stun: that is not an escape, and the next sighting is a new chase.
  if (w.state === 'withdraw') e.chased = false;

  // A provoked fight ends when it has been driven off and has finished pulling back, or when you have lost it.
  if (e.provoked) {
    const lost = w.state === 'return' && !e.chased;
    if ((e.wasWithdrawing && w.state !== 'withdraw') || lost) {
      e.provoked = false;
      e.fought = true;
    }
  }
  e.wasWithdrawing = w.state === 'withdraw';

  // It has given up and is walking back to its round.
  if (e.chased && w.present && w.stage === 'hunting' && w.state === 'return') {
    e.chased = false;
    out.push({ kind: 'escaped' }, { kind: 'say', lines: ['watcher.escaped'] });
  }

  if (e.call !== null) {
    e.call = Math.max(0, e.call - dt);
    if (e.call === 0 && summon(w, player)) {
      e.call = null;
      out.push({ kind: 'back' });
    }
  }

  // It showed itself to nobody: later it tries again.
  if (!e.sighted && !w.present && w.glimpsed && w.stage === 'glimpse') {
    e.unseenFor += dt;
    if (e.unseenFor >= WATCHER.glimpse.again) {
      e.unseenFor = 0;
      w.glimpsed = false;
      w.watched = 0;
    }
  }
  if (!e.sighted && w.present && w.stage === 'glimpse') {
    const { farthest, halfAngle } = WATCHER.glimpse;
    const inView = distance(player, w) <= farthest && angleTo(player, player.yaw, w) <= halfAngle;
    if (inView && !blocked(player, w, world.lines.walls)) {
      e.sighted = true;
      out.push({ kind: 'say', lines: ['watcher.seen1', 'watcher.seen2'] });
    }
  }
  return out;
}

export type Threat =
  | 'calm'
  | 'listening'
  | 'seen'
  | 'striking'
  /** Reeling from a blow. */
  | 'staggered'
  /** Its strike missed: it is open to a counter. */
  | 'recovering'
  /** Out of Resolve (or shoved off): pulling back and out of the fight. */
  | 'driven'
  /** Back from a drive-off and not yet on to you. */
  | 'returning'
  /** Held still by the player's power. */
  | 'frozen'
  /** Killed, and going down. */
  | 'dead';

/** Levels that show its Resolve: the ones in which a blow can matter. */
export const SHOWS_RESOLVE: ReadonlySet<Threat> = new Set<Threat>(['seen', 'striking', 'staggered', 'recovering', 'driven', 'returning', 'frozen']);

/**
 * What the player is warned of. The game has no sound yet, so this is the only warning from behind,
 * and the only account of what the last blow did: it stays up as long as the state it names.
 * `resolve` is its Resolve from 0 to 1.
 */
export function threat(
  e: Encounter,
  player: { x: number; z: number; yaw: number },
): { level: Threat; bearing: number; resolve: number } {
  const w = e.watcher;
  const dx = w.x - player.x;
  const dz = w.z - player.z;
  // 0 is straight ahead, positive to the right.
  const bearing = Math.atan2(
    dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw),
    -dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw),
  );
  let level: Threat = 'calm';
  if (w.present && w.stage === 'hunting') {
    const near = distance(w, player) <= 20;
    if (w.dying > 0) level = 'dead';
    else if (w.frozen > 0) level = 'frozen';
    else if (w.state === 'withdraw') level = near ? 'driven' : 'calm';
    else if (w.state === 'stunned') level = 'staggered';
    else if (w.state === 'attack' && !w.struck) level = 'striking';
    else if (w.open > 0) level = 'recovering';
    else if (w.returning && (w.state === 'return' || w.state === 'patrol')) level = near ? 'returning' : 'calm';
    else if (w.state === 'chase' || w.state === 'attack') level = 'seen';
    else if (['alert', 'investigate', 'search'].includes(w.state) && near) level = 'listening';
  }
  return { level, bearing, resolve: w.resolve / WATCHER.resolve.max };
}
