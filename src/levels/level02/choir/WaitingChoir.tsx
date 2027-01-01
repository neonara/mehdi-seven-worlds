/** The freed by the boat, as the approved figures standing (waiting.ts says who and where). They watch the boat, and go on watching as it leaves. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../core/quality';
import { MOORING } from '../boat/boat.config';
import { boatNow } from '../boat/live';
import { LEVEL } from '../harbour.config';
import { useSkyReflection } from '../look/Sky';
import { useQuest } from '../quest/store';
import type { Outfit } from './choir.config';
import { drownedFigure, figureBodies, soaked } from './figure';
import { PEOPLE } from './street.config';
import { PLACES, WAITING, waits } from './waiting';

const FILES = `${import.meta.env.BASE_URL}assets/characters/`;
const OUTFITS: readonly Outfit[] = ['coat', 'dress', 'cap'];

function Figures({ textures, shine }: { textures: Texture[] | null; shine: boolean }) {
  const models = useLoader(GLTFLoader, `${FILES}choir.glb`);
  const sky = useSkyReflection(shine);
  const made = useMemo(() => {
    const bodies = figureBodies(models.scene);
    textures?.forEach((t, i) => Object.assign(t, { flipY: false, anisotropy: 4, needsUpdate: true, ...(i % 2 === 0 && { colorSpace: SRGBColorSpace }) }));
    const { q } = useQuest.getState();
    const figures = PEOPLE.map(({ id, outfit }) => {
      const at = PLACES[id];
      const lamp = { on: { value: WAITING.warmth }, from: new Vector3(MOORING.x - at.x, 1.6, MOORING.z - at.z) };
      const n = OUTFITS.indexOf(outfit) * 2;
      const skin = soaked(textures?.[n] ?? null, textures?.[n + 1] ?? null, { lamp });
      const figure = drownedFigure(bodies, outfit, skin, skin);
      figure.group.position.set(at.x, LEVEL.harbour, at.z);
      // Whoever was free when the run was continued is there already.
      return { id, at, skin, figure, there: waits(q, id) ? Infinity : 0, yaw: null as number | null };
    });
    return { bodies, figures };
  }, [models, textures]);
  useEffect(() => {
    for (const f of made.figures) Object.assign(f.skin, { envMap: sky, envMapIntensity: 0.7, needsUpdate: true });
  }, [made, sky]);
  useEffect(
    () => () => {
      made.bodies.dispose();
      for (const f of made.figures) (f.figure.dispose(), f.skin.dispose());
    },
    [made],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const { q } = useQuest.getState();
    const boat = boatNow();
    for (const one of made.figures) {
      const { group } = one.figure;
      one.there = waits(q, one.id) ? one.there + dt : 0;
      const k = Math.max(0, Math.min(1, (one.there - WAITING.after) / WAITING.appears));
      group.visible = k > 0;
      if (!group.visible) continue;
      one.skin.transparent = k < 1;
      one.skin.opacity = k;
      // Kept under the measure at which water runs from the hands: that has stopped.
      one.figure.fade(0.55 * k);
      const to = Math.atan2(boat.x - one.at.x, boat.z - one.at.z) + one.at.aside;
      one.yaw ??= to;
      one.yaw += Math.atan2(Math.sin(to - one.yaw), Math.cos(to - one.yaw)) * (1 - Math.exp(-WAITING.turns * dt));
      group.rotation.y = one.yaw;
    }
  });
  return (
    <>
      {made.figures.map((f) => (
        <primitive key={f.id} object={f.figure.group} name={`waiting-${f.id}`} />
      ))}
    </>
  );
}

function Detailed() {
  const textures = useLoader(TextureLoader, OUTFITS.flatMap((o) => [`${FILES}choir-${o}-colour.webp`, `${FILES}choir-${o}-detail.webp`]));
  return <Figures textures={textures} shine />;
}

export const WaitingChoir = ({ quality }: { quality: Quality }) => (quality === 'low' ? <Figures textures={null} shine={false} /> : <Detailed />);
