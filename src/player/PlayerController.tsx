import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { useApp } from '../core/appStore';
import { moveWithCollision, type Bounds, type Collider } from '../core/collision';
import { input, moveAxes, sprintHeld } from '../core/input';
import { approach, targetVelocity } from './movement';
import { PLAYER } from './player.config';

interface Props {
  spawn: { x: number; z: number; yaw: number };
  colliders: readonly Collider[];
  bounds: Bounds;
}

export function PlayerController({ spawn, colliders, bounds }: Props) {
  const body = useRef({ x: spawn.x, z: spawn.z, yaw: spawn.yaw, pitch: 0, vx: 0, vz: 0 });

  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__game = {
      getState: () => ({ ...body.current, phase: useApp.getState().phase }),
      setPose: (x, z, yaw) => Object.assign(body.current, { x, z, yaw, pitch: 0, vx: 0, vz: 0 }),
    };
    return () => {
      delete window.__game;
    };
  }, []);

  useFrame(({ camera }, delta) => {
    const b = body.current;
    const dt = Math.min(delta, 0.05);

    if (useApp.getState().phase === 'playing') {
      b.yaw += input.yawDelta;
      b.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, b.pitch + input.pitchDelta));

      const { right, forward } = moveAxes();
      const speed = sprintHeld() ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
      const v = approach(
        { x: b.vx, z: b.vz },
        targetVelocity(right, forward, b.yaw, speed),
        PLAYER.acceleration,
        dt,
      );
      const p = moveWithCollision(b, { x: v.x * dt, z: v.z * dt }, PLAYER.radius, colliders, bounds);
      Object.assign(b, { x: p.x, z: p.z, vx: v.x, vz: v.z });
    }
    input.yawDelta = 0;
    input.pitchDelta = 0;

    camera.position.set(b.x, PLAYER.eyeHeight, b.z);
    camera.rotation.set(b.pitch, b.yaw, 0, 'YXZ');
  });

  return null;
}
