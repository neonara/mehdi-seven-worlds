/** Draws rockets in flight, their smoke, and the explosion. It decides nothing. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, NormalBlending, Sprite, SpriteMaterial, Vector3 } from 'three';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { body } from '../../player/body';
import { kick } from '../../player/kick';
import { magnification } from '../../player/scope';
import { combatEvents } from './combatEvents';
import { rockets } from './rockets';

const POOL = 48;
const SHOWN = 3;
const SMOKE_EVERY = 1;

interface Puff {
  sprite: Sprite;
  age: number;
  life: number;
  from: number;
  to: number;
  opacity: number;
  v: Vector3;
}

function dot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

export default function RocketsView() {
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const { root, shells, puffs, map } = useMemo(() => {
    const map = dot();
    const root = new Group();
    const olive = new MeshStandardMaterial({ color: '#4a4f2c', roughness: 0.6 });
    const shells = Array.from({ length: SHOWN }, () => {
      const shell = new Group();
      const tube = new Mesh(new CylinderGeometry(0.035, 0.02, 0.24, 10), olive);
      const nose = new Mesh(new ConeGeometry(0.035, 0.09, 10), olive);
      const flame = new Sprite(new SpriteMaterial({ map, color: '#ffb45a', blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
      flame.scale.setScalar(0.22);
      // Built along -Z, the way it flies.
      for (const m of [tube, nose]) m.rotation.x = -Math.PI / 2;
      nose.position.z = -0.165;
      flame.position.z = 0.16;
      shell.add(tube, nose, flame);
      shell.visible = false;
      root.add(shell);
      return shell;
    });
    const puffs: Puff[] = Array.from({ length: POOL }, () => {
      const sprite = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false }));
      sprite.visible = false;
      root.add(sprite);
      return { sprite, age: 1, life: 0, from: 0, to: 0, opacity: 0, v: new Vector3() };
    });
    return { root, shells, puffs, map };
  }, []);

  const puff = useMemo(() => {
    let next = 0;
    return (x: number, y: number, z: number, colour: string, glow: boolean, life: number, from: number, to: number, opacity: number, v?: Vector3) => {
      const p = puffs[next];
      next = (next + 1) % POOL;
      const m = p.sprite.material;
      m.color.set(colour);
      m.blending = glow ? AdditiveBlending : NormalBlending;
      m.fog = !glow;
      p.sprite.position.set(x, y, z);
      Object.assign(p, { age: 0, life, from, to, opacity });
      p.v.set(0, 0, 0);
      if (v) p.v.copy(v);
    };
  }, [puffs]);

  useEffect(
    () =>
      combatEvents.on((e) => {
        if (e.kind !== 'blast') return;
        const y = Math.max(0.5, e.y);
        // For people who ask for less motion: one soft glow, no burst and no jolt.
        const calm = still.matches;
        // High enough that the ground does not cut the glow off in a line.
        puff(e.x, Math.max(y, 2.1), e.z, '#ffe6b0', true, calm ? 0.35 : 0.16, calm ? 2.5 : 2, calm ? 3 : 4.2, calm ? 0.4 : 0.9);
        for (let i = 0; i < (calm ? 3 : 9); i++) {
          const a = Math.random() * Math.PI * 2;
          const v = new Vector3(Math.cos(a) * 2.4, 0.8 + Math.random() * 2, Math.sin(a) * 2.4).multiplyScalar(calm ? 0.2 : 1);
          puff(e.x + v.x * 0.12, Math.max(y, 0.9) + Math.random() * 0.5, e.z + v.z * 0.12, i % 2 ? '#ff7a26' : '#ffb347', true, 0.3 + Math.random() * 0.25, 0.7, 2.4, 0.8, v);
        }
        for (let i = 0; i < (calm ? 3 : 8); i++) {
          const a = Math.random() * Math.PI * 2;
          puff(e.x, y + 0.2, e.z, '#2b2927', false, 1.4 + Math.random() * 0.8, 1, 3.6, 0.5, new Vector3(Math.cos(a) * 0.8, 0.7 + Math.random() * 0.6, Math.sin(a) * 0.8));
        }
        if (!calm && Math.hypot(e.x - body.x, e.z - body.z) < 12) kick.landed('finish');
      }),
    [puff, still],
  );

  useEffect(
    () => () => {
      rockets.length = 0;
      map.dispose();
      root.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
        if (o instanceof Mesh || o instanceof Sprite) o.material.dispose();
      });
    },
    [root, map],
  );

  const ahead = useMemo(() => new Vector3(), []);
  useFrame((_, delta) => {
    if (useApp.getState().phase !== 'playing') return;
    const dt = Math.min(delta, MAX_FRAME);
    shells.forEach((shell, i) => {
      const r = rockets[i];
      shell.visible = !!r;
      if (!r) return;
      shell.position.set(r.at.x, r.at.y, r.at.z);
      // A Group looks along +Z, and the rocket is built along -Z.
      shell.lookAt(ahead.set(r.at.x - r.direction.x, r.at.y - r.direction.y, r.at.z - r.direction.z));
      // A puff a metre, however fast it flies; none so close to the eye that it hides where the rocket is going.
      for (; r.trail >= SMOKE_EVERY; r.trail -= SMOKE_EVERY) {
        const back = 0.4 + r.trail - SMOKE_EVERY;
        const at = { x: r.at.x - r.direction.x * back, z: r.at.z - r.direction.z * back };
        if (Math.hypot(at.x - body.x, at.z - body.z) < 1.5 * magnification()) continue;
        puff(at.x, r.at.y - r.direction.y * back, at.z, '#8d8a84', false, 0.7, 0.12, 0.6, 0.35);
      }
    });
    for (const p of puffs) {
      p.age += dt;
      const t = p.life > 0 ? p.age / p.life : 1;
      p.sprite.visible = t < 1;
      if (t >= 1) continue;
      p.sprite.position.addScaledVector(p.v, dt);
      p.sprite.scale.setScalar(p.from + (p.to - p.from) * Math.sqrt(t));
      p.sprite.material.opacity = p.opacity * (1 - t);
    }
  });

  return <primitive object={root} />;
}
