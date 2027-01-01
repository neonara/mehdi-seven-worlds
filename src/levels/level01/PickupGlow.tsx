/** What a hand would take now glows a little, slowly, so it is known before the button is pressed. Draws nothing itself. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { pointedAt } from './handling';

const WARM = new Color('#ffb765');
/** How much of it, at the least and the most of the pulse, and how quickly it comes and goes, per second. */
const LEAST = 0.008;
const MOST = 0.04;
const RATE = 9;

interface Lit {
  name: string;
  amount: number;
  /** Each mesh with its own material and the copy that glows: others may share the original. */
  parts: { mesh: Mesh; own: MeshStandardMaterial; copy: MeshStandardMaterial; base: Color }[];
}

function light(thing: Object3D, name: string): Lit {
  const parts: Lit['parts'] = [];
  thing.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
    const own = o.material;
    const copy = own.clone();
    // As one number, so a glowing map keeps its own strength.
    const base = copy.emissive.clone().multiplyScalar(copy.emissiveMap ? 1 : copy.emissiveIntensity);
    if (!copy.emissiveMap) copy.emissiveIntensity = 1;
    o.material = copy;
    parts.push({ mesh: o, own, copy, base });
  });
  return { name, amount: 0, parts };
}

function unlight(lit: Lit) {
  for (const { mesh, own, copy } of lit.parts) {
    if (mesh.material === copy) mesh.material = own;
    copy.dispose();
  }
}

export function PickupGlow() {
  const lit = useRef<Lit | null>(null);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  useEffect(
    () => () => {
      if (lit.current) unlight(lit.current);
      lit.current = null;
    },
    [],
  );
  // Before the hands (which copy the thing as it is) and after the player has pointed.
  useFrame(({ scene, clock }, delta) => {
    const name = pointedAt();
    let now = lit.current;
    if (now && now.name !== name) {
      // Taken up: back to itself at once, so that what is in the hand is not still glowing.
      unlight(now);
      now = lit.current = null;
    }
    if (!name) return;
    if (!now) {
      const thing = scene.getObjectByName(name);
      if (!thing) return;
      now = lit.current = light(thing, name);
    }
    now.amount += (1 - now.amount) * (1 - Math.exp(-RATE * Math.min(delta, 0.1)));
    const pulse = still.matches ? 0.5 : 0.5 - 0.5 * Math.cos(clock.elapsedTime * 3.2);
    const add = (LEAST + (MOST - LEAST) * pulse) * now.amount;
    for (const { copy, base } of now.parts) copy.emissive.copy(base).add(TINT.copy(WARM).multiplyScalar(add));
  }, -1.2);
  return null;
}

const TINT = new Color();
