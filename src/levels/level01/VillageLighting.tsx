import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { PointLight } from 'three';
import { fx } from './director/live';
import { assignLights } from './lightPool';
import { lightsOn } from './props';
import { useGame } from './story/store';

export const FOG_COLOR = '#222c40';
export const FOG_DENSITY = 0.028;

/** Moonlight plus a small pool of lamp lights that follows the player. */
export function VillageLighting({ lights }: { lights: number }) {
  const pool = useRef<(PointLight | null)[]>([]);
  const power = useGame((s) => s.story.generatorOn);
  const sources = useMemo(() => lightsOn(power), [power]);

  useFrame(({ camera }) => {
    const assigned = assignLights(camera.position.x, camera.position.z, sources, lights);
    pool.current.forEach((light, i) => {
      if (!light) return;
      const next = assigned[i];
      // The director's flicker: a lamp that stutters is dimmed here, and nowhere else.
      light.intensity = next ? next.intensity * (fx.lamps.get(next.source.id) ?? 1) : 0;
      if (next) light.position.set(next.source.x, next.source.y, next.source.z);
    });
  });

  return (
    <>
      <color attach="background" args={[FOG_COLOR]} />
      <fogExp2 attach="fog" args={[FOG_COLOR, FOG_DENSITY]} />
      <hemisphereLight args={['#9fb4e8', '#2a2623', 2.3]} />
      {/* Moon from the south-west, so faces seen on the way in from the gate are lit. */}
      <directionalLight position={[-25, 30, 18]} color="#a9bff2" intensity={1.7} />
      {Array.from({ length: lights }, (_, i) => (
        <pointLight
          key={i}
          ref={(light) => {
            pool.current[i] = light;
          }}
          color="#ffa550"
          distance={18}
          decay={2}
        />
      ))}
    </>
  );
}
