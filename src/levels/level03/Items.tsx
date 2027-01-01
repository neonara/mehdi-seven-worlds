/** What can be read or taken, drawn where quest.ts says it lies, until it is gone. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, MeshStandardMaterial, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PIPE_FLOOR_URL } from '../../player/arms/preview';
import { useArsenal } from '../level01/arsenal';
import { GUN_URL } from '../level01/heldGuns';
import { Forms } from './forms';
import { available, SPOTS } from './quest/quest';
import { useWard } from './store';
import { skipDarkLights } from './thrift';

const PAPER = '#cfc8ad', INK = '#3a342c';
function shapes() {
  const paper = (f: Forms, w: number, h: number) => { f.box(PAPER, 0, 0, 0, w, 0.006, h); for (let i = 0; i < 6; i++) f.box(INK, -w * 0.05, 0.005, -h * 0.35 + i * h * 0.13, w * (0.75 - (i % 3) * 0.1), 0.002, 0.006); return f; };
  const book = paper(new Forms().box('#3b1f18', 0, -0.03, 0, 0.62, 0.05, 0.42), 0.56, 0.38).build();
  const chart = paper(new Forms().box('#5b4026', 0, -0.012, 0, 0.27, 0.014, 0.37).box('#a7adaa', 0, 0.01, -0.17, 0.1, 0.02, 0.03), 0.23, 0.32).build();
  const note = paper(new Forms(), 0.2, 0.28).build();
  const keys = new Forms().ring('#b9a05a', 0, 0.01, 0, 0.06, 0.007, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) keys.box('#b9a05a', 0.07 + 0.02 * i, 0.01, 0.05 * i - 0.05, 0.12, 0.012, 0.014, [0, i * 0.4 - 0.5, 0]).box('#b9a05a', 0.12 + 0.02 * i, 0.01, 0.05 * i - 0.05, 0.02, 0.012, 0.045);
  const band = new Forms().ring('#d8d3bd', 0, 0.02, 0, 0.045, 0.012, [Math.PI / 2, 0, 0]).box('#eee8cf', 0.05, 0.02, 0, 0.012, 0.03, 0.06).build();
  const bandage = new Forms().tube('#d9d6c6', 0, 0.05, 0, 0.055, 0.1, undefined, 0.055, 16).tube('#b9b6a4', 0, 0.101, 0, 0.02, 0.004).build();
  return { book, chart, note, keys: keys.build(), band, bandage };
}
type Shape = keyof ReturnType<typeof shapes>;
const SHAPE = (id: string): Shape | null =>
  id === 'register' ? 'book' : id.startsWith('chart') ? 'chart' : id === 'porter' ? 'note' : id === 'keys' ? 'keys' : id.startsWith('band') ? 'band' : id.startsWith('heal') ? 'bandage' : null;

export function Items() {
  const q = useWard((s) => s.q);
  const taken = useArsenal((s) => s.a.taken);
  const pipe = useLoader(GLTFLoader, PIPE_FLOOR_URL);
  const gun = useLoader(GLTFLoader, GUN_URL.handgun);
  const fragment = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}assets/props/PROP_KeyFragment.glb`);
  const geometry = useMemo(shapes, []);
  const material = useMemo(() => skipDarkLights(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: '#fff0d0', emissiveIntensity: 0.05 })), []);
  const models = useMemo(() => {
    const magazine = () => { const only = gun.scene.getObjectByName('magazine')!.clone(true); only.position.set(0, 0, 0); return only; };
    const lying = (o: Object3D) => { o.rotation.z = Math.PI / 2; o.scale.setScalar(1.3); const g = new Group(); g.add(o); return g; };
    return new Map<string, Object3D>([
      ['pipe', pipe.scene.clone(true)], ['fragment', fragment.scene.clone(true)], ['handgun', lying(gun.scene.clone(true))],
      ...['ammo-day', 'ammo-plant', 'ammo-scrub'].map((id): [string, Object3D] => [id, lying(magazine())]),
    ]);
  }, [pipe, gun, fragment]);
  useEffect(() => () => { Object.values(geometry).forEach((g) => g.dispose()); material.dispose(); }, [geometry, material]);
  const prize = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!prize.current) return;
    prize.current.rotation.y = clock.elapsedTime * 0.7;
    prize.current.position.y = 1.15 + Math.sin(clock.elapsedTime * 1.3) * 0.05;
  });
  return (
    <>
      {SPOTS.map((s) => {
        const there = available(q, s, taken);
        // Kept ready, unseen: it appears in the instant the Matron falls.
        if (s.id === 'fragment') return <group key={s.id} ref={prize} visible={there} position={[s.x, 1.15, s.z]}><primitive object={models.get(s.id)!} /></group>;
        if (!there) return null;
        const shape = SHAPE(s.id);
        if (shape) return <mesh key={s.id} geometry={geometry[shape]} material={material} position={[s.x, s.y, s.z]} rotation-y={s.id.length} />;
        const model = models.get(s.id);
        if (!model) return null;
        return <primitive key={s.id} object={model} position={[s.x, s.y + 0.02, s.z]} />;
      })}
    </>
  );
}
