import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, MeshBasicMaterial, type Group, type FogExp2 } from 'three';
import { BUILDINGS } from '../level01.config';
import { toWorld } from '../structures';
import { FOG_DENSITY } from '../VillageLighting';
import { fx } from './live';

const HOUSE_C = BUILDINGS.find((b) => b.id === 'house-c')!;

/** The two front windows of House C, laid over the dark panes while the director lights them. */
const PANES = [-1, 1].map((side) => ({
  ...toWorld(HOUSE_C, (side * HOUSE_C.width) / 3.2, HOUSE_C.depth / 2 + 0.035),
}));

/**
 * The parts of the director's effects that are not on an existing object: the
 * lit windows of House C, and the mist. (Lamps, the torch, the church door and
 * the props read the same numbers where they already live.)
 */
export function DirectorView() {
  const group = useRef<Group>(null);
  // The same colour as the lit windows elsewhere in the village.
  const glow = useMemo(
    () => new MeshBasicMaterial({ color: '#c98a45', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }),
    [],
  );

  useFrame(({ scene }) => {
    glow.opacity = Math.min(1, fx.window) * 0.92;
    group.current!.visible = fx.window > 0.01;
    const fog = scene.fog as FogExp2 | null;
    const density = FOG_DENSITY * fx.fog;
    if (fog && fog.density !== density) fog.density = density;
  });

  return (
    <group ref={group} visible={false}>
      {PANES.map((p, i) => (
        <mesh key={i} position={[p.x, 1.6, p.z]} rotation-y={HOUSE_C.rotation} material={glow}>
          <planeGeometry args={[0.8, 1.1]} />
        </mesh>
      ))}
    </group>
  );
}
