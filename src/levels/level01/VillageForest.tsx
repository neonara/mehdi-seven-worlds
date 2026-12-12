import { useLayoutEffect, useRef } from 'react';
import { InstancedMesh, Object3D } from 'three';
import { BOUNDS } from './level01.config';

const COUNT = 260;

/** Pine ring outside the playable bounds, two draw calls in total. */
export function VillageForest() {
  const trunks = useRef<InstancedMesh>(null);
  const crowns = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dummy = new Object3D();
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    const rx = (BOUNDS.maxX - BOUNDS.minX) / 2 + 2.5;
    const rz = (BOUNDS.maxZ - BOUNDS.minZ) / 2 + 2.5;

    for (let i = 0; i < COUNT; i++) {
      const angle = (i / COUNT) * Math.PI * 2;
      // Project the angle onto a rectangle so the ring hugs the bounds.
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const k = 1 / Math.max(Math.abs(cos), Math.abs(sin));
      const jitter = random() * 9;
      const x = cx + cos * k * (rx + jitter);
      const z = cz + sin * k * (rz + jitter);
      const scale = 0.8 + random() * 0.8;

      dummy.scale.setScalar(scale);
      dummy.position.set(x, scale, z);
      dummy.updateMatrix();
      trunks.current!.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 4.8 * scale;
      dummy.updateMatrix();
      crowns.current!.setMatrixAt(i, dummy.matrix);
    }
    for (const mesh of [trunks.current!, crowns.current!]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);

  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, COUNT]}>
        <cylinderGeometry args={[0.25, 0.35, 2, 5]} />
        <meshStandardMaterial color="#1d1612" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, COUNT]}>
        <coneGeometry args={[2, 7, 7]} />
        <meshStandardMaterial color="#14241e" roughness={1} />
      </instancedMesh>
    </>
  );
}
