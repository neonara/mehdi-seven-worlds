/**
 * The guns and ammunition lying in the village (finds.ts), drawn where they lie until they are taken.
 * A gun lies on its side; ammunition is a magazine. A faint warm glint marks each so it can be seen at night.
 * It reads the arsenal and changes nothing in it.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, Group, Mesh, Object3D, Sprite, SpriteMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useArsenal } from './arsenal';
import { FINDS, spotOf } from './finds';
import { handling } from './handling';
import { GUN_URL } from './heldGuns';

/** Finds are drawn this much larger than the gun in hand. */
const FIND_SCALE = 1.3;

function glint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,224,160,0.9)');
  g.addColorStop(1, 'rgba(255,190,100,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/** The model of one find: the whole gun, or only its magazine. */
function modelOf(scene: Object3D, kind: 'gun' | 'ammo') {
  const copy = scene.clone(true);
  if (kind === 'gun') return copy;
  const mag = copy.getObjectByName('magazine')!;
  const only = mag.clone(true);
  only.position.set(0, 0, 0);
  return only;
}

export default function FindsView() {
  const handgun = useLoader(GLTFLoader, GUN_URL.handgun);
  const rifle = useLoader(GLTFLoader, GUN_URL.rifle);
  const taken = useArsenal((s) => s.a.taken);
  const map = useMemo(glint, []);
  const glow = useRef<Group>(null);

  const items = useMemo(
    () =>
      FINDS.map((find) => {
        const at = spotOf(find);
        const source = find.gun === 'handgun' ? handgun.scene : rifle.scene;
        const model = modelOf(source, find.kind);
        // On its side, the side the left hand holds uppermost; a magazine lies flat.
        model.rotation.z = -Math.PI / 2;
        model.name = `pick:${find.id}`;
        // A little larger than life, so it is seen in the dark.
        model.scale.setScalar(FIND_SCALE);
        const holder = new Group();
        holder.add(model);
        holder.position.set(at.x, at.y + (find.gun === 'rifle' ? 0.03 : 0.018), at.z);
        holder.rotation.y = at.yaw;
        const sprite = new Sprite(new SpriteMaterial({ map, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: true }));
        sprite.scale.setScalar(find.kind === 'gun' ? 0.9 : 0.6);
        sprite.position.y = 0.06;
        holder.add(sprite);
        holder.traverse((o) => {
          if ((o as Mesh).isMesh) o.castShadow = false;
        });
        return { find, holder, sprite };
      }),
    [handgun, rifle, map],
  );

  // For tests: where each find lies, in the world.
  if (new URLSearchParams(location.search).has('debug')) window.__finds = FINDS.map((f) => ({ id: f.id, ...spotOf(f) }));

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    items.forEach(({ sprite }, i) => {
      // Close to, with a hand on it, it needs no pointing out.
      const c = handling.current;
      sprite.material.opacity = (0.6 + 0.3 * Math.sin(t * 1.6 + i * 1.7)) * (c?.id === items[i].find.id ? Math.max(0, 1 - 2 * c.leaning) : 1);
    });
  });

  return (
    <group ref={glow}>
      {items.map(({ find, holder }) => (taken.includes(find.id) ? null : <primitive key={find.id} object={holder} />))}
    </group>
  );
}
