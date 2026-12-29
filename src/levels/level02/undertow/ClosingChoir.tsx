/**
 * The Drowned Choir at the Undertow's end: seven watch the fight from the yard's low wall, harmless, and play the closing scene
 * (closing.ts). The figures are the approved ones, with the lighthouse's light on them and see-through as they go.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../core/quality';
import type { Outfit } from '../choir/choir.config';
import { drownedFigure, figureBodies, soaked, type Stance } from '../choir/figure';
import { LEVEL, TOWER } from '../harbour.config';
import { useSkyReflection } from '../look/Sky';
import { faced } from '../quest/quest';
import { useQuest } from '../quest/store';
import { figureAt, WATCHERS } from './closing';
import { liveUndertow } from './state';
import { CLOSING, inBeam } from './undertow.config';

const FILES = `${import.meta.env.BASE_URL}assets/characters/`;
const OUTFITS: readonly Outfit[] = ['coat', 'dress', 'cap'];
/** Seconds between two sights of one that walks in the dark (as in choir/Choir.tsx), and a step's length in time in the light. */
const STRIDE = 0.42;
const STEP = 0.38;
/** The low wall's top. */
const WALL = LEVEL.island + 1;

function Figures({ textures, shine }: { textures: Texture[] | null; shine: boolean }) {
  const models = useLoader(GLTFLoader, `${FILES}choir.glb`);
  const sky = useSkyReflection(shine);
  const made = useMemo(() => {
    const bodies = figureBodies(models.scene);
    textures?.forEach((t, i) => Object.assign(t, { flipY: false, anisotropy: 4, needsUpdate: true, ...(i % 2 === 0 && { colorSpace: SRGBColorSpace }) }));
    const figures = WATCHERS.map((w) => {
      const lamp = { on: { value: 0 }, from: new Vector3() };
      const n = OUTFITS.indexOf(w.outfit) * 2;
      const skin = textures ? soaked(textures[n], textures[n + 1], { lamp }) : soaked(null, null, { lamp });
      // The strides have no pictures of their own.
      const far = textures ? soaked(null, null, { lamp }) : skin;
      skin.transparent = far.transparent = true;
      return { ...drownedFigure(bodies, w.outfit, skin, far), lamp, skins: [...new Set([skin, far])], at: { x: 0, z: 0 }, stance: 'stand' as Stance, since: 0 };
    });
    return { bodies, figures };
  }, [models, textures]);
  useEffect(() => {
    for (const f of made.figures) for (const m of f.skins) Object.assign(m, { envMap: sky, envMapIntensity: 0.7, needsUpdate: true });
  }, [made, sky]);
  useEffect(
    () => () => {
      made.bodies.dispose();
      for (const f of made.figures) {
        f.dispose();
        f.skins.forEach((m) => m.dispose());
      }
    },
    [made],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const { q } = useQuest.getState();
    const { f, plan } = liveUndertow;
    const t = f.state === 'drawn' ? CLOSING.total - f.left : null;
    made.figures.forEach((one, i) => {
      const w = WATCHERS[i];
      const now = t !== null && plan ? figureAt(plan, i, t) : null;
      const shown = now ? now.shown : t !== null || (q.lamp && !faced(q)) ? 1 : 0;
      one.group.visible = shown > 0.01;
      if (!one.group.visible) return;
      one.since += dt;
      if (!now) {
        Object.assign(one.at, { x: w.x, z: w.z });
        Object.assign(one, { stance: 'stand', since: STRIDE });
      } else if (now.strides) {
        if (one.since >= STRIDE) {
          Object.assign(one.at, { x: now.x, z: now.z });
          Object.assign(one, { since: 0, stance: one.stance === 'left' ? 'right' : 'left' });
        }
      } else {
        Object.assign(one.at, { x: now.x, z: now.z });
        if (!now.walking) one.stance = 'stand';
        else if (one.stance === 'stand' || one.since >= STEP) Object.assign(one, { since: 0, stance: one.stance === 'left' ? 'right' : 'left' });
      }
      const { x, z } = one.at;
      const to = now?.to ?? { x: TOWER.x, z: TOWER.z + 4 };
      one.group.position.set(x, now ? LEVEL.island : WALL, z);
      if (Math.hypot(to.x - x, to.z - z) > 0.3) one.group.rotation.y = Math.atan2(to.x - x, to.z - z);
      const lit = t !== null && t >= CLOSING.lamp && inBeam(x, z, 0.3, f.beam) ? 1.9 + (1 - shown) * 2.5 : 0;
      one.lamp.on.value += (lit - one.lamp.on.value) * (1 - Math.exp(-dt * 5));
      one.lamp.from.set(TOWER.x - x, TOWER.lampRoom - LEVEL.island, TOWER.z - z);
      for (const m of one.skins) m.opacity = shown;
      one.fade(shown);
      one.pose(one.stance);
      one.run(clock.elapsedTime + i * 0.37);
    });
  });
  return (
    <>
      {made.figures.map((f, i) => (
        <primitive key={i} object={f.group} />
      ))}
    </>
  );
}

function Detailed() {
  const textures = useLoader(TextureLoader, OUTFITS.flatMap((o) => [`${FILES}choir-${o}-colour.webp`, `${FILES}choir-${o}-detail.webp`]));
  return <Figures textures={textures} shine />;
}

export const ClosingChoir = ({ quality }: { quality: Quality }) => (quality === 'low' ? <Figures textures={null} shine={false} /> : <Detailed />);
