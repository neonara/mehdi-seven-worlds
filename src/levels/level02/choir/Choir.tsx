/**
 * The Drowned Choir on screen. Models and textures are built by scripts/assets/choir/build.mjs from the approved figures. Each
 * stands quite still in light; walking in the dark, one is only ever seen to have moved, a stride at a time.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../core/quality';
import { useSkyReflection } from '../look/Sky';
import { isSeen, type Member } from './brain';
import { ESCAPE, SINK, type Outfit } from './choir.config';
import { drownedFigure, figureBodies, soaked, type Stance } from './figure';
import { harbourWalls, liveChoir, senseNow } from './live';

const FILES = `${import.meta.env.BASE_URL}assets/characters/`;
const OUTFITS: readonly Outfit[] = ['coat', 'dress', 'cap'];
/** Seconds between two sights of one that walks in the dark. */
const STRIDE = 0.42;
/** How far down it goes when it is sent away: all of it. */
const DEPTH = 2.1;

interface Shown {
  x: number;
  y: number;
  z: number;
  yaw: number;
  stance: Stance;
  since: number;
  still: number;
  /** Seconds since it was sent away: it goes down into the ground it stood on. */
  sunk: number;
  run: number;
}

function Figures({ textures, shine }: { textures: Texture[] | null; shine: boolean }) {
  const models = useLoader(GLTFLoader, `${FILES}choir.glb`);
  const sky = useSkyReflection(shine);
  const made = useMemo(() => {
    const far = soaked(null, null);
    const near = OUTFITS.map((_, i) => {
      if (!textures) return far;
      const [colour, detail] = [textures[i * 2], textures[i * 2 + 1]];
      colour.colorSpace = SRGBColorSpace;
      // glTF lays its pictures out from the top.
      for (const t of [colour, detail]) Object.assign(t, { flipY: false, anisotropy: 4, needsUpdate: true });
      return soaked(colour, detail);
    });
    const bodies = figureBodies(models.scene);
    const figures = liveChoir.c.members.map((m) => drownedFigure(bodies, m.outfit, near[OUTFITS.indexOf(m.outfit)], far));
    return { bodies, figures, materials: [...new Set([...near, far])] };
  }, [models, textures]);
  const shown = useMemo(() => new Map<string, Shown>(), []);
  useEffect(() => {
    for (const m of made.materials) Object.assign(m, { envMap: sky, envMapIntensity: 0.7, needsUpdate: true });
  }, [made, sky]);
  useEffect(
    () => () => {
      made.bodies.dispose();
      for (const f of made.figures) f.dispose();
      for (const m of made.materials) m.dispose();
    },
    [made],
  );

  useFrame(({ clock }, dt) => {
    const sense = senseNow();
    liveChoir.c.members.forEach((m: Member, i) => {
      const f = made.figures[i];
      let s = shown.get(m.id);
      if (s && (s.run !== liveChoir.run || (s.sunk > 0 && m.state === 'here'))) s = void shown.delete(m.id);
      if (m.state !== 'here') {
        if (s) s.sunk += Math.min(dt, 0.1);
        f.group.visible = !!s && s.sunk < SINK;
        if (s && f.group.visible) f.group.position.set(s.x, s.y - DEPTH * (s.sunk / SINK) ** 1.6, s.z);
        else shown.delete(m.id);
        return;
      }
      f.group.visible = true;
      if (!s) shown.set(m.id, (s = { x: m.x, y: m.y, z: m.z, yaw: m.yaw, stance: 'stand', since: 0, still: 0, sunk: 0, run: liveChoir.run }));
      s.since += dt;
      s.still = m.walking ? 0 : s.still + dt;
      if (m.walking && !m.lit && isSeen(m, sense, harbourWalls)) {
        // In sight but in the dark: no walk is ever seen, only that it is nearer than it was.
        if (s.since >= STRIDE) Object.assign(s, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, since: 0, stance: s.stance === 'left' ? 'right' : 'left' });
      } else if (m.lit || s.still > 0.3 || !isSeen(m, sense, harbourWalls)) Object.assign(s, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, stance: 'stand' });
      f.group.position.set(s.x, s.y - DEPTH * (m.rising / ESCAPE.rise) ** 1.6, s.z);
      f.group.rotation.y = s.yaw;
      f.pose(s.stance);
      f.run(clock.elapsedTime + i * 0.37);
    });
  });
  return (
    <>
      {made.figures.map((f, i) => (
        <primitive key={liveChoir.c.members[i].id} object={f.group} />
      ))}
    </>
  );
}

function Detailed() {
  const textures = useLoader(TextureLoader, OUTFITS.flatMap((o) => [`${FILES}choir-${o}-colour.webp`, `${FILES}choir-${o}-detail.webp`]));
  return <Figures textures={textures} shine />;
}

export const Choir = ({ quality }: { quality: Quality }) => (quality === 'low' ? <Figures textures={null} shine={false} /> : <Detailed />);
