/**
 * World 2: the harbour as a greybox, at night. Layout, heights, tide and stairs; the story's props are in StoryScene. The
 * dark is set by LIGHTING in harbour.config.ts: dim moon, so the lantern (and later the beacon and the lamp) are the light.
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, DoubleSide, FogExp2 } from 'three';
import type { Quality } from '../../core/quality';
import { BEACON, BOUNDS, LAMP_POSTS, LEVEL, LIGHTING, PYLONS, TOWER, WRECK } from './harbour.config';
import { groundGeometry, helixGeometry, lampFloorGeometry, towerGeometry, wallGeometry } from './greybox';
import { HarbourAudio } from './audio/HarbourAudio';
import { HarbourPlayer } from './HarbourPlayer';
import { StoryProps, Water } from './StoryScene';

function Atmosphere() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const before = { background: scene.background, fog: scene.fog };
    scene.background = new Color(LIGHTING.sky);
    scene.fog = new FogExp2(LIGHTING.sky, LIGHTING.fogDensity);
    return () => {
      scene.background = before.background;
      scene.fog = before.fog;
    };
  }, [scene]);
  return (
    <>
      <hemisphereLight args={[LIGHTING.hemisphere.sky, LIGHTING.hemisphere.ground, LIGHTING.hemisphere.intensity]} />
      <directionalLight position={[...LIGHTING.moon.position]} intensity={LIGHTING.moon.intensity} color={LIGHTING.moon.color} />
      <ambientLight intensity={LIGHTING.ambient} />
    </>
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
      <StoryProps />
      <Water />
      <HarbourPlayer />
      <HarbourAudio />
    </>
  );
}
