/**
 * World 2, Stage 2: the harbour as a greybox. Layout, heights, tide and stairs to walk and judge; no threats, items or
 * story, and no sound yet. Lit brighter than the final night will be, so the layout can be reviewed.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, FogExp2, type Mesh } from 'three';
import type { Quality } from '../../core/quality';
import { BEACON, BOUNDS, LAMP_POSTS, LEVEL, PYLONS, TOWER, WRECK } from './harbour.config';
import { groundGeometry, helixGeometry, lampFloorGeometry, towerGeometry, wallGeometry } from './greybox';
import { HarbourPlayer } from './HarbourPlayer';
import { harbourClock } from './store';
import { levelAt } from './water';

const NIGHT = '#0c131b';

function Atmosphere() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const before = { background: scene.background, fog: scene.fog };
    scene.background = new Color(NIGHT);
    scene.fog = new FogExp2(NIGHT, 0.014);
    return () => {
      scene.background = before.background;
      scene.fog = before.fog;
    };
  }, [scene]);
  return (
    <>
      <hemisphereLight args={['#6f86a3', '#1a1712', 0.9]} />
      <directionalLight position={[-30, 40, -60]} intensity={0.7} color="#a9bcd6" />
      <ambientLight intensity={0.15} />
    </>
  );
}

/** The sea at the height of the tide. One plane: every floor lower than the water is under it. */
function Water() {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.y = levelAt(harbourClock.played);
  });
  const w = BOUNDS.maxX - BOUNDS.minX + 400;
  const d = BOUNDS.maxZ - BOUNDS.minZ + 400;
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[(BOUNDS.minX + BOUNDS.maxX) / 2, 0, (BOUNDS.minZ + BOUNDS.maxZ) / 2]} name="water">
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color="#173843" roughness={0.18} metalness={0.2} transparent opacity={0.82} depthWrite={false} />
    </mesh>
  );
}

function Seabed() {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, LEVEL.seabed, (BOUNDS.minZ + BOUNDS.maxZ) / 2]}>
      <planeGeometry args={[BOUNDS.maxX - BOUNDS.minX + 400, BOUNDS.maxZ - BOUNDS.minZ + 400]} />
      <meshStandardMaterial color="#1d2422" roughness={1} />
    </mesh>
  );
}

function Greybox() {
  const ground = useMemo(groundGeometry, []);
  const walls = useMemo(wallGeometry, []);
  const tower = useMemo(() => towerGeometry(), []);
  const helix = useMemo(() => helixGeometry(), []);
  const floor = useMemo(() => lampFloorGeometry(), []);
  useEffect(() => () => [ground, walls, tower, helix, floor].forEach((g) => g.dispose()), [ground, walls, tower, helix, floor]);
  return (
    <>
      <mesh geometry={ground} name="ground">
        <meshStandardMaterial vertexColors roughness={1} side={DoubleSide} />
      </mesh>
      <mesh geometry={walls}>
        <meshStandardMaterial vertexColors roughness={1} side={DoubleSide} />
      </mesh>
      <mesh geometry={tower}>
        <meshStandardMaterial vertexColors roughness={0.9} side={DoubleSide} />
      </mesh>
      <mesh geometry={helix} name="stair">
        <meshStandardMaterial vertexColors roughness={1} side={DoubleSide} />
      </mesh>
      <mesh geometry={floor}>
        <meshStandardMaterial vertexColors roughness={1} side={DoubleSide} />
      </mesh>
    </>
  );
}

/** Dead lamps, the beacon, the pylons, the dark lamp and its roof, the wreck: grey shapes where they will stand. */
function Markers() {
  const top = LEVEL.island + TOWER.height;
  return (
    <>
      {LAMP_POSTS.map((p) => (
        <mesh key={p.x} position={[p.x, LEVEL.harbour + 2, p.z]}>
          <cylinderGeometry args={[0.09, 0.12, 4, 8]} />
          <meshStandardMaterial color="#45423e" />
        </mesh>
      ))}
      <mesh position={[BEACON.x, LEVEL.harbour + 1.2, BEACON.z]}>
        <cylinderGeometry args={[BEACON.radius, BEACON.radius * 0.8, 2.4, 10]} />
        <meshStandardMaterial color="#4b4640" />
      </mesh>
      {PYLONS.map((p) => (
        <mesh key={`${p.x}`} position={[p.x, LEVEL.island + 1.4, p.z]}>
          <cylinderGeometry args={[0.35, 0.45, 2.8, 10]} />
          <meshStandardMaterial color="#5a4a32" metalness={0.4} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[TOWER.x, TOWER.lampRoom + 0.7, TOWER.z]}>
        <cylinderGeometry args={[0.65, 0.65, 1.4, 16]} />
        <meshStandardMaterial color="#2c2a26" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[TOWER.x, top + 1.2, TOWER.z]}>
        <coneGeometry args={[TOWER.radius + 0.3, 2.4, 20]} />
        <meshStandardMaterial color="#2e3134" />
      </mesh>
      <mesh position={[WRECK.x, LEVEL.sand + 1, WRECK.z]} rotation={[0.25, WRECK.rotation, 0]}>
        <boxGeometry args={[WRECK.width, 2.2, WRECK.depth]} />
        <meshStandardMaterial color="#3b2f25" roughness={1} />
      </mesh>
    </>
  );
}

// Quality is accepted for parity with World 1; the greybox draws the same on every tier.
export default function HarbourScene(_: { quality: Quality }) {
  return (
    <>
      <Atmosphere />
      <Seabed />
      <Greybox />
      <Markers />
      <Water />
      <HarbourPlayer />
    </>
  );
}
