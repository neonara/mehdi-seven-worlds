/**
 * Picking things up in the village, as played: what is being taken and with which hand, the player leaning to it, what
 * interrupts it, and the moment it becomes theirs. The steps are core/pickup.ts, the grips grips.ts, and the hand
 * itself pickupHands.ts, which reads `handling.current` and draws it.
 */
import type { Matrix4 } from 'three';
import { busy, interrupt, newPickup, progress, stepPickup, type Pickup, type PickupEvent } from '../../core/pickup';
import { WEAPON_ORDER } from '../../core/combat/arsenal';
import { holstered, ready as inHand, SWITCH } from '../../core/combat/loadout';
import { inBox, segmentHitsBox } from '../../core/collision';
import { input, moveAxes } from '../../core/input';
import type { Side } from '../../player/arms/animator';
import type { body as Body } from '../../player/body';
import { lean, stand } from '../../player/lean';
import { eyeAt } from '../../player/movement';
import { PLAYER } from '../../player/player.config';
import { useVitals } from '../../player/vitals';
import { combatEvents } from './combatEvents';
import { gunLive } from './firearm';
import { canTake, FINDS, spotOf, takeFind, useFindOffer } from './finds';
import { bandageGrip, GRIPS, TIMES, type Grip } from './grips';
import { hands, wanted } from './hands';
import { spot } from './interactables';
import { useLoadout } from './loadout';
import { pipe, takePipe, usePipeItem } from './melee';
import { PIPE_SPOT } from './pipeSpot';
import { useGame } from './story/store';
import { prompt, SUPPLIES, type Target } from './story/story';

type Spot = { x: number; y: number; z: number };
type Player = typeof Body;
type Wall = Parameters<typeof segmentHitsBox>[2];

export interface Handling {
  id: string;
  /** The name of what is drawn in the village. */
  name: string;
  hand: Side;
  /** That hand had a weapon in it to put away first. */
  armed: boolean;
  /** The other hand helps. */
  both: boolean;
  grip: Grip;
  pickup: Pickup;
  /** Where the hand goes, in the world: the thing's own place until the hand has chosen its hold. */
  at: Spot;
  /** It could still be taken now. */
  available: () => boolean;
  /** Makes it the player's. False when it could not be. */
  take: () => boolean;
  /** The slot of the weapon it is, brought up at the end. */
  slot: number | null;
  /** How far the eyes have gone with it, 0 to 1. */
  leaning: number;
  /** Where the eyes go, from where standing puts them. */
  offset: Spot;
  start: { pitch: number; hits: number; run: number };
  /** How much the player has turned their head themselves, in radians. */
  looked: number;
  /** For stepping up to it: how long no ground has been gained. */
  stuck: number;
  distance: number;
}

export const handling = {
  current: null as Handling | null,
  /** There are hands to do it with: the arms are loaded and drawn. */
  ready: false,
  /** For tests: how many have been taken, and how many given up. */
  taken: 0,
  cancelled: 0,
};

/** The story objects a hand takes: everything else is worked where it stands. */
const STORY = ['flashlight', 'fuse', 'canister', 'gear', 'key', 'fragment', ...SUPPLIES] as const;
const taken = (t: Target | null): t is (typeof STORY)[number] => (STORY as readonly string[]).includes(t ?? '');

/** The name of its model in the scene. */
const drawnAs = (id: string) => (id.startsWith('supplies-') ? `bandage-${id}` : `pick:${id}`);

/** How near the feet come before the hand goes out, and how far a hand is from the eyes when it takes something. */
const STEP_UP = 0.82;
const ARM = { out: 0.4, least: 0.12, most: 0.4 };
/** The furthest the body leans, along the ground. */
const LEAN = 1.2;
/** Past this it is out of reach again. */
const LOST = 2.6;
/** Turned this far from it, the player means something else. */
const AWAY = 1.15;

/** The interact button. */
export function use() {
  const now = handling.current;
  // Once at a time: another press while the hands are at it does nothing.
  if (now && busy(now.pickup)) return;
  const pipeOffered = usePipeItem.getState().offered;
  const find = pipeOffered ? undefined : FINDS.find((s) => s.id === useFindOffer.getState().offered);
  const target = pipeOffered || find ? null : useGame.getState().target;
  if (!handling.ready) return void (takePipe() || takeFind() || useGame.getState().act());
  if (pipeOffered) begin({ id: 'pipe', at: PIPE_SPOT, grip: GRIPS.pipe, available: () => !useGame.getState().story.weapon, take: () => takePipe(true), slot: 0 });
  else if (find) {
    const id = find.id as 'handgun';
    begin({
      id,
      at: spotOf(find),
      grip: GRIPS[id],
      available: () => canTake(find),
      take: () => takeFind(find.id),
      slot: find.kind === 'gun' ? WEAPON_ORDER.indexOf(find.gun) : null,
    });
  } else if (taken(target)) {
    const supply = target.startsWith('supplies-');
    begin({
      id: target,
      at: spot(target),
      grip: supply ? bandageGrip(1) : GRIPS[target as 'key'],
      available: () => prompt(useGame.getState().story, target) !== null,
      take: () => useGame.getState().take(target),
      slot: null,
    });
  } else useGame.getState().act();
}

function begin(want: Pick<Handling, 'id' | 'grip' | 'available' | 'take' | 'slot'> & { at: Spot }) {
  const { story, run } = useGame.getState();
  const lit = story.items.includes('flashlight') && story.flashlightOn;
  // Weapons go in the hand that carries them; anything else in the free one.
  const hand: Side = want.slot !== null || lit ? 'left' : 'right';
  const l = useLoadout.getState().l;
  const armed = story.weapon || l.active > 0;
  handling.current = {
    ...want,
    name: drawnAs(want.id),
    at: { x: want.at.x, y: want.at.y, z: want.at.z },
    hand,
    armed: hand === 'left' && armed,
    both: !!want.grip.second && !lit,
    // The fragment ends the world: it is held up before it is the player's.
    pickup: newPickup(TIMES[want.grip.weight], want.id === 'fragment' ? 'lift' : 'grip', hand === 'left' && armed),
    leaning: 0,
    offset: { x: 0, y: 0, z: 0 },
    start: { pitch: NaN, hits: useVitals.getState().hits, run },
    looked: 0,
    stuck: 0,
    distance: Infinity,
  };
  hands[hand] = true;
  if (handling.current.both) hands.left = hands.right = true;
  useGame.getState().setTarget(null);
  usePipeItem.setState({ offered: false });
  useFindOffer.setState({ offered: null });
}

/** Gives up whatever is being done, at once: a new run, the ending, the arms gone. */
export function letGo() {
  handling.current = null;
  hands.left = hands.right = false;
  wanted.torch = wanted.hurry = false;
  stand();
}

/** Where the eyes go to take what is at `at`: near enough for the arm, a little above it. */
export function eyeFor(at: Spot, player: Player): Spot {
  const eye = eyeAt(player.crouch, PLAYER.eyeHeight, PLAYER.crouchHeight);
  const dx = at.x - player.x;
  const dz = at.z - player.z;
  const far = Math.hypot(dx, dz) || 1e-3;
  const go = Math.max(-0.3, Math.min(LEAN, far - ARM.out));
  const above = Math.max(ARM.least, Math.min(ARM.most, eye - at.y));
  return { x: (dx / far) * go, y: at.y + above - eye, z: (dz / far) * go };
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function happened(c: Handling, events: readonly PickupEvent[]) {
  for (const event of events) {
    if (event === 'taken') {
      if (c.available() && c.take()) {
        handling.taken += 1;
        combatEvents.emit({ kind: 'handled', sound: c.grip.sound, ...c.at });
      } else {
        // Someone else's by now, or no longer there to take: the hand comes back empty.
        c.pickup = { ...c.pickup, phase: 'return', t: 0, taken: false, cancelled: true };
        handling.cancelled += 1;
      }
    } else if (event === 'cancelled') handling.cancelled += 1;
  }
}

/** One frame of it, before the player moves. */
export function stepHandling(player: Player, dt: number, walls: readonly Wall[]) {
  const c = handling.current;
  if (!c) return;
  const { run, story } = useGame.getState();
  if (run !== c.start.run || story.complete) return letGo();
  if (Number.isNaN(c.start.pitch)) c.start.pitch = player.pitch;
  const before = c.pickup.phase;
  const reaching = before === 'approach' || before === 'reach' || before === 'grip';

  // A blow, a dodge, a jump or an attack comes first. What is asked of the feet is not taken from them.
  const { hits } = useVitals.getState();
  if (before !== 'return' && (hits > c.start.hits || input.dodge || input.jump || wanted.hurry)) {
    c.start.hits = hits;
    wanted.hurry = false;
    const out = interrupt(c.pickup);
    c.pickup = out.pickup;
    happened(c, out.events);
  }

  const dx = c.at.x - player.x;
  const dz = c.at.z - player.z;
  const far = Math.hypot(dx, dz);
  c.looked += Math.abs(input.yawDelta) + Math.abs(input.pitchDelta);
  const off = turn(Math.atan2(-dx, -dz) - player.yaw);
  const { right, forward } = moveAxes();
  const steered = right !== 0 || forward !== 0;
  // Not gaining any more: something solid is in the way, and this is as near as it gets.
  c.stuck = c.distance - far > 0.15 * dt ? 0 : c.stuck + dt;
  c.distance = far;
  const l = useLoadout.getState().l;
  const { pickup, events } = stepPickup(c.pickup, dt, {
    handFree: !pipe.melee.swing && gunLive.gun.reload <= 0 && inHand(l) && !holstered(l),
    near: player.y === 0 && (far <= STEP_UP || c.stuck > 0.1),
    lost:
      far > LOST ||
      (far > 0.5 && Math.abs(off) > AWAY) ||
      !c.available() ||
      walls.some((w) => !inBox(c.at, w) && segmentHitsBox(player, c.at, w)),
  });
  if (!pickup) {
    const { torch } = wanted;
    letGo();
    if (torch) useGame.getState().torch();
    return;
  }
  c.pickup = pickup;
  happened(c, events);
  const { phase } = c.pickup;
  // The weapon just taken is the one that comes up.
  if (phase === 'return' && before !== 'return' && c.pickup.taken && c.slot !== null) useLoadout.getState().equip(c.slot);
  if (phase === 'return') hands[c.hand === 'left' ? 'right' : 'left'] = false;

  const out = phase === 'approach' || phase === 'reach' || phase === 'grip';
  const { times } = c.pickup;
  c.leaning = out
    ? Math.min(1, c.leaning + dt / (times.reach * 0.92))
    : phase === 'clear'
      ? c.leaning
      : Math.max(0, c.leaning - dt / (c.pickup.cancelled || phase === 'return' ? 0.28 : times.lift + times.stow * 0.6));
  if (out) c.offset = eyeFor(c.at, player);
  const amount = smooth(c.leaning);
  Object.assign(lean, { x: c.offset.x * amount, y: c.offset.y * amount, z: c.offset.z * amount });
  lean.pace = out || phase === 'clear' ? 0.35 : phase === 'lift' ? 0.7 : 1;
  // Steps up to it by themselves, unless they are being steered.
  lean.walk = phase === 'approach' && !steered && far > STEP_UP ? { x: (dx / far) * 1.7, z: (dz / far) * 1.7 } : null;

  // The head turns to what the hand is doing, and gives way to a player who is looking somewhere.
  const own = c.looked > 0.3;
  if (reaching && !own) {
    const eye = eyeAt(player.crouch, PLAYER.eyeHeight, PLAYER.crouchHeight) + lean.y;
    const from = { x: player.x + lean.x, z: player.z + lean.z };
    const wx = c.at.x - from.x;
    const wz = c.at.z - from.z;
    const ease = 1 - Math.exp(-7 * dt);
    if (Math.hypot(wx, wz) > 0.2) player.yaw += turn(Math.atan2(-wx, -wz) - player.yaw) * ease;
    // A little over it, so the hand is seen below the middle.
    player.pitch += (Math.max(-1.1, Math.atan2(c.at.y + 0.05 - eye, Math.max(0.3, Math.hypot(wx, wz)))) - player.pitch) * ease;
  } else if (!own && (phase === 'lift' || phase === 'stow' || phase === 'return')) {
    player.pitch += (Math.max(-0.35, c.start.pitch) - player.pitch) * (1 - Math.exp(-5 * dt));
  }
}

/** At the end of it the hand comes back with a weapon in it. */
export const bringsUp = (c: Handling) => c.hand === 'left' && c.pickup.phase === 'return' && c.pickup.taken && (c.armed || c.slot !== null);

/** Just out of sight: no further, or the hand is gone for longer than it takes. */
const GONE = 0.72;

/** How far down, out of sight, the weapon hand is, 0 to 1: putting one away, or bringing one up. */
export function lowered(): number {
  const c = handling.current;
  if (c && c.hand === 'left' && c.pickup.phase === 'clear') return GONE * smooth(progress(c.pickup));
  if (c?.armed && c.pickup.phase === 'approach') return GONE;
  // The weapon that comes back into the hand comes up as any other does.
  if (c && bringsUp(c)) return GONE * smooth(1 - progress(c.pickup));
  const { l } = useLoadout.getState();
  return GONE * smooth(l.to !== null ? 1 - l.left / SWITCH.holster : l.left > 0 ? Math.min(1, l.left / SWITCH.draw) : 0);
}

/** Whether the weapon hand is empty because it is taking something. */
export const setAside = () => {
  const c = handling.current;
  return !!c && c.hand === 'left' && c.pickup.phase !== 'clear' && c.pickup.phase !== 'return';
};

/** Whether this hand has, or is about to have, something it is taking in it. */
export const takingWith = (side: Side) => hands[side] && !!handling.current && handling.current.pickup.phase !== 'return';

/** What the interact button would take from the ground now, that is not the story's. */
export const offered = () => (usePipeItem.getState().offered ? 'pipe' : useFindOffer.getState().offered);

/** The name of the thing in the village a hand would take now, or null. */
export function pointedAt(): string | null {
  if (!handling.ready || (handling.current && busy(handling.current.pickup))) return null;
  const id = offered() ?? useGame.getState().target;
  return id === offered() || taken(id as Target) ? (id ? drawnAs(id) : null) : null;
}

/** What the hand found when it closed, for tests: how far short it fell, which fingers touch, how deep the deepest is. */
export interface Hold {
  id: string;
  hand: Side;
  phase: string;
  /** Metres between the point of the hand and the point of the thing it goes to. */
  apart: number;
  touching: string[];
  deepest: number;
  awkward: number;
  /** Where the thing is drawn, in the world, and how far from where it lay. */
  thing: Matrix4 | null;
  moved: number;
}
