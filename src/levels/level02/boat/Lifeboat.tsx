/** The lifeboat on screen, lying at the quay, on its way, or at the island's jetty. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Material, PointLight } from 'three';
import { BECKONS, lifeboat, STERN } from '../look/lifeboat';
import { stormLantern } from '../look/stormLantern';
import type { MaterialName } from '../look/materials';
import { boatNow } from './live';
import { MOORING } from './boat.config';
import { aboard } from './voyage';

export function Lifeboat({ materials }: { materials: Record<MaterialName, Material> }) {
  const model = useMemo(() => lifeboat(materials), [materials]);
  const lamp = useMemo(stormLantern, []);
  useEffect(() => () => model.dispose(), [model]);
  useEffect(() => () => lamp.dispose(), [lamp]);
  // One light for the two lanterns: it shows where the boat lies, and goes with it when it leaves.
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const boat = boatNow();
    const { x, y, z, yaw } = boat;
    model.group.position.set(x, y, z);
    model.group.rotation.y = yaw;
    const t = clock.elapsedTime;
    const gone = Math.min(1, Math.max(0, (MOORING.z - 4.2 - z) / 6));
    const stern = aboard(boat, STERN.x, STERN.z);
    light.current?.position.set(BECKONS.x + (stern.x - BECKONS.x) * gone, BECKONS.y + 0.35 + (y + STERN.y - BECKONS.y - 0.35) * gone, BECKONS.z + 0.15 + (stern.z - BECKONS.z - 0.15) * gone);
    if (light.current) light.current.intensity = (16 - 8 * gone) * (1 + 0.08 * (Math.sin(t * 9.1) * 0.6 + Math.sin(t * 15.7) * 0.4));
    model.burn(clock.elapsedTime);
    lamp.burn(clock.elapsedTime + 3, 1);
  });
  return (
    <>
      <primitive object={model.group} name="lifeboat" />
      <pointLight ref={light} color="#ffa347" intensity={0} distance={15} decay={1.5} />
      <primitive object={lamp.group} position={[BECKONS.x, BECKONS.y, BECKONS.z]} rotation-y={0.4} />
    </>
  );
}
