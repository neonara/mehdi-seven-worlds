/** Puts the drawn harbour on screen, and rebuilds its surfaces when the graphics tier changes. */
import { useThree } from '@react-three/fiber';
import { Lifeboat } from '../boat/Lifeboat';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { Quality } from '../../../core/quality';
import { LOOK } from './look.config';
import { harbourMaterials, type MaterialName } from './materials';
import { Sea } from './Sea';
import { Sky, useSkyReflection } from './Sky';
import { bakeSurfaces, type Surfaces } from './surfaces';
import { buildTown } from './town';

/** Only what is wet or metal is worth a reflection, and only faintly: this is still a dark place. */
const SHINE: Partial<Record<MaterialName, number>> = { street: 1, iron: 1, glass: 1, mud: 0.6 };

export function Harbour({ quality }: { quality: Quality }) {
  const look = LOOK[quality];
  const gl = useThree((s) => s.gl);
  const [surfaces, setSurfaces] = useState<Surfaces | null>(null);
  useLayoutEffect(() => {
    const made = bakeSurfaces(gl, look.texture, look.normals);
    setSurfaces(made);
    return () => made.dispose();
  }, [gl, look]);

  const town = useMemo(buildTown, []);
  useEffect(() => () => town.forEach(([, g]) => g.dispose()), [town]);

  const sky = useSkyReflection(look.normals);
  const materials = useMemo(() => {
    if (!surfaces) return null;
    const all = harbourMaterials(surfaces, look);
    for (const [name, k] of Object.entries(SHINE) as [MaterialName, number][]) Object.assign(all[name], { envMap: sky, envMapIntensity: k });
    return all;
  }, [surfaces, look, sky]);
  useEffect(() => () => { if (materials) for (const m of Object.values(materials)) m.dispose(); }, [materials]);
  // The still shadows were drawn when the harbour was not there yet.
  useLayoutEffect(() => {
    if (materials && look.shadow) gl.shadowMap.needsUpdate = true;
  }, [gl, materials, look.shadow]);

  return (
    <>
      <Sky look={look} />
      {materials && surfaces && (
        <>
          {town.map(([name, geometry]) => (
            <mesh key={name} name={`harbour-${name}`} geometry={geometry} material={materials[name]} castShadow={name !== 'sand' && name !== 'mud'} receiveShadow />
          ))}
          <Lifeboat materials={materials} />
          <Sea look={look} ripple={surfaces.ripple.normalMap!} />
        </>
      )}
    </>
  );
}
