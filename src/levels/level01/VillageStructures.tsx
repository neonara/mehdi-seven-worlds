import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { LatheGeometry, MeshStandardMaterial, Vector2, type BufferAttribute, type Material, type MeshBasicMaterial, type PointLight } from 'three';
import { BUILDINGS, FOUNTAIN } from './level01.config';
import { useGame } from './story/store';
import { STRUCTURES, toWorld } from './structures';
import { buildVillageGeometry, TILE_METRES } from './villageGeometry';
import { TEXTURE_SETS } from '../../core/assets';
import { useVillageMaterials } from './villageMaterials';
import { dirtyGlass, noiseTexture, weather } from './weathering';

/** Basin, pedestal and upper bowl turned from one profile. */
function Fountain({ stone, water }: { stone: Material; water: Material }) {
  const geometry = useMemo(() => {
    const r = FOUNTAIN.radius;
    const profile: [number, number][] = [
      [r + 0.1, 0], [r + 0.1, 0.12], [r - 0.05, 0.18], [r - 0.05, 0.62], [r + 0.08, 0.68],
      [r + 0.08, 0.8], [r - 0.28, 0.8], [r - 0.32, 0.3], [0.62, 0.3], [0.45, 0.55],
      [0.26, 0.75], [0.22, 1.7], [0.34, 1.85], [0.24, 1.98], [1.0, 2.18], [1.05, 2.34],
      [0.9, 2.34], [0.18, 2.22], [0.14, 2.75], [0.24, 2.9], [0.001, 3.05],
    ];
    const lathe = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 24);
    const uv = lathe.getAttribute('uv') as BufferAttribute;
    const around = (Math.PI * 2 * r) / TILE_METRES.StoneBlock;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * 2);
    return lathe;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group position={[FOUNTAIN.x, 0, FOUNTAIN.z]}>
      <mesh geometry={geometry} material={stone} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.55} material={water}>
        <ringGeometry args={[0.4, FOUNTAIN.radius - 0.3, 32]} />
      </mesh>
    </group>
  );
}

const ROOMS = BUILDINGS.filter((b) => b.enterable).map((b) => ({ ...toWorld(b, 0, 0), id: b.id }));

/**
 * One warm light for whichever interior is closest. A light per room would raise
 * the shader cost everywhere; only the nearest room can be seen into anyway.
 */
function InteriorLight() {
  const light = useRef<PointLight>(null);
  useFrame(({ camera }) => {
    let best = ROOMS[0];
    let distance = Infinity;
    for (const room of ROOMS) {
      const d = Math.hypot(camera.position.x - room.x, camera.position.z - room.z);
      if (d < distance) [best, distance] = [room, d];
    }
    // The church nave is several times the volume of a house room.
    const church = best.id === 'church';
    light.current!.position.set(best.x, church ? 4.5 : 2, best.z);
    light.current!.intensity = church ? 34 : 14;
  });
  return <pointLight ref={light} color="#ffb066" distance={13} decay={1.6} />;
}

export function VillageStructures({ detailMaps }: { detailMaps: boolean }) {
  const materials = useVillageMaterials(detailMaps);
  const noise = useMemo(noiseTexture, []);
  useEffect(() => () => noise.dispose(), [noise]);
  // Unlit panes are real glass, dusty enough that the moon never makes one look lit; the low tier keeps the flat colour.
  const pane = useMemo(() => {
    for (const set of TEXTURE_SETS) weather(materials[set], set, noise, materials.StoneWall);
    dirtyGlass(materials.WindowLit, noise);
    dirtyGlass(materials.WindowChurch, noise);
    return detailMaps ? dirtyGlass(new MeshStandardMaterial({ color: '#0d1420', roughness: 0.6, metalness: 0 }), noise) : materials.WindowDark;
  }, [materials, noise, detailMaps]);
  useEffect(() => () => pane.dispose(), [pane]);
  const geometry = useMemo(() => buildVillageGeometry(STRUCTURES), []);
  useEffect(() => () => geometry.forEach((g) => g.dispose()), [geometry]);
  const power = useGame((s) => s.story.generatorOn);
  useEffect(() => {
    (materials.WindowChurch as MeshBasicMaterial).color.set(power ? '#c98a45' : '#111a2a');
  }, [materials, power]);

  return (
    <>
      {[...geometry].map(([surface, g]) => (
        <mesh key={surface} geometry={g} material={surface === 'WindowDark' ? pane : materials[surface]} />
      ))}
      <Fountain stone={materials.StoneBlock} water={materials.WindowDark} />
      <InteriorLight />
    </>
  );
}
