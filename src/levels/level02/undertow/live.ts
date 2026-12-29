/** Connects the Undertow's rules to the player, the quest and the yard's walls. Run by the player's frame. */
import { moveWithCollision } from '../../../core/collision';
import type { Banded } from '../../../core/terrain';
import { body } from '../../../player/body';
import { useVitals } from '../../../player/vitals';
import { useMap } from '../../../ui/mapStore';
import { BOUNDS, COLLIDERS, LEVEL, underRoof } from '../harbour.config';
import { useQuest } from '../quest/store';
import { input } from '../../../core/input';
import { PLAYER } from '../../../player/player.config';
import { beamAt, lookAt, planClosing } from './closing';
import { hintFor, isOn, marks, newFight, stepFight, type Sense, type Walk } from './brain';
import { CALM, liveUndertow, useUndertow } from './state';
import { CLOSING, UNDERTOW } from './undertow.config';

export const yardWalk: Walk = (from, step) => moveWithCollision(from, step, UNDERTOW.radius, COLLIDERS, BOUNDS);

const NOWHERE = { x: 1e4, z: 1e4 };
/** Its body, for the player to walk into. Moved, never replaced: the player's list of solid things holds it. */
export const UNDERTOW_COLLIDER: Banded & { kind: 'circle' } = { kind: 'circle', ...NOWHERE, radius: UNDERTOW.radius, band: { min: LEVEL.island - 1.7, max: LEVEL.island + 3.4 } };

function settle() {
  const { state, x, z } = liveUndertow.f;
  Object.assign(UNDERTOW_COLLIDER, state === 'up' || state === 'held' ? { x, z } : NOWHERE);
}

export function resetUndertow() {
  liveUndertow.f = newFight(useQuest.getState().q.taken);
  liveUndertow.plan = null;
  useUndertow.setState(CALM);
  settle();
}

const senseNow = (): Sense => ({
  x: body.x,
  z: body.z,
  air: body.y,
  lamp: useQuest.getState().q.lamp,
  roof: underRoof(body.x, body.z),
  busy: useQuest.getState().card !== null || useMap.getState().open,
});

const SEEN = 'mehdi.level02.closing';
function wasSeen() {
  try {
    return localStorage.getItem(SEEN) === '1';
  } catch {
    return false;
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN, '1');
  } catch {
    // Without storage it simply cannot be skipped the next time.
  }
}
const walkBack: Walk = (from, step) => moveWithCollision(from, step, PLAYER.radius, COLLIDERS, BOUNDS);
/** Where the player stood when the scene began, and whether they have looked about since: then their view is left to them. */
let stood = { x: 0, z: 0 };
let looked = false;

/** Ends the closing scene, for whoever has seen it. True when there was one to end. */
export function skipClosing(): boolean {
  if (!useUndertow.getState().skips) return false;
  liveUndertow.f = { ...liveUndertow.f, left: 0 };
  return true;
}

/** The closing scene's frame: the player is held, moved back a little and turned to it, and can look about. */
function tickClosing(dt: number) {
  const { f } = liveUndertow;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!liveUndertow.plan) {
    stood = { x: body.x, z: body.z };
    looked = false;
    liveUndertow.plan = planClosing(f, body, walkBack, still);
  }
  const plan = liveUndertow.plan;
  const t = CLOSING.total - f.left;
  f.beam = beamAt(plan, t);
  const k = Math.min(1, t / CLOSING.step);
  const eased = k * k * (3 - 2 * k);
  Object.assign(body, { x: stood.x + (plan.spot.x - stood.x) * eased, z: stood.z + (plan.spot.z - stood.z) * eased, vx: 0, vz: 0 });
  body.dash.left = 0;
  looked ||= Math.abs(input.yawDelta) + Math.abs(input.pitchDelta) > 1e-4;
  if (looked || still) {
    body.yaw += input.yawDelta;
    body.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, body.pitch + input.pitchDelta));
  } else {
    const to = lookAt(plan, t);
    const turn = Math.atan2(-(to.x - body.x), -(to.z - body.z)) - body.yaw;
    const ease = 1 - Math.exp(-dt * 1.8);
    body.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
    body.pitch += (0.06 - body.pitch) * ease;
  }
}

/** One frame. True while the player is held by the closing scene. */
export function tickUndertow(dt: number): boolean {
  const was = liveUndertow.f.state;
  const { f, hurt } = stepFight(liveUndertow.f, senseNow(), dt, yardWalk);
  liveUndertow.f = f;
  if (was === 'waiting' && f.state === 'rising') useQuest.getState().faceIt();
  if (hurt) {
    const blow = useVitals.getState().strike(hurt);
    if (blow !== 'dodged' && blow !== 'ignored') useQuest.getState().jolt();
    if (blow === 'killed') useQuest.getState().drown();
  }
  const scene = f.state === 'drawn';
  if (scene) tickClosing(dt);
  else if (was === 'drawn') {
    liveUndertow.plan = null;
    markSeen();
  }
  settle();
  const now = useUndertow.getState();
  const next = { on: isOn(f), hint: hintFor(f), scene, dark: scene && CLOSING.total - f.left < CLOSING.lamp, skips: scene && (now.scene ? now.skips : wasSeen()), ...marks(f, body) };
  if ((Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] !== now[k])) useUndertow.setState(next);
  return scene;
}
