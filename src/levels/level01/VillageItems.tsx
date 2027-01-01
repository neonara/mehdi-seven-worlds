/**
 * The story objects. The flashlight, radio, fuse, key and note are stand-ins
 * built from simple shapes until their models are approved; the canister, gear,
 * bell rope and key fragment are the approved models. The bandages are the rolls that World 2's shelves carry.
 */
import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ShelfBandages } from '../ShelfBandages';
import { useGame } from './story/store';
import { componentStatus } from './story/story';
import { radioTurn } from './director/changes';
import { useChanges } from './director/live';
import { spot, type Spot } from './interactables';
import { SUPPLY_SHELVES } from './props';

const Metal = ({ color = '#6d6a66', glow = 0.12 }) => (
  <meshStandardMaterial color={color} roughness={0.45} metalness={0.6} emissive={color} emissiveIntensity={glow} />
);
const Wood = () => <meshStandardMaterial color="#4a3526" roughness={0.9} />;

const at = ({ x, y, z, yaw }: Spot) => ({ position: [x, y, z] as const, 'rotation-y': yaw });

function Flashlight() {
  return (
    <group rotation-z={Math.PI / 2} position-y={0.04}>
      <mesh>
        <cylinderGeometry args={[0.032, 0.032, 0.2, 12]} />
        <Metal color="#2b2d30" glow={0.5} />
      </mesh>
      <mesh position-y={0.125}>
        <cylinderGeometry args={[0.05, 0.036, 0.055, 12]} />
        <Metal color="#b8b4a8" glow={0.6} />
      </mesh>
      {/* Left switched on, so it can be found in the dark. */}
      <mesh position-y={0.155}>
        <circleGeometry args={[0.042, 12]} />
        <meshBasicMaterial color="#fff2c8" side={2} fog={false} />
      </mesh>
      <mesh position-y={0.16} rotation-x={-Math.PI / 2}>
        <sphereGeometry args={[0.075, 10, 8]} />
        <meshBasicMaterial color="#ffd890" transparent opacity={0.28} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Radio({ live }: { live: boolean }) {
  return (
    <group>
      <mesh position-y={0.14}>
        <boxGeometry args={[0.5, 0.28, 0.24]} />
        <Wood />
      </mesh>
      {[-0.13, 0.13].map((x) => (
        <mesh key={x} position={[x, 0.09, 0.125]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.035, 0.035, 0.03, 10]} />
          <Metal color="#c8b898" />
        </mesh>
      ))}
      <mesh position={[0, 0.19, 0.122]}>
        <planeGeometry args={[0.3, 0.07]} />
        <meshBasicMaterial color={live ? '#ffd27a' : '#6a5a38'} />
      </mesh>
      <mesh position={[0.2, 0.45, -0.05]} rotation-z={-0.25}>
        <cylinderGeometry args={[0.006, 0.006, 0.36, 6]} />
        <Metal />
      </mesh>
    </group>
  );
}

const Fuse = () => (
  <group rotation-z={Math.PI / 2} position-y={0.04}>
    <mesh>
      <cylinderGeometry args={[0.04, 0.04, 0.16, 12]} />
      <meshStandardMaterial color="#d8d0bc" roughness={0.3} emissive="#8a8270" emissiveIntensity={0.35} />
    </mesh>
    {[-0.09, 0.09].map((y) => (
      <mesh key={y} position-y={y}>
        <cylinderGeometry args={[0.046, 0.046, 0.04, 12]} />
        <Metal color="#c9963f" glow={0.4} />
      </mesh>
    ))}
  </group>
);

function Generator({ fitted, running }: { fitted: boolean[]; running: boolean }) {
  return (
    <group>
      <mesh position-y={0.09}>
        <boxGeometry args={[1, 0.18, 1.8]} />
        <Wood />
      </mesh>
      <mesh position={[0, 0.55, -0.25]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.38, 0.38, 1.1, 14]} />
        <Metal color="#5e4232" />
      </mesh>
      <mesh position={[0, 0.62, 0.6]}>
        <boxGeometry args={[0.8, 0.88, 0.45]} />
        <Metal color="#3f4a46" />
      </mesh>
      {/* The panel faces away from the wall, with one socket per component. */}
      {fitted.map((done, i) => (
        <group key={i} position={[0.42, 0.85 - i * 0.24, 0.6]}>
          <mesh>
            <boxGeometry args={[0.04, 0.16, 0.24]} />
            <Metal color={done ? '#c9963f' : '#15171a'} glow={done ? 0.6 : 0} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.3, 1.14, 0.6]}>
        <sphereGeometry args={[0.055, 10, 8]} />
        <meshBasicMaterial color={running ? '#7dff9a' : '#a03020'} />
      </mesh>
    </group>
  );
}

const Key = () => (
  <group scale={1.4}>
    <mesh position-y={0.09}>
      <torusGeometry args={[0.04, 0.011, 8, 16]} />
      <Metal color="#e0b050" glow={0.7} />
    </mesh>
    <mesh position-y={-0.02}>
      <boxGeometry args={[0.018, 0.15, 0.018]} />
      <Metal color="#e0b050" glow={0.7} />
    </mesh>
    <mesh position={[0.025, -0.08, 0]}>
      <boxGeometry args={[0.04, 0.03, 0.014]} />
      <Metal color="#e0b050" glow={0.7} />
    </mesh>
  </group>
);

const Note = () => (
  <mesh rotation-x={-Math.PI / 2}>
    <planeGeometry args={[0.24, 0.32]} />
    <meshStandardMaterial color="#d9ccaa" roughness={1} emissive="#8a7e62" emissiveIntensity={0.45} />
  </mesh>
);

const MODELS = {
  canister: 'PROP_FuelCanister',
  gear: 'PROP_Gear',
  rope: 'PROP_BellRope',
  fragment: 'PROP_KeyFragment',
} as const;

/** A shipped prop model, read from `public/assets/props`. A missing file stops the load loudly. */
function Model({ file }: { file: (typeof MODELS)[keyof typeof MODELS] }) {
  const gltf = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}assets/props/${file}.glb`);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);
  return <primitive object={scene} />;
}

export function VillageItems() {
  const story = useGame((s) => s.story);
  const changes = useChanges((s) => s.changes);
  const parts = componentStatus(story);
  const missing = (id: string) => parts.find((p) => p.id === id)!.status === 'missing';

  return (
    <>
      {!story.items.includes('flashlight') && (
        <group name="pick:flashlight" {...at(spot('flashlight'))}>
          <Flashlight />
        </group>
      )}
      <ShelfBandages shelves={SUPPLY_SHELVES.filter((s) => !story.supplies.includes(s.id))} />
      {/* The radio may have been turned while the player was away (see director/changes). */}
      <group {...at({ ...spot('radio'), yaw: spot('radio').yaw + radioTurn(changes) })}>
        <Radio live={story.radioHeard} />
      </group>
      {missing('fuse') && (
        <group name="pick:fuse" {...at(spot('fuse'))}>
          <Fuse />
        </group>
      )}
      {missing('canister') && (
        <group name="pick:canister" {...at(spot('canister'))}>
          <Model file={MODELS.canister} />
        </group>
      )}
      {missing('gear') && (
        <group name="pick:gear" {...at(spot('gear'))}>
          <Model file={MODELS.gear} />
        </group>
      )}
      <group {...at(spot('generator'))}>
        <Generator fitted={parts.map((p) => p.status === 'installed')} running={story.generatorOn} />
      </group>
      {story.generatorOn && !story.items.includes('key') && (
        <group name="pick:key" {...at(spot('key'))}>
          <Key />
        </group>
      )}
      {/* The rope hangs from its spot's height to the floor, whatever has been done. */}
      <group {...at({ ...spot('bell'), y: 0 })}>
        <Model file={MODELS.rope} />
      </group>
      {story.bellRung && !story.items.includes('fragment') && (
        <group name="pick:fragment" {...at(spot('fragment'))}>
          <Model file={MODELS.fragment} />
        </group>
      )}
      <group {...at(spot('note'))}>
        <Note />
      </group>
    </>
  );
}
