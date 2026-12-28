/**
 * The bandage that waits on a PROP_Shelf, the same one in every world: a rolled crepe bandage with a metal clip, lying
 * on the first board below the eye. The caller puts it in the shelf's own frame and stops drawing it once it is taken.
 */
import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import { CanvasTexture, DoubleSide, LatheGeometry, Raycaster, RepeatWrapping, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { modelPath } from '../core/assets';

const SHELF_URL = import.meta.env.BASE_URL + modelPath('PROP_Shelf');

/** The shelf model as it is shipped. */
export const useShelfModel = () => useLoader(GLTFLoader, SHELF_URL, (loader) => loader.setMeshoptDecoder(MeshoptDecoder)).scene;

const ROLL = { radius: 0.046, length: 0.1 };

/** A rolled crepe bandage: a solid roll whose ends show its turns. Its axis is y. */
function crepeRoll() {
  const { radius, length } = ROLL;
  const half = length / 2;
  const turns = 6;
  const end: Vector2[] = [];
  for (let i = 0; i <= turns * 2; i++) end.push(new Vector2((radius * i) / (turns * 2), half - (i % 2 ? 0.005 : 0)));
  return new LatheGeometry([...end, ...end.map((p) => new Vector2(p.x, -p.y)).reverse()], 28);
}

/** The weave of the cloth. */
function crepeCloth() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e4dcc8';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 4)
    for (let x = 0; x < 64; x += 4) {
      g.fillStyle = (x + y) % 8 ? '#c2b89f' : '#f6f0e0';
      g.fillRect(x, y, 3, 2);
    }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(6, 4);
  return map;
}

/** One bandage, lying on its side, held shut with a metal clip. */
function Bandage({ geometry, cloth, board }: { geometry: LatheGeometry; cloth: CanvasTexture; board: number }) {
  return (
    <group position={[0, board + ROLL.radius, 0.1]} rotation={[0, 0.95, 0]}>
      <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]}>
        {/* A little light of its own, as the messages have, so it can be found before the lantern is. */}
        <meshStandardMaterial map={cloth} emissive="#f2ecdc" emissiveMap={cloth} emissiveIntensity={0.16} roughness={0.95} side={DoubleSide} />
      </mesh>
      {/* The clip, on the upper side of the roll that faces out. */}
      <group rotation={[0, 0, 0.75]}>
        <mesh position={[0, ROLL.radius + 0.001, 0]}>
          <boxGeometry args={[0.012, 0.003, 0.05]} />
          <meshStandardMaterial color="#aab2b8" emissive="#aab2b8" emissiveIntensity={0.12} metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

export interface ShelfPlace {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** A bandage on each of these shelves. */
export function ShelfBandages({ shelves }: { shelves: readonly ShelfPlace[] }) {
  const shelf = useShelfModel();
  const roll = useMemo(crepeRoll, []);
  const cloth = useMemo(crepeCloth, []);
  const board = useMemo(() => {
    shelf.updateMatrixWorld(true);
    const hit = new Raycaster(new Vector3(0, 1.4, 0.08), new Vector3(0, -1, 0)).intersectObject(shelf, true)[0];
    if (!hit) throw new Error('PROP_Shelf has no board below 1.4 m to lay a bandage on');
    return hit.point.y;
  }, [shelf]);
  return (
    <>
      {shelves.map((s) => (
        <group key={s.id} position={[s.x, s.y, s.z]} rotation={[0, s.yaw, 0]} name={`bandage-${s.id}`}>
          <Bandage geometry={roll} cloth={cloth} board={board} />
        </group>
      ))}
    </>
  );
}
