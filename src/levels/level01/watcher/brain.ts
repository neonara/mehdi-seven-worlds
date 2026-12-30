/**
 * How the Watcher behaves. No three.js or React: drawing it is someone else's job.
 *
 * Fairness rules that the tests hold it to:
 * - its position only changes by walking, at the speed of its current state;
 * - it enters the world far from the player and out of view;
 * - it acts on what `senses.ts` reports and on nothing else.
 */
import { MAX_FRAME } from '../../../core/clock';
import { BAZOOKA } from '../../../core/combat/config';
import { moveWithCollision, type Bounds, type Collider, type Vec2 } from '../../../core/collision';
import type { Navigator } from '../../../core/navigator';
import type { WatcherStage } from '../story/story';
import { EDGES, FAREWELL, GLIMPSES, PATROL } from './posts';
import {
  angleTo,
  blocked,
  canHear,
  canSee,
  distance,
  inBeam,
  sightRange,
  yawTowards,
  type Noise,
  type PlayerSense,
  type Sightlines,
} from './senses';
import { WATCHER } from './watcher.config';

const TICK = 1 / 60;
/** Beyond the player's widest view, half angle. */
const OUT_OF_VIEW = (65 * Math.PI) / 180;

export type WatcherState =
  | 'idle'
  | 'patrol'
  | 'alert'
  | 'investigate'
  | 'search'
  | 'chase'
  | 'attack'
  | 'stunned'
  | 'withdraw'
  | 'return';

/** Things the player does to it. Range is checked here, not by the caller. */
export type Stimulus =
  | { kind: 'push' }
  /** The player's power: holds it still. */
  | { kind: 'freeze' }
  /** A rocket went off beside it. The caller has checked the distance. */
  | { kind: 'blast'; head?: boolean }
  | { kind: 'melee'; heavy?: boolean }
  | { kind: 'thrown'; from: Vec2 }
  /** A bullet reached it. It only shows: the flinch, and nothing else (no Resolve, stagger, interruption or drive-off). */
  | { kind: 'bullet' };

export type WatcherEvent =
  | 'noticed'
  | 'spotted'
  | 'lost'
  | 'windup'
  | 'hit'
  | 'missed'
  | 'stunned'
  /** A pipe blow that reached it: see `Watcher.blow` for what it did. */
  | 'blow'
  /** A blow that reels it for a moment, after which it comes straight back. */
  | 'staggered'
  /** Its Resolve ran out: it is driven off. */
  | 'driven'
  /** Held still by the player's power. */
  | 'frozen'
  /** Its Resolve ran out and it can be killed: it does not come back. */
  | 'killed'
  | 'check-hiding'
  | 'found-hiding'
  | 'retreating'
  | 'gone';

/** What a pipe blow did to it, for the view and the HUD. `dx`, `dz` point away from you. */
export interface BlowRecord {
  n: number;
  kind: 'flinch' | 'stagger' | 'break' | 'finish';
  heavy: boolean;
  /** It landed in the opening after a missed strike. */
  counter: boolean;
  /** Resolve it took. */
  damage: number;
  dx: number;
  dz: number;
  /** It was a bullet, which only flinches it. */
  bullet?: true;
  /** It was a rocket to the head. */
  head?: true;
}

export interface HidingSpot {
  id: string;
  /** Where it stands to open it. */
  x: number;
  z: number;
}

export interface World {
  navigator: Navigator;
  colliders: readonly Collider[];
  bounds: Bounds;
  lines: Sightlines;
  hiding: readonly HidingSpot[];
}

export interface WatcherInput {
  player: PlayerSense;
  stage: WatcherStage;
  /** Sounds made since the last update. One per footfall, not one per frame. */
  noises?: readonly Noise[];
  /** Every bug is dead: running out of Resolve kills it instead of driving it off. */
  mortal?: boolean;
  stimuli?: readonly Stimulus[];
}

interface SearchPoint extends Vec2 {
  hiding?: string;
}

export interface Watcher {
  x: number;
  z: number;
  /** As the camera: 0 faces -Z. */
  yaw: number;
  /** Whether it is in the world at all. */
  present: boolean;
  state: WatcherState;
  stage: WatcherStage;
  /** Seconds in the current state. */
  time: number;
  awareness: number;
  lastKnown: Vec2 | null;
  /** Seconds since it last saw the player. */
  unseen: number;
  /** Seconds since it last saw, lit or heard anything of the player. */
  lost: number;
  /** The hiding place it watched the player get into. */
  sawEntry: string | null;
  wasHidden: boolean;
  goal: Vec2 | null;
  path: Vec2[];
  pathGoal: Vec2 | null;
  pathWait: number;
  stuck: number;
  stunFor: number;
  /** The stun under way is only a stagger, after which it carries on. */
  staggered: boolean;
  /** Its health. At 0 it is driven off and comes back at `resolve.returnTo`, or is killed if it is mortal. */
  resolve: number;
  /** Seconds left held still by the player's power. */
  frozen: number;
  /** Seconds left of dying; then it is `dead`, and gone for good. */
  dying: number;
  dead: boolean;
  /** Seconds left in which it is open to a counter: its last strike missed you. */
  open: number;
  /** Seconds in which a light blow only flinches it, so that mashing cannot hold it reeling. */
  staggerLock: number;
  /** The stun under way is a hard one (a break, a finish, a shove): blows cannot break it further. */
  hard: boolean;
  /** Strikes left that a heavy blow cannot stop, because the last one was: you have to dodge those. */
  brace: number;
  /** Pushed back by a blow: metres per second and seconds left. */
  knock: { x: number; z: number; left: number };
  /** Coming back after a drive-off, until it next notices you. */
  returning: boolean;
  /** The last pipe blow that reached it; `n` counts them. */
  blow: BlowRecord;
  immune: number;
  flareCharge: number;
  flareReady: number;
  pushReady: number;
  struck: boolean;
  patrolAt: number;
  search: SearchPoint[];
  searchFor: number;
  pause: number;
  /** Scripted walk for a glimpse or a retreat. */
  route: Vec2[];
  glimpsed: boolean;
  /** Seconds the player has had the first sighting in view. */
  watched: number;
  seed: number;
  clock: number;
  noises: Noise[];
  stimuli: Stimulus[];
}

export const createWatcher = (seed = 1): Watcher => ({
  x: 0,
  z: 0,
  yaw: 0,
  present: false,
  state: 'idle',
  stage: 'absent',
  time: 0,
  awareness: 0,
  lastKnown: null,
  unseen: Infinity,
  lost: 0,
  sawEntry: null,
  wasHidden: false,
  goal: null,
  path: [],
  pathGoal: null,
  pathWait: 0,
  stuck: 0,
  stunFor: 0,
  staggered: false,
  resolve: WATCHER.resolve.max,
  frozen: 0,
  dying: 0,
  dead: false,
  open: 0,
  staggerLock: 0,
  hard: false,
  brace: 0,
  knock: { x: 0, z: 0, left: 0 },
  returning: false,
  blow: { n: 0, kind: 'flinch', heavy: false, counter: false, damage: 0, dx: 0, dz: 1 },
  immune: 0,
  flareCharge: 0,
  flareReady: 0,
  pushReady: 0,
  struck: false,
  patrolAt: 0,
  search: [],
  searchFor: 0,
  pause: 0,
  route: [],
  glimpsed: false,
  watched: 0,
  seed,
  clock: 0,
  noises: [],
  stimuli: [],
});

/** Advances by one frame and returns what happened, for sound, animation and damage. */
export function updateWatcher(w: Watcher, input: WatcherInput, world: World, frameDt: number): WatcherEvent[] {
  const events: WatcherEvent[] = [];
  w.noises.push(...(input.noises ?? []));
  w.stimuli.push(...(input.stimuli ?? []));
  w.clock += Math.max(0, Math.min(frameDt, MAX_FRAME));
  while (w.clock >= TICK - 1e-9) {
    w.clock -= TICK;
    tick(w, input, world, TICK, w.noises.splice(0), w.stimuli.splice(0), events);
  }
  return events;
}

function enter(w: Watcher, state: WatcherState) {
  w.state = state;
  w.time = 0;
  w.path = [];
  w.pathGoal = null;
  w.struck = false;
  w.hard = false;
  // A fresh strike closes the opening; coming back from a drive-off ends when it notices you.
  if (state === 'attack') w.open = 0;
  if (state !== 'return' && state !== 'patrol' && state !== 'idle') w.returning = false;
}

function random(w: Watcher) {
  w.seed = (w.seed * 48271) % 2147483647;
  return w.seed / 2147483647;
}

const hiddenFrom = (p: Vec2, player: PlayerSense, lines: Sightlines) =>
  angleTo(player, player.yaw, p) > OUT_OF_VIEW || blocked(player, p, lines.walls);

const canAppearAt = (p: Vec2, player: PlayerSense, lines: Sightlines) =>
  distance(p, player) >= WATCHER.spawnDistance && hiddenFrom(p, player, lines);

function place(w: Watcher, at: Vec2, facing: Vec2) {
  w.x = at.x;
  w.z = at.z;
  w.yaw = yawTowards(at, facing);
  w.present = true;
}

function leave(w: Watcher) {
  w.present = false;
  w.awareness = 0;
  w.lastKnown = null;
  w.unseen = Infinity;
  w.route = [];
  enter(w, 'idle');
}

/** Puts it into the world when its stage calls for it and there is somewhere unseen to come from. */
function appear(w: Watcher, player: PlayerSense, lines: Sightlines) {
  if (w.stage === 'glimpse' && !w.glimpsed) {
    // Already standing there when you turn round, or come out of a house.
    const { nearest, farthest } = WATCHER.glimpse;
    const places = GLIMPSES.filter((p) => {
      const d = distance(p, player);
      return d >= nearest && d <= farthest && hiddenFrom(p, player, lines);
    });
    // Best is the one a small turn shows; behind a wall you would have to walk to find it.
    const effort = (p: Vec2) => angleTo(player, player.yaw, p) + (blocked(player, p, lines.walls) ? 2 * Math.PI : 0);
    places.sort((a, b) => effort(a) - effort(b));
    if (!places.length) return;
    place(w, places[0], player);
    // Once seen, it leaves by the nearest dark edge.
    w.route = [[...EDGES].sort((a, b) => distance(a, places[0]) - distance(b, places[0]))[0]];
    w.watched = 0;
    w.pause = WATCHER.glimpse.wait;
    enter(w, 'patrol');
  } else if (w.stage === 'hunting') {
    const posts = [...PATROL, ...EDGES].filter((p) => canAppearAt(p, player, lines));
    // The closest of the fair places, so the hunt starts soon.
    posts.sort((a, b) => distance(a, player) - distance(b, player));
    if (!posts.length) return;
    place(w, posts[0], player);
    enter(w, 'return');
  } else if (w.stage === 'farewell') {
    const post = FAREWELL.find((p) => canAppearAt(p, player, lines));
    if (!post) return;
    place(w, post, player);
    enter(w, 'idle');
  }
}

function changeStage(w: Watcher, stage: WatcherStage, player: PlayerSense, events: WatcherEvent[]) {
  const before = w.stage;
  w.stage = stage;
  w.frozen = 0;
  w.awareness = 0;
  w.lastKnown = null;
  w.sawEntry = null;
  w.flareCharge = 0;
  if (stage === 'absent') return leave(w);
  if (!w.present) return;
  if (stage === 'repelled') {
    const edges = [...EDGES].sort((a, b) => distance(b, player) - distance(a, player));
    w.route = [edges[0]];
    enter(w, 'return');
    events.push('retreating');
  } else if (stage === 'hunting') {
    w.route = [];
    // You walked up to the glimpse: it turns on you at once. Any other time it goes back to its round.
    if (before === 'glimpse' && distance(w, player) <= WATCHER.glimpse.provoke + 2) {
      w.lastKnown = { x: player.x, z: player.z };
      startChase(w, events);
    } else enter(w, 'return');
  } else if (stage === 'glimpse') {
    // The hunt it was dragged into is over: it leaves by the nearest dark edge.
    w.pause = 0;
    w.route = [[...EDGES].sort((a, b) => distance(a, w) - distance(b, w))[0]];
    enter(w, 'patrol');
  }
}

function tick(
  w: Watcher,
  input: WatcherInput,
  world: World,
  dt: number,
  noises: Noise[],
  stimuli: Stimulus[],
  events: WatcherEvent[],
) {
  const { player } = input;
  if (w.dead) return;
  if (w.dying > 0) {
    knockBack(w, world, dt);
    w.dying -= dt;
    if (w.dying <= 0) {
      w.dead = true;
      leave(w);
    }
    return;
  }
  if (input.stage !== w.stage) changeStage(w, input.stage, player, events);

  w.time += dt;
  w.immune = Math.max(0, w.immune - dt);
  w.open = Math.max(0, w.open - dt);
  w.staggerLock = Math.max(0, w.staggerLock - dt);
  w.flareReady = Math.max(0, w.flareReady - dt);
  w.pushReady = Math.max(0, w.pushReady - dt);
  w.pathWait = Math.max(0, w.pathWait - dt);

  if (!w.present) return appear(w, player, world.lines);
  if (w.stage === 'glimpse') return showItself(w, player, world, dt);
  if (w.stage === 'repelled') return retreat(w, player, world, dt, events);
  if (w.stage === 'farewell') {
    // Still leaving from the bell; otherwise it only watches.
    if (w.route.length) return retreat(w, player, world, dt, events);
    turn(w, yawTowards(w, player), dt);
    return;
  }
  if (w.stage !== 'hunting') return;

  for (const s of stimuli) {
    if (s.kind === 'freeze') hold(w, player, world.lines, events);
    else react(w, s, player, events, !!input.mortal);
    if (w.dying > 0) return;
  }
  chargeFlare(w, player, world.lines, dt, events);
  knockBack(w, world, dt);

  if (w.frozen > 0) {
    w.frozen = Math.max(0, w.frozen - dt);
    // It comes straight back at you.
    if (w.frozen === 0) enter(w, 'chase');
    return;
  }
  if (w.state === 'stunned') {
    w.stunFor -= dt;
    if (w.stunFor > 0) return;
    if (w.staggered) {
      // Back on you at once: it knows where you are.
      w.staggered = false;
      enter(w, 'chase');
    } else startWithdraw(w, player, world);
    return;
  }
  if (w.state === 'withdraw') return withdraw(w, world, dt);

  // Perception. Below this line the player's position is only read when sensed.
  const seen = canSee(w, player, world.lines);
  const lit = inBeam(w, player, WATCHER.beam.exposure, world.lines);
  const heard = noises.filter((n) => canHear(w, n, world.lines.walls)).pop() ?? null;

  if (player.hiddenIn && !w.wasHidden && w.unseen < 0.5 && w.lastKnown) w.sawEntry = player.hiddenIn;
  if (!player.hiddenIn) w.sawEntry = null;
  w.wasHidden = player.hiddenIn !== null;
  w.unseen = seen ? 0 : w.unseen + dt;
  w.lost = seen || lit || heard ? 0 : w.lost + dt;

  if (heard) {
    w.lastKnown = { x: heard.x, z: heard.z };
    w.awareness = Math.min(1, w.awareness + WATCHER.awareness.heard);
  }
  if (seen || lit) w.lastKnown = { x: player.x, z: player.z };

  if (seen) w.awareness = Math.min(1, w.awareness + sightRate(w, player) * dt);
  else if (lit) w.awareness = Math.min(1, w.awareness + WATCHER.awareness.exposed * dt);
  else if (w.state === 'idle' || w.state === 'patrol' || w.state === 'return' || w.state === 'alert')
    w.awareness = Math.max(0, w.awareness - WATCHER.awareness.decay * dt);

  const sensed = seen || lit;
  const roused = w.awareness >= 1;

  switch (w.state) {
    case 'idle':
    case 'patrol':
    case 'return': {
      if (roused) return startChase(w, events);
      if (sensed && w.awareness >= WATCHER.awareness.alertAt) {
        events.push('noticed');
        return enter(w, 'alert');
      }
      if (heard) return investigate(w, heard, events);
      return wander(w, world, dt);
    }
    case 'alert': {
      if (roused) return startChase(w, events);
      // It never stands alert for good: once it has lost the thread it goes back to its round.
      if (!sensed && w.awareness <= 0) return enter(w, 'return');
      if (w.lastKnown) turn(w, yawTowards(w, w.lastKnown), dt);
      if (!sensed && w.time >= WATCHER.alertHold && w.lastKnown) investigate(w, w.lastKnown, events);
      return;
    }
    case 'investigate': {
      if (roused) return startChase(w, events);
      if ((sensed || heard) && w.lastKnown) w.goal = w.lastKnown;
      if (sensed && closeEnough(w, player, dt)) return;
      if (walk(w, w.goal!, WATCHER.speed.investigate, world, dt) && !sensed) startSearch(w, world);
      return;
    }
    case 'chase':
      return chase(w, player, world, dt, seen, events);
    case 'attack':
      return attack(w, player, world, dt, seen, events);
    case 'search': {
      if (roused) return startChase(w, events);
      if (heard) return investigate(w, heard, events);
      return searchAround(w, player, world, dt, sensed, events);
    }
  }
}

/** Near enough to strike: it comes no nearer, but keeps turned towards what it has sensed. */
function closeEnough(w: Watcher, player: Vec2, dt: number) {
  if (distance(w, player) > WATCHER.attack.range) return false;
  turn(w, yawTowards(w, player), dt);
  return true;
}

function sightRate(w: Watcher, player: PlayerSense) {
  const a = WATCHER.awareness;
  const d = distance(w, player);
  if (d < 2) return 4;
  const t = Math.max(0, Math.min(1, (d - 3) / (sightRange(player) - 3)));
  let rate = a.near + (a.far - a.near) * t;
  if (player.crouching) rate *= a.crouched;
  if (player.flashlightOn) rate *= a.flashlight;
  if (player.sprinting) rate *= a.sprinting;
  return rate;
}

/** Sent for the player: whole again, and on its way to where they are now. False while it is busy with something else. */
export function summon(w: Watcher, player: Vec2): boolean {
  if (!w.present || w.stage !== 'hunting' || w.dying > 0 || w.frozen > 0 || w.state === 'stunned' || w.state === 'withdraw') return false;
  w.resolve = WATCHER.resolve.max;
  if (w.state === 'chase' || w.state === 'attack') return true;
  w.lastKnown = { x: player.x, z: player.z };
  w.goal = w.lastKnown;
  enter(w, 'investigate');
  return true;
}

/** The player's power: whatever it was doing, it stops where it stands. */
function hold(w: Watcher, player: PlayerSense, lines: Sightlines, events: WatcherEvent[]) {
  if (w.state === 'withdraw' || w.resolve <= 0 || w.frozen > 0) return;
  if (distance(w, player) > WATCHER.freeze.range || blocked(w, player, lines.walls)) return;
  enter(w, 'stunned');
  w.staggered = true;
  w.stunFor = 0;
  w.knock.left = 0;
  w.flareCharge = 0;
  w.frozen = WATCHER.freeze.seconds;
  w.lastKnown = { x: player.x, z: player.z };
  events.push('frozen');
}

function react(w: Watcher, stimulus: Exclude<Stimulus, { kind: 'freeze' }>, player: PlayerSense, events: WatcherEvent[], mortal: boolean) {
  const d = distance(w, player);
  // Pulling back, it cannot be chased down and stunned again for points.
  if (w.state === 'withdraw') return;
  if (stimulus.kind === 'bullet') {
    // Shown and nothing more: no state changes, no Resolve is taken, a strike under way goes on.
    const dx = w.x - player.x;
    const dz = w.z - player.z;
    const len = Math.hypot(dx, dz) || 1;
    w.blow = { n: w.blow.n + 1, kind: 'flinch', heavy: false, counter: false, damage: 0, dx: dx / len, dz: dz / len, bullet: true };
    events.push('blow');
    return;
  }
  if (stimulus.kind === 'blast') {
    if (feelsBlow(w)) strike(w, true, player, events, mortal, stimulus.head ? 'head' : 'body');
    return;
  }
  if (stimulus.kind === 'push') {
    if (d > WATCHER.push.range || w.pushReady > 0 || w.immune > 0 || w.state === 'stunned') return;
    w.pushReady = WATCHER.push.cooldown;
    stun(w, WATCHER.push.stun, player, events);
  } else if (stimulus.kind === 'melee') {
    if (d > WATCHER.melee.range || !feelsBlow(w)) return;
    strike(w, !!stimulus.heavy, player, events, mortal);
  } else if (w.immune === 0 && w.state !== 'stunned') {
    stun(w, WATCHER.flinch, stimulus.from, events);
  }
}

/**
 * Whether a pipe blow would tell on it now: any time it is in the hunt and not pulling back. Every
 * blow that reaches it takes Resolve and shows; one that finds it withdrawing does not, and the
 * HUD says why. The pipe asks this too, so a blow that does nothing does not feel solid.
 */
export function feelsBlow(w: Watcher, _heavy = false): boolean {
  return w.present && w.stage === 'hunting' && w.state !== 'withdraw' && w.dying <= 0;
}

const segmentOf = (resolve: number) => Math.ceil(resolve / WATCHER.resolve.segment - 1e-9);

/**
 * A pipe blow that has reached it. It always costs Resolve (more in the opening after a missed
 * strike). What else it does depends on when it lands:
 * - a light blow on raised claws, or on a hard stun, only flinches it, and cannot take the last
 *   Resolve of a segment: the segment is broken by a clean blow, not by one it was guarded against;
 * - a heavy blow on raised claws stops the strike;
 * - otherwise a light blow staggers it (but not again for `staggerLock`), a heavy one for longer;
 * - taking the Resolve past a segment line breaks it for a while; taking the last drives it off, or kills it if `mortal`;
 * - frozen, it takes every blow in full and stays where it is until the last.
 */
function strike(w: Watcher, heavy: boolean, from: Vec2, events: WatcherEvent[], mortal: boolean, blast: false | 'body' | 'head' = false) {
  const { resolve, blow, melee } = WATCHER;
  const winding = w.state === 'attack' && !w.struck;
  // A heavy blow stops a strike once; its next one is braced against it, and only a light blow's worth gets through.
  const stops = winding && heavy && (blast || w.brace === 0);
  const hardStun = !blast && w.state === 'stunned' && w.hard;
  const counter = !blast && w.open > 0 && !winding;
  // A blow that shakes it is worth all of its damage; one it shrugs off (it was braced, held, or in a lock) glances.
  const glancing = !counter && w.frozen <= 0 && (hardStun || (winding && !stops) || (!heavy && (w.state === 'stunned' || w.staggerLock > 0)));
  const damage = blast === 'head' ? BAZOOKA.headshot : blast ? BAZOOKA.blast.resolve : (heavy ? blow.heavy : blow.light) * (counter ? blow.counter : glancing ? blow.glancing : 1);
  const before = w.resolve;
  let after = Math.max(0, before - damage);
  if (((winding && !stops) || hardStun) && after < before) {
    const floor = Math.floor((before - 1e-9) / resolve.segment) * resolve.segment;
    after = Math.max(after, Math.min(before, floor + 1));
  }
  w.resolve = after;

  let kind: BlowRecord['kind'];
  // Nothing left to take: a blow on a Watcher already driven off only shows.
  if (before <= 0) kind = 'flinch';
  else if (after <= 0) kind = 'finish';
  else if (segmentOf(after) < segmentOf(before)) kind = 'break';
  else if (w.frozen > 0) kind = 'stagger';
  else if (glancing || hardStun || (winding && !stops) || (!heavy && (w.state === 'stunned' || w.staggerLock > 0))) kind = 'flinch';
  else kind = 'stagger';

  const dx = w.x - from.x;
  const dz = w.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  w.blow = { n: w.blow.n + 1, kind, heavy, counter, damage: before - after, dx: dx / len, dz: dz / len, ...(blast === 'head' && { head: true as const }) };
  events.push('blow');
  if (kind === 'flinch') return;

  if (w.frozen > 0 && kind !== 'finish') {
    // Held: it neither reels nor slides, and a break still counts.
    if (kind === 'break') events.push('stunned');
    return;
  }
  w.frozen = 0;
  if (stops) w.brace = melee.brace;
  const push = kind === 'finish' ? melee.knock.finish : kind === 'break' ? melee.knock.break : heavy ? melee.knock.heavy : melee.knock.light;
  enter(w, 'stunned');
  w.staggered = kind !== 'finish';
  w.hard = kind === 'break' || kind === 'finish';
  w.stunFor = kind === 'finish' ? melee.finish : kind === 'break' ? melee.break : heavy ? melee.heavyStagger : melee.stagger;
  if (kind === 'stagger' && !heavy) w.staggerLock = melee.stagger + melee.staggerLock;
  w.knock = { x: w.blow.dx * (push / KNOCK_TIME), z: w.blow.dz * (push / KNOCK_TIME), left: KNOCK_TIME };
  w.lastKnown = { x: from.x, z: from.z };
  w.flareCharge = 0;
  if (kind === 'finish' && mortal) w.dying = WATCHER.death.reel + WATCHER.death.sink;
  events.push(kind === 'finish' ? (mortal ? 'killed' : 'driven') : kind === 'break' ? 'stunned' : 'staggered');
}

/** Seconds a blow takes to push it back. */
const KNOCK_TIME = 0.12;

/** The shove from a blow: a short, quick slide away from you that stops at walls. */
function knockBack(w: Watcher, world: World, dt: number) {
  const k = w.knock;
  if (k.left <= 0) return;
  const step = Math.min(dt, k.left);
  k.left -= step;
  const at = moveWithCollision(w, { x: k.x * step, z: k.z * step }, WATCHER.radius, world.colliders, world.bounds);
  w.x = at.x;
  w.z = at.z;
}

/** A stun buys time, not safety: it remembers where the trouble came from. Afterwards it withdraws. */
function stun(w: Watcher, seconds: number, from: Vec2, events: WatcherEvent[]) {
  enter(w, 'stunned');
  w.staggered = false;
  w.hard = true;
  w.stunFor = seconds;
  w.immune = seconds + WATCHER.stunImmunity;
  w.lastKnown = { x: from.x, z: from.z };
  w.flareCharge = 0;
  events.push('stunned');
}

/** How near a straight walk from `a` to `b` passes `p`. */
function passes(a: Vec2, b: Vec2, p: Vec2) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

/**
 * After a stun: away to the dark edge farthest from you, and out of the fight for a
 * while. It takes the real walk it would make, and never an edge whose walk brings
 * it nearer to you than it already is, or that it could not reach in time.
 */
function startWithdraw(w: Watcher, from: Vec2, world: World) {
  const start = distance(w, from);
  const reach = WATCHER.withdraw.walk * WATCHER.speed.retreat;
  const options = EDGES.map((edge) => {
    const path = world.navigator.path(w, edge) ?? [edge];
    let closest = Infinity;
    let length = 0;
    let at: Vec2 = w;
    for (const next of path) {
      closest = Math.min(closest, passes(at, next, from));
      length += distance(at, next);
      at = next;
    }
    return { edge, closest, length };
  });
  const better = (a: (typeof options)[number], b: (typeof options)[number]) => distance(b.edge, from) - distance(a.edge, from);
  const fair = options.filter((o) => o.closest >= start - 0.1);
  const timely = fair.filter((o) => o.length <= reach);
  // If nothing is both, the one that keeps most distance from you.
  const pick = (timely.length ? timely : fair.length ? fair : options.sort((a, b) => b.closest - a.closest)).sort(better)[0];
  enter(w, 'withdraw');
  w.route = [pick.edge];
  w.pause = WATCHER.withdraw.hold;
  w.awareness = 0;
  w.lastKnown = null;
  w.goal = null;
}

function withdraw(w: Watcher, world: World, dt: number) {
  const walking = w.route.length > 0;
  if (walking) {
    if (walk(w, w.route[0], WATCHER.speed.retreat, world, dt) || w.time >= WATCHER.withdraw.walk) w.route = [];
    return;
  }
  w.pause -= dt;
  if (w.pause <= 0) {
    w.awareness = 0;
    w.goal = null;
    // It had its fill of the fight, but not all of it: it comes back with half its Resolve.
    w.resolve = Math.max(w.resolve, WATCHER.resolve.returnTo);
    w.brace = 0;
    enter(w, 'return');
    w.returning = true;
  }
}

function chargeFlare(w: Watcher, player: PlayerSense, lines: Sightlines, dt: number, events: WatcherEvent[]) {
  const flare = WATCHER.beam.flare;
  const onTarget =
    player.flare && w.flareReady === 0 && w.immune === 0 && w.state !== 'stunned' && inBeam(w, player, flare, lines);
  w.flareCharge = onTarget ? w.flareCharge + dt : Math.max(0, w.flareCharge - dt * 2);
  if (w.flareCharge < flare.hold - 1e-6) return;
  w.flareReady = flare.cooldown;
  stun(w, flare.stun, player, events);
}

function turn(w: Watcher, yaw: number, dt: number) {
  const gap = Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw));
  const step = WATCHER.turnRate * dt;
  w.yaw += Math.max(-step, Math.min(step, gap));
}

/** Walks towards `goal`; true once it is there or as close as it can get. */
function walk(w: Watcher, goal: Vec2, speed: number, world: World, dt: number): boolean {
  const { navigator } = world;
  if (distance(w, goal) < 0.3) return true;
  const nextBlocked = w.path.length > 0 && !navigator.clear(w, w.path[0]);
  const moved = !w.pathGoal || distance(goal, w.pathGoal) > WATCHER.path.goalMoved;

  if (navigator.clear(w, goal)) {
    // Nothing in the way, so no search is needed.
    w.path = [goal];
    w.pathGoal = { x: goal.x, z: goal.z };
  } else if (moved || nextBlocked || w.stuck > WATCHER.path.stuckAfter || (!w.path.length && distance(goal, w.pathGoal!) > 0.1)) {
    if (w.pathWait > 0 && !w.path.length) return false;
    if (w.pathWait === 0) {
      w.path = navigator.path(w, goal) ?? [];
      w.pathGoal = { x: goal.x, z: goal.z };
      w.pathWait = WATCHER.path.minInterval;
      w.stuck = 0;
    }
  }
  if (!w.path.length) return true;

  let budget = speed * dt;
  const to = { x: w.x, z: w.z };
  while (budget > 0 && w.path.length) {
    const next = w.path[0];
    const d = distance(to, next);
    if (d <= budget) {
      to.x = next.x;
      to.z = next.z;
      budget -= d;
      w.path.shift();
    } else {
      to.x += ((next.x - to.x) / d) * budget;
      to.z += ((next.z - to.z) / d) * budget;
      budget = 0;
    }
  }
  const at = moveWithCollision(w, { x: to.x - w.x, z: to.z - w.z }, WATCHER.radius, world.colliders, world.bounds);
  const travelled = distance(at, w);
  w.stuck = travelled < speed * dt * 0.25 ? w.stuck + dt : 0;
  if (travelled > 1e-4) turn(w, yawTowards(w, at), dt);
  w.x = at.x;
  w.z = at.z;
  return !w.path.length;
}

/** A straight step towards `at`, sliding along what is in the way. True if it got anywhere. */
function pressIn(w: Watcher, at: Vec2, world: World, dt: number): boolean {
  const d = distance(w, at);
  if (d < 1e-6) return false;
  const step = WATCHER.speed.chase * dt;
  const moved = moveWithCollision(
    w,
    { x: ((at.x - w.x) / d) * step, z: ((at.z - w.z) / d) * step },
    WATCHER.radius,
    world.colliders,
    world.bounds,
  );
  const travelled = distance(moved, w);
  turn(w, yawTowards(w, at), dt);
  w.x = moved.x;
  w.z = moved.z;
  return travelled > step * 0.25;
}

function showItself(w: Watcher, player: PlayerSense, world: World, dt: number) {
  if (w.pause > 0) {
    // Standing, watching you, until you have seen it.
    w.pause -= dt;
    turn(w, yawTowards(w, player), dt);
    const inView = angleTo(player, player.yaw, w) <= WATCHER.glimpse.halfAngle && !blocked(player, w, world.lines.walls);
    if (inView) w.watched += dt;
    if (w.watched >= WATCHER.glimpse.watched) w.pause = 0;
  } else if (w.route.length) {
    if (walk(w, w.route[0], WATCHER.speed.patrol, world, dt)) w.route.shift();
  } else if (hiddenFrom(w, player, world.lines) || distance(w, player) > WATCHER.glimpse.farthest) {
    w.glimpsed = true;
    leave(w);
  }
}

function retreat(w: Watcher, player: PlayerSense, world: World, dt: number, events: WatcherEvent[]) {
  if (w.route.length) {
    if (walk(w, w.route[0], WATCHER.speed.retreat, world, dt)) w.route.shift();
  } else if (hiddenFrom(w, player, world.lines) || distance(w, player) > 25) {
    leave(w);
    events.push('gone');
  }
}

function wander(w: Watcher, world: World, dt: number) {
  if (w.state === 'idle') {
    if (w.time >= WATCHER.patrolPause) enter(w, 'patrol');
  } else if (w.state === 'return') {
    if (!w.goal || w.time <= dt) {
      // Back to whichever post is closest.
      w.patrolAt = PATROL.reduce((best, p, i) => (distance(w, p) < distance(w, PATROL[best]) ? i : best), 0);
      w.goal = PATROL[w.patrolAt];
    }
    if (walk(w, w.goal, WATCHER.speed.return, world, dt)) enter(w, 'patrol');
  } else if (walk(w, PATROL[w.patrolAt], WATCHER.speed.patrol, world, dt)) {
    w.patrolAt = (w.patrolAt + 1) % PATROL.length;
    enter(w, 'idle');
  }
}

function investigate(w: Watcher, at: Vec2, events: WatcherEvent[]) {
  if (w.state !== 'investigate') {
    enter(w, 'investigate');
    events.push('noticed');
  }
  w.goal = { x: at.x, z: at.z };
}

function startChase(w: Watcher, events: WatcherEvent[]) {
  enter(w, 'chase');
  w.awareness = 1;
  w.lost = 0;
  events.push('spotted');
}

function chase(
  w: Watcher,
  player: PlayerSense,
  world: World,
  dt: number,
  seen: boolean,
  events: WatcherEvent[],
) {
  const spot = world.hiding.find((h) => h.id === w.sawEntry);
  if (spot) {
    if (!walk(w, spot, WATCHER.speed.chase, world, dt)) return;
    events.push('found-hiding');
    enter(w, 'attack');
    events.push('windup');
    return;
  }
  if (seen) {
    const d = distance(w, player);
    if (d <= WATCHER.attack.range) {
      enter(w, 'attack');
      events.push('windup');
      return;
    }
  }
  const arrived = walk(w, w.lastKnown!, WATCHER.speed.chase, world, dt);
  // In sight but out of range and with nowhere further to path to (no route, or wedged): it never just stands there.
  // It presses in on you directly; if even that gets it nowhere and you are within its claws' reach, it strikes.
  if (seen && arrived && distance(w, player) > WATCHER.attack.range) {
    if (!pressIn(w, player, world, dt) && distance(w, player) <= WATCHER.attack.reach + 0.3) {
      enter(w, 'attack');
      events.push('windup');
    }
    return;
  }
  if (!seen && (arrived || w.lost >= WATCHER.loseAfter)) {
    events.push('lost');
    startSearch(w, world);
  }
}

function attack(
  w: Watcher,
  player: PlayerSense,
  world: World,
  dt: number,
  seen: boolean,
  events: WatcherEvent[],
) {
  const { windup, recover, reach } = WATCHER.attack;
  if (seen) turn(w, yawTowards(w, player), dt);
  if (!w.struck && w.time >= windup) {
    w.struck = true;
    w.brace = Math.max(0, w.brace - 1);
    const reachable = !player.hiddenIn || player.hiddenIn === w.sawEntry;
    const hit = reachable && distance(w, player) <= reach && !blocked(w, player, world.lines.walls);
    // Whiffing at you leaves it open for a moment.
    if (!hit) w.open = WATCHER.counter.window;
    events.push(hit ? 'hit' : 'missed');
  }
  if (w.time >= windup + recover) enter(w, 'chase');
}

function startSearch(w: Watcher, world: World) {
  const centre = w.lastKnown ?? { x: w.x, z: w.z };
  const { radius, points, hidingChance } = WATCHER.search;
  const found: SearchPoint[] = [centre];
  for (let tries = 0; found.length <= points && tries < 20; tries++) {
    const angle = random(w) * Math.PI * 2;
    const out = 2 + random(w) * (radius - 2);
    const p = { x: centre.x + Math.cos(angle) * out, z: centre.z + Math.sin(angle) * out };
    if (world.navigator.clear(centre, p)) found.push(p);
  }
  const nearby = world.hiding
    .filter((h) => distance(h, centre) <= radius)
    .sort((a, b) => distance(a, centre) - distance(b, centre))[0];
  // At most one hiding place per search, and not every time.
  if (nearby && random(w) < hidingChance) found.splice(1, 0, { x: nearby.x, z: nearby.z, hiding: nearby.id });
  enter(w, 'search');
  w.search = found;
  w.searchFor = 0;
  w.pause = 0;
  w.awareness = Math.min(w.awareness, 0.5);
}

function searchAround(
  w: Watcher,
  player: PlayerSense,
  world: World,
  dt: number,
  sensed: boolean,
  events: WatcherEvent[],
) {
  w.searchFor += dt;
  if (sensed && w.lastKnown) {
    // Something is there: close in while it makes up its mind.
    if (!closeEnough(w, player, dt)) walk(w, w.lastKnown, WATCHER.speed.investigate, world, dt);
    return;
  }
  if (w.searchFor >= WATCHER.search.duration || !w.search.length) {
    w.awareness = 0;
    w.lastKnown = null;
    w.goal = null;
    events.push('lost');
    return enter(w, 'return');
  }
  const point = w.search[0];
  if (w.pause > 0) {
    w.pause -= dt;
    turn(w, w.yaw + 1, dt / 4);
    if (w.pause > 0) return;
    w.search.shift();
    if (point.hiding && player.hiddenIn === point.hiding) {
      w.sawEntry = point.hiding;
      w.awareness = 1;
      enter(w, 'attack');
      events.push('found-hiding', 'windup');
    }
  } else if (walk(w, point, WATCHER.speed.investigate, world, dt)) {
    w.pause = WATCHER.search.pause;
    if (point.hiding) events.push('check-hiding');
  }
}
