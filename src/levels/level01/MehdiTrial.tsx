/**
 * Dev server only (`?trial=mehdi`): the unapproved Mehdi test model in the village, so
 * it can be judged in the real rain and light. It is not the player and has no collision.
 *   &wx= &wz= &wyaw=   where it stands      &clip= &t=   which pose, frozen at t seconds
 *   &fp                also show the first-person arms, held in front of the camera
 */
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, type Group, type Mesh, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => Number(params.get(key) ?? fallback);
/** The eye the arms were posed around, as in scripts/assets/mehdi/build_test.py. */
const EYE_HEIGHT = 1.66;
const EYE_AHEAD_OF_HEAD = 0.055;

/** One independently posed copy of the file showing only the named mesh. */
function instance(gltf: GLTF, mesh: 'Mehdi' | 'MehdiArms', clip: string) {
  const scene = clone(gltf.scene);
  const hidden = scene.getObjectByName(mesh === 'Mehdi' ? 'MehdiArms' : 'Mehdi');
  if (!hidden || !scene.getObjectByName(mesh)) throw new Error(`Mehdi trial: meshes missing from the model`);
  hidden.visible = false;
  scene.traverse((o) => {
    o.frustumCulled = false;
    if ((o as Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  const animation = gltf.animations.find((a) => a.name === clip);
  if (!animation) throw new Error(`Mehdi trial: no animation called ${clip}`);
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(animation).play();
  return { scene, mixer };
}

export default function MehdiTrial() {
  const gltf = useLoader(GLTFLoader, '/game_media/trials/mehdi/mehdi-test.glb');
  const body = useMemo(() => instance(gltf, 'Mehdi', params.get('clip') ?? 'idle'), [gltf]);
  const arms = useMemo(() => (params.has('fp') ? instance(gltf, 'MehdiArms', 'fp_idle') : null), [gltf]);
  const eyeAhead = useMemo(() => {
    const head = gltf.scene.getObjectByName('head');
    if (!head) throw new Error('Mehdi trial: no head bone');
    gltf.scene.updateMatrixWorld(true);
    return head.getWorldPosition(new Vector3()).z + EYE_AHEAD_OF_HEAD;
  }, [gltf]);
  const held = useRef<Group>(null);
  const frozen = params.has('t');

  // The game's near plane (0.1 m) would cut the elbows off the view model.
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!arms) return;
    camera.near = 0.03;
    camera.updateProjectionMatrix();
  }, [arms, camera]);

  useEffect(() => {
    if (!frozen) return;
    body.mixer.setTime(num('t', 0));
    arms?.mixer.setTime(num('t', 0));
  }, [arms, body, frozen]);

  useFrame(({ camera }, delta) => {
    if (!frozen) {
      body.mixer.update(Math.min(delta, 0.1));
      arms?.mixer.update(Math.min(delta, 0.1));
    }
    held.current?.position.copy(camera.position);
    held.current?.quaternion.copy(camera.quaternion);
  });

  return (
    <>
      <primitive object={body.scene} position={[num('wx', -22), 0, num('wz', 3)]} rotation-y={num('wyaw', -Math.PI / 2)} />
      {arms && (
        <group ref={held}>
          {/* The model looks along +Z and the camera along -Z. */}
          <group rotation-y={Math.PI} position={[0, -EYE_HEIGHT, eyeAhead]}>
            <primitive object={arms.scene} />
          </group>
        </group>
      )}
    </>
  );
}
