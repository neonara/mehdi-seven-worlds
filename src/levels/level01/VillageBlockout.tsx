import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { BUILDINGS, CAR, CHURCH_TOWER, FOUNTAIN, GATE, type Building } from './level01.config';

/**
 * DEV BLOCKOUT: stand-in volumes that match the colliders exactly.
 * Replaced building by building in M2.
 */

const STONE = '#4a4744';
const ROOF = '#3a2322';
const WOOD = '#2b1d14';
const GLOW = '#ffb45c';

/** Gable roof with its ridge along local Z. */
function gable(width: number, depth: number, rise: number) {
  const w = width / 2 + 0.4;
  const d = depth / 2 + 0.3;
  const a = [-w, 0, d], b = [w, 0, d], c = [0, rise, d];
  const e = [-w, 0, -d], f = [w, 0, -d], g = [0, rise, -d];
  const triangles = [
    a, b, c,
    f, e, g,
    a, c, g, a, g, e,
    b, f, g, b, g, c,
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(triangles.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

function Window({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <mesh position={[x, y, z]}>
      <planeGeometry args={[0.8, 1.1]} />
      <meshBasicMaterial color={GLOW} />
    </mesh>
  );
}

function House({ b }: { b: Building }) {
  const roof = useMemo(() => gable(b.width, b.depth, Math.min(b.width, b.depth) * 0.35), [b]);
  useEffect(() => () => roof.dispose(), [roof]);
  const front = b.depth / 2 + 0.02;
  return (
    <group position={[b.x, 0, b.z]} rotation-y={b.rotation}>
      <mesh position-y={b.height / 2}>
        <boxGeometry args={[b.width, b.height, b.depth]} />
        <meshStandardMaterial color={STONE} roughness={0.9} />
      </mesh>
      <mesh geometry={roof} position-y={b.height}>
        <meshStandardMaterial color={ROOF} roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.15, front]}>
        <planeGeometry args={[1.4, 2.3]} />
        <meshStandardMaterial color={WOOD} />
      </mesh>
      <Window x={-b.width / 4} y={b.height * 0.68} z={front} />
      <Window x={b.width / 4} y={1.6} z={front} />
    </group>
  );
}

function ChurchTower({ church }: { church: Building }) {
  const { offsetX, offsetZ, size, height } = CHURCH_TOWER;
  return (
    <group position={[church.x, 0, church.z]} rotation-y={church.rotation}>
      <group position={[offsetX, 0, offsetZ]}>
        <mesh position-y={height / 2}>
          <boxGeometry args={[size, height, size]} />
          <meshStandardMaterial color={STONE} roughness={0.9} />
        </mesh>
        <mesh position-y={height + 2.5} rotation-y={Math.PI / 4}>
          <coneGeometry args={[size * 0.75, 5, 4]} />
          <meshStandardMaterial color={ROOF} />
        </mesh>
        <Window x={0} y={height - 2} z={size / 2 + 0.02} />
      </group>
    </group>
  );
}

function Fountain() {
  return (
    <group position={[FOUNTAIN.x, 0, FOUNTAIN.z]}>
      <mesh position-y={0.35}>
        <cylinderGeometry args={[FOUNTAIN.radius, FOUNTAIN.radius + 0.1, 0.7, 24]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
      <mesh position-y={1.4}>
        <cylinderGeometry args={[0.25, 0.4, 1.6, 12]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
      <mesh position-y={2.25}>
        <cylinderGeometry args={[0.9, 0.3, 0.25, 16]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
    </group>
  );
}

function Gate() {
  return (
    <group position-x={GATE.x}>
      {[...GATE.pillars, ...GATE.walls].map((s, i) => {
        const height = i < GATE.pillars.length ? GATE.height : GATE.height * 0.55;
        return (
          <mesh key={s.z} position={[0, height / 2, s.z]}>
            <boxGeometry args={[GATE.thickness, height, s.depth]} />
            <meshStandardMaterial color={STONE} />
          </mesh>
        );
      })}
      <mesh position={[0, GATE.height + 0.5, 4]}>
        <boxGeometry args={[GATE.thickness, 1, 8.4]} />
        <meshStandardMaterial color={STONE} />
      </mesh>
    </group>
  );
}

function Car() {
  return (
    <group position={[CAR.x, 0, CAR.z]} rotation-y={CAR.rotation}>
      <mesh position-y={0.7}>
        <boxGeometry args={[CAR.width, 0.7, CAR.depth]} />
        <meshStandardMaterial color="#3d2a24" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0, 1.35, -0.3]}>
        <boxGeometry args={[CAR.width * 0.9, 0.6, CAR.depth * 0.45]} />
        <meshStandardMaterial color="#1d2530" roughness={0.15} metalness={0.6} />
      </mesh>
    </group>
  );
}

export function VillageBlockout() {
  const church = BUILDINGS.find((b) => b.id === 'church')!;
  return (
    <>
      {BUILDINGS.map((b) => (
        <House key={b.id} b={b} />
      ))}
      <ChurchTower church={church} />
      <Fountain />
      <Gate />
      <Car />
    </>
  );
}
