/**
 * Dev server only (`?trial=watcher`): the unapproved Watcher standing in the village, so
 * it can be judged in the real rain and light. It has no behaviour and no collision.
 *   &wx= &wz= &wyaw=   where it stands      &clip= &t=   which pose, frozen at t seconds
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createAnimator, type ClipName } from './watcher/animator';

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => Number(params.get(key) ?? fallback);

export default function WatcherTrial() {
  const gltf = useLoader(GLTFLoader, '/game_media/trials/watcher/watcher.glb', (loader) =>
    loader.setMeshoptDecoder(MeshoptDecoder),
  );
  const animator = useMemo(() => createAnimator(gltf.scene, gltf.animations), [gltf]);
  const posed = useRef(false);
  const frozen = params.has('t');

  useEffect(() => {
    gltf.scene.traverse((o) => (o.frustumCulled = false));
    animator.play((params.get('clip') as ClipName | null) ?? 'idle');
  }, [animator, gltf]);

  useFrame((_, delta) => {
    if (!frozen) animator.update(Math.min(delta, 0.1));
    else if (!posed.current && animator.clip) {
      animator.update(num('t', 0));
      posed.current = true;
    }
  });

  return (
    <primitive object={gltf.scene} position={[num('wx', -22), 0, num('wz', 3)]} rotation-y={num('wyaw', -Math.PI / 2)} />
  );
}
