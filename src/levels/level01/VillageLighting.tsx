import { LAMPS } from './level01.config';

const FOG_COLOR = '#222c40';

export function VillageLighting({ lampLights }: { lampLights: number }) {
  return (
    <>
      <color attach="background" args={[FOG_COLOR]} />
      <fogExp2 attach="fog" args={[FOG_COLOR, 0.024]} />
      <hemisphereLight args={['#9fb4e8', '#2a2623', 2.4]} />
      {/* Moon from the south-west, so faces seen on the way in from the gate are lit. */}
      <directionalLight position={[-25, 30, 18]} color="#a9bff2" intensity={1.8} />
      {LAMPS.map(([x, z], i) => (
        <group key={`${x},${z}`} position={[x, 0, z]}>
          <mesh position-y={1.6}>
            <cylinderGeometry args={[0.06, 0.1, 3.2, 6]} />
            <meshStandardMaterial color="#15161a" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position-y={3.35}>
            <boxGeometry args={[0.3, 0.4, 0.3]} />
            <meshBasicMaterial color="#ffc27a" />
          </mesh>
          {i < lampLights && (
            <pointLight position-y={3.3} color="#ffa550" intensity={40} distance={18} decay={2} />
          )}
        </group>
      ))}
    </>
  );
}
