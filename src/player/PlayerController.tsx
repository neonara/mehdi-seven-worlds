import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { PerspectiveCamera } from 'three';
import { useApp } from '../core/appStore';
import { COMBAT } from '../core/combat/config';
import { dodgeWay, type Threat } from '../core/combat/dodge';
import { MAX_FRAME, simulate } from '../core/clock';
import { moveWithCollision, type Bounds, type Collider } from '../core/collision';
import { blocksAt, settle, type Banded } from '../core/terrain';
import { crouchHeld, input, moveAxes, sprintHeld } from '../core/input';
import { body, placePlayer } from './body';
import { lean } from './lean';
import { kick } from './kick';
import { approach, crouchAmount, eyeAt, fall, jumpSpeed, targetVelocity } from './movement';
import { PLAYER } from './player.config';
import { magnification, scope, stepScope, zoomedFov } from './scope';
import { BAZOOKA } from '../core/combat/config';
import { createViewMotion } from './viewMotion';
import { useVitals } from './vitals';

interface Props {
  colliders: readonly Collider[];
  bounds: Bounds;
  /** Runs once per played frame before movement. Returning true holds the player still. */
  onFrame: (player: typeof body, dt: number) => boolean;
  /** Something close that a dodge should not end within the reach of, or null. */
  dodgeThreat?: () => Threat | null;
  /**
   * Worlds with floors and stairs: the height the feet stand on at (x, z), given where the feet are now (core/terrain).
   * Without it the ground is flat at 0, as in World 1. With it, colliders that carry a `band` block only feet inside it.
   */
  terrain?: (x: number, z: number, feet: number) => number;
  /** How fast the ground lets the player go (wading, deep water): a share of normal speed, whether running is possible, and a share of a dodge's distance (1 when left out). */
  pace?: () => { speed: number; run: boolean; dodge?: number };
}

export function PlayerController({ colliders, bounds, onFrame, dodgeThreat, terrain, pace }: Props) {
  const get = useThree((s) => s.get);
  const view = useMemo(createViewMotion, []);
  // Head bob and the wider running view are left out for people who ask for less motion.
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);

  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__game = {
      getState: () => {
        const camera = get().camera as PerspectiveCamera;
        const clear = moveWithCollision(body, { x: 0, z: 0 }, PLAYER.radius, colliders, bounds);
        return { ...body, phase: useApp.getState().phase, eye: camera.position.y, fov: camera.fov, overlap: Math.hypot(clear.x - body.x, clear.z - body.z) };
      },
      setPose: (x, z, yaw, pitch = 0) => placePlayer(x, z, yaw, pitch),
    };
    return () => {
      delete window.__game;
    };
  }, [get, colliders, bounds]);

  const hurt = useMemo(() => ({ seen: useVitals.getState().hits }), []);

  useFrame(({ camera }, delta) => {
    const { hits } = useVitals.getState();
    if (hits > hurt.seen && useApp.getState().phase === 'playing') kick.taken();
    hurt.seen = hits;
    let motion: { offset: number; fov: number } | null = null;
    if (useApp.getState().phase === 'playing') {
      const dt = Math.min(delta, MAX_FRAME);
      const locked = onFrame(body, dt);
      stepScope(dt, still.matches);
      let target = { x: 0, z: 0 };
      if (locked) {
        body.vx = body.vz = 0;
      } else {
        // Through a scope the aim slows by as much as things look larger, so the reticle moves as the crosshair did.
        const fine = 1 / magnification();
        body.yaw += input.yawDelta * fine;
        body.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, body.pitch + input.pitchDelta * fine));

        const { right, forward } = moveAxes();
        const moving = right !== 0 || forward !== 0;
        const crouching = crouchHeld();
        body.crouch = crouchAmount(body.crouch, crouching, PLAYER.crouchRate, dt);
        const ground = pace?.() ?? null;
        // A dodge goes the way the player is steering, or straight back.
        if (input.dodge && body.y === 0 && !crouching && useVitals.getState().dodge()) {
          // Where it is steered, or straight back; away from what is behind if back would not clear it.
          const way = dodgeWay(
            targetVelocity(right, moving ? forward : -1, body.yaw, 1),
            moving,
            body,
            dodgeThreat?.() ?? null,
            COMBAT.dodgeSpeed * COMBAT.dodgeTime,
          );
          // In deep water a dodge is a push through water: as short as the stroke, not a free dash.
          const reach = ground?.dodge ?? 1;
          body.dash = { left: COMBAT.dodgeTime, x: way.x * reach, z: way.z * reach };
        }
        const running = sprintHeld() && !scope.wanted && lean.pace >= 1 && moving && !crouching && !useVitals.getState().v.exhausted && (ground?.run ?? true);
        useVitals.getState().tick(dt, running);
        const speed = (crouching ? PLAYER.crouchSpeed : running ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (ground?.speed ?? 1) * (1 - (1 - BAZOOKA.scope.walk) * scope.amount) * lean.pace;
        target = !moving && lean.walk ? lean.walk : targetVelocity(right, forward, body.yaw, speed);
        // Only from the ground, so there is no double jump. A press in the air is dropped.
        if (input.jump && body.y === 0 && !crouching && body.dash.left <= 0) {
          body.vy = jumpSpeed(PLAYER.jumpHeight, PLAYER.gravity);
        }
      }
      input.jump = false;
      input.dodge = false;

      let landed = false;
      // Walls of other floors do not block: only those whose band holds the feet (all of them in a flat world).
      const solid = terrain ? (colliders as readonly Banded[]).filter((c) => blocksAt(c, body.ground + body.y)) : colliders;
      simulate(delta, (step) => {
        if (!locked) {
          let v = approach({ x: body.vx, z: body.vz }, target, PLAYER.acceleration, step);
          let move = { x: v.x * step, z: v.z * step };
          const dash = body.dash;
          if (dash.left > 0) {
            // Exactly the dodge's distance, however the frames fall.
            const t = Math.min(step, dash.left);
            dash.left -= step;
            move = { x: dash.x * COMBAT.dodgeSpeed * t, z: dash.z * COMBAT.dodgeSpeed * t };
            v = target;
          }
          const p = moveWithCollision(body, move, PLAYER.radius, solid, bounds);
          Object.assign(body, { x: p.x, z: p.z, vx: v.x, vz: v.z });
        }
        if (terrain) {
          const next = settle(body.ground, body.y, body.vy, terrain(body.x, body.z, body.ground + body.y));
          body.ground = next.ground;
          body.y = next.y;
        }
        const jump = fall(body.y, body.vy, PLAYER.gravity, step);
        body.y = jump.y;
        body.vy = jump.vy;
        landed ||= jump.landed;
      });
      // Carried, or held still: these are not their own steps.
      motion = view.update(body.x, body.z, dt, body.y === 0 && !locked, landed);
    }
    input.yawDelta = 0;
    input.pitchDelta = 0;

    // While paused there is no motion, and the view keeps the width it had.
    const lens = camera as PerspectiveCamera;
    const offset = motion && !still.matches ? motion.offset * (1 - scope.amount) : 0;
    const calm = !motion || still.matches;
    camera.position.set(body.x + lean.x, body.ground + eyeAt(body.crouch, PLAYER.eyeHeight, PLAYER.crouchHeight) + body.y + offset + lean.y, body.z + lean.z);
    // A blow landed or taken jolts the view, unless the player asked for less motion.
    const jolt = calm ? { pitch: 0, roll: 0, yaw: 0, fov: 0 } : kick.step(Math.min(delta, MAX_FRAME));
    kick.mute(calm);
    const fov = zoomedFov(PLAYER.fov + (motion && !still.matches ? motion.fov : 0) + jolt.fov, magnification());
    camera.rotation.set(body.pitch + jolt.pitch, body.yaw + jolt.yaw, jolt.roll, 'YXZ');
    if (motion && Math.abs(lens.fov - fov) > 0.01) {
      lens.fov = fov;
      lens.updateProjectionMatrix();
    }
    // First in the frame: the arms, the beam and the ears all follow this camera.
  }, -2);

  return null;
}
