import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Object3D, Vector3, type SpotLight } from 'three';
import { useGame } from './story/store';
import { torchBeam } from './torchBeam';

/** The light beyond the gate that the ending turns towards. */
export const FAR_LIGHT = { x: 27, y: 1.9, z: -37.5 };

/**
 * The flashlight stays in the scene and only changes brightness, so switching it
 * never recompiles shaders.
 */
function FlashlightBeam() {
  const light = useRef<SpotLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const forward = useMemo(() => new Vector3(), []);

  useFrame(({ camera }) => {
    // With the torch in Mehdi's hand the beam leaves its lens.
    if (torchBeam.held) {
      light.current!.position.copy(torchBeam.origin);
      target.position.copy(torchBeam.target);
    } else {
      camera.getWorldDirection(forward);
      light.current!.position.copy(camera.position);
      light.current!.position.y -= 0.15;
      target.position.copy(camera.position).addScaledVector(forward, 6);
    }
    target.updateMatrixWorld();
    light.current!.intensity = useGame.getState().story.flashlightOn ? 55 : 0;
  });

  return (
    <spotLight ref={light} target={target} color="#fff0d0" angle={0.48} penumbra={0.6} distance={26} decay={1.5} />
  );
}

export function StoryLights() {
  const escaped = useGame((s) => s.story.escaped);
  return (
    <>
      <FlashlightBeam />
      <group position={[FAR_LIGHT.x, FAR_LIGHT.y, FAR_LIGHT.z]} visible={escaped}>
        <mesh>
          <sphereGeometry args={[0.35, 16, 12]} />
          <meshBasicMaterial color="#cfe4ff" fog={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.9, 16, 12]} />
          <meshBasicMaterial color="#8fb4ff" transparent opacity={0.22} depthWrite={false} fog={false} />
        </mesh>
      </group>
    </>
  );
}
