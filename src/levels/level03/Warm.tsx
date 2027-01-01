/**
 * Draws everything once behind the loading screen, hidden things too. The graphics card only prepares a model the first
 * time it is drawn, and for the Matron, her orderlies and the fragment she leaves that was the middle of the fight.
 */
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Object3D } from 'three';
import { armsFirst } from './thrift';

/** Showing a light would make every material in the building prepare itself again. */
const hasLight = (o: Object3D) => { let found = false; o.traverse((c) => { found ||= 'isLight' in c; }); return found; };

export function Warm() {
  const undo = useRef<(() => void)[] | null>(null);
  const drawn = useRef(false);
  // First thing in the next frame, before anything decides again what is to be seen.
  useFrame(() => { undo.current?.forEach((f) => f()); undo.current = null; }, -100);
  // After everything else has placed itself, and before the frame is drawn.
  useFrame(({ scene }) => {
    if (drawn.current) return;
    drawn.current = true;
    armsFirst(scene);
    const back: (() => void)[] = (undo.current = []);
    scene.traverse((o) => {
      if (!o.visible && !hasLight(o)) { o.visible = true; back.push(() => { o.visible = false; }); }
      if (o.frustumCulled) { o.frustumCulled = false; back.push(() => { o.frustumCulled = true; }); }
    });
  }, -0.1);
  return null;
}
