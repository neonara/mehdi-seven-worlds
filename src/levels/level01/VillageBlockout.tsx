import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR } from './level01.config';

/** Dev server only: preview of the truck awaiting approval (`?trial=truck`). Not in builds. */
const TRIAL = import.meta.env.DEV && new URLSearchParams(location.search).get('trial') === 'truck';
const LIT = TRIAL && new URLSearchParams(location.search).has('lit');

function TruckTrial() {
  const gltf = useLoader(GLTFLoader, '/game_media/trials/vintage-truck/truck-15k.glb', (loader) =>
    loader.setMeshoptDecoder(MeshoptDecoder),
  );
  return (
    <group position={[CAR.x, 0, CAR.z]} rotation-y={CAR.rotation}>
      <primitive object={gltf.scene} scale={0.9} />
      {/* Contact shadow: without it the truck seems to hover, since nothing casts shadows yet. */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.015} scale={[1.15, 2.6, 1]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.42} depthWrite={false} />
      </mesh>
      {/* `&lit=1`: a second option with a dim lantern light by the cab, where the flashlight would be. */}
      {LIT && <pointLight position={[1.6, 1.5, 0.4]} color="#ffb066" intensity={7} distance={7} decay={1.8} />}
    </group>
  );
}

/** DEV BLOCKOUT: stand-in car matching its collider, until a model is approved. */
export function VillageBlockout() {
  if (TRIAL) return <TruckTrial />;
  return (
    <group position={[CAR.x, 0, CAR.z]} rotation-y={CAR.rotation}>
      <mesh position-y={0.7}>
        <boxGeometry args={[CAR.width, 0.7, CAR.depth]} />
        <meshStandardMaterial color="#3d2a24" roughness={0.35} metalness={0.5} />
      </mesh>
      {/* Roofless, so someone standing beside it looks straight down onto the seat. */}
      <mesh position={[0, 1.2, -0.95]}>
        <boxGeometry args={[CAR.width * 0.85, 0.35, 0.16]} />
        <meshStandardMaterial color="#2a1e1a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.22, 0.6]} rotation-x={-0.3}>
        <boxGeometry args={[CAR.width * 0.9, 0.34, 0.05]} />
        <meshStandardMaterial color="#1d2530" roughness={0.15} metalness={0.6} transparent opacity={0.45} />
      </mesh>
    </group>
  );
}
