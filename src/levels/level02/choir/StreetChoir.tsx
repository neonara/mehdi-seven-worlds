/** The people of the street fight on screen. They walk in plain sight, so the standing figure is bent into its stride and thrown back by the shader. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../core/quality';
import { useSkyReflection } from '../look/Sky';
import { body } from '../../../player/body';
import { drownedFigure, figureBodies, soaked } from './figure';
import { SLOTS, STREET } from './street.config';
import { liveStreet } from './streetLive';

const FILES = `${import.meta.env.BASE_URL}assets/characters/`;
const DEPTH = 2.1;
/** Metres to one whole stride, left and right. */
const STRIDE = 1.5;
const people = () => liveStreet.st.people;
const POSES = ['', 'reach', 'kneel'] as const;
const files = () => SLOTS.flatMap((outfit) => POSES.flatMap((p) => ['colour', 'detail'].map((k) => `${FILES}choir${p && '-fight'}-${outfit}${p && `-${p}`}-${k}.webp`)));
const ease = (v: number) => v * v * (3 - 2 * v);

function Figures({ textures, shine }: { textures: Texture[] | null; shine: boolean }) {
  // Each asked for alone: the first is the file Choir.tsx already has, and asked for as a pair it would load again.
  const standing = useLoader(GLTFLoader, `${FILES}choir.glb`);
  const fighting = useLoader(GLTFLoader, `${FILES}choir-fight.glb`);
  const sky = useSkyReflection(shine);
  const made = useMemo(() => {
    const [bodies, others] = [figureBodies(standing.scene), figureBodies(fighting.scene)];
    const figures = SLOTS.map((outfit, i) => {
      const warp = { walk: { value: 0 }, reel: { value: 0 } };
      const lamp = { on: { value: 0 }, from: new Vector3() };
      const [near, reach, kneel] = POSES.map((pose, p) => {
        if (!textures) return soaked(null, null, { lamp, warp });
        const [colour, detail] = [0, 1].map((k) => textures[(i * POSES.length + p) * 2 + k]) as [Texture, Texture];
        colour.colorSpace = SRGBColorSpace;
        for (const t of [colour, detail]) Object.assign(t, { flipY: false, anisotropy: 4, needsUpdate: true });
        return soaked(colour, detail, { lamp, warp, ...(pose && { depth: [-0.6, 0.8] as const }) });
      });
      const figure = drownedFigure(bodies, outfit, near, near);
      const extra = { reach: figure.add(others.of(outfit, 'reach'), reach), kneel: figure.add(others.of(outfit, 'kneel'), kneel) };
      return { figure, extra, warp, lamp, materials: [near, reach, kneel], shown: { reel: 0, walk: 0, walked: 0, amount: 0, sunk: 0 } };
    });
    return { bodies, others, figures };
  }, [standing, fighting, textures]);
  useEffect(() => {
    for (const f of made.figures) for (const m of f.materials) Object.assign(m, { envMap: sky, envMapIntensity: 0.7, needsUpdate: true });
  }, [made, sky]);
  useEffect(() => () => {
    made.bodies.dispose();
    made.others.dispose();
    for (const f of made.figures) (f.figure.dispose(), f.materials.forEach((m) => m.dispose()));
  }, [made]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    SLOTS.forEach((outfit, i) => {
      const { figure, extra, warp, lamp, shown } = made.figures[i];
      const { group } = figure;
      const f = people().find((p) => p.outfit === outfit);
      if (!f) return void (group.visible = false);
      group.visible = f.doing !== 'away' && f.doing !== 'gone';
      if (!group.visible) return void Object.assign(shown, { reel: 0, amount: 0, sunk: 0, walked: f.walked });
      const pace = dt > 0 ? (f.walked - shown.walked) / dt : 0;
      shown.walked = f.walked;
      // A stride as long as it is quick, and none standing still.
      shown.amount += (Math.min(1, pace / 1.8) - shown.amount) * Math.min(1, dt * 8);
      const turn = (f.walked / STRIDE) * Math.PI * 2;
      warp.walk.value = Math.sin(turn) * shown.amount;
      shown.reel += ((f.doing === 'reeling' ? Math.min(1, f.left / STREET.reel + 0.35) : 0) - shown.reel) * Math.min(1, dt * (f.doing === 'reeling' ? 22 : 7));
      warp.reel.value = shown.reel;

      const kneeling = f.doing === 'down' || f.doing === 'freed' || (f.doing === 'getting' && f.left > STREET.up * 0.45);
      const reaching = f.doing === 'reaching' && f.left < STREET.reach.seconds - 0.1;
      figure.pose('stand');
      figure.show(kneeling ? extra.kneel : reaching ? extra.reach : null);
      extra.kneel.position.y = 0;
      let y = f.y - Math.abs(Math.cos(turn)) * 0.03 * shown.amount;
      if (f.doing === 'rising') y -= DEPTH * (f.left / STREET.rise) ** 1.6;
      if (f.doing === 'sinking') y -= DEPTH * (1 - f.left / STREET.rise) ** 1.6;
      // Down with a drop, and up again out of the crouch.
      if (f.doing === 'down') y += 0.4 * (1 - Math.min(1, (STREET.down - f.left) / 0.16)) * (f.light === 0 ? 1 : 0);
      if (f.doing === 'getting' && !kneeling) y -= 0.45 * ease(f.left / (STREET.up * 0.45));
      shown.sunk = f.doing === 'freed' ? shown.sunk + dt : 0;
      if (shown.sunk > 0.8) {
        const k = (shown.sunk - 0.8) / STREET.rise;
        y -= DEPTH * 0.7 * k ** 1.6;
        if (k >= 1) group.visible = false;
      }
      group.position.set(f.x, y, f.z);
      group.rotation.set(0, f.yaw + shown.reel * 0.55, 0);
      // The lantern's light gathers on the one it is freeing.
      lamp.on.value += ((f.doing === 'freed' ? 0.85 : f.light * 0.6) - lamp.on.value) * Math.min(1, dt * 6);
      lamp.from.set(body.x - f.x, 0.9, body.z - f.z).normalize();
      figure.run(clock.elapsedTime + i * 0.37);
      figure.fade(kneeling || reaching || f.doing === 'rising' || f.doing === 'sinking' ? 0.5 : 1);
    });
  });
  return (
    <>
      {made.figures.map((f, i) => (
        <primitive key={SLOTS[i]} object={f.figure.group} />
      ))}
    </>
  );
}

function Detailed() {
  return <Figures textures={useLoader(TextureLoader, useMemo(files, []))} shine />;
}

export const StreetChoir = ({ quality }: { quality: Quality }) => (quality === 'low' ? <Figures textures={null} shine={false} /> : <Detailed />);
