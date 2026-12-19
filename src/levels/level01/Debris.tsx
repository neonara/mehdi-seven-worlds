/** Pieces thrown when something breaks: splinters, staves, glass. They tumble, land, and fade. Draws only. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MeshLambertMaterial, Object3D } from 'three';
import { useApp } from '../../core/appStore';
import { combatEvents } from './combatEvents';

const POOL = 160;
const LIFE = 2.6;
const GRAVITY = 9;

const PALETTE = {
  crate: ['#5a4430', '#6b523a', '#46341f'],
  barrel: ['#4d3a28', '#5e4731', '#2e2a28'],
  barricade: ['#4a3c2e', '#5d4a38', '#3a2e22'],
  glass: ['#9fc4c8', '#7fa7a4', '#c9e0dc'],
} as const;
const COUNT = { crate: 9, barrel: 10, barricade: 10, glass: 14 } as const;

interface Piece {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; rz: number;
  wx: number; wy: number; wz: number;
  sx: number; sy: number; sz: number;
  age: number;
}

export default function Debris() {
  const mesh = useRef<InstancedMesh>(null);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const pieces = useMemo<Piece[]>(() => Array.from({ length: POOL }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, sz: 0, age: LIFE })), []);
  const next = useRef(0);
  const dummy = useMemo(() => new Object3D(), []);
  const { geometry, material, colours } = useMemo(() => {
    const colours = new Float32Array(POOL * 3);
    return { geometry: new BoxGeometry(1, 1, 1), material: new MeshLambertMaterial({ transparent: true }), colours };
  }, []);

  useLayoutEffect(() => {
    mesh.current!.instanceColor = new InstancedBufferAttribute(colours, 3).setUsage(DynamicDrawUsage);
  }, [colours]);

  useEffect(() => {
    const c = new Color();
    return combatEvents.on((e) => {
      if (e.kind !== 'broke' || !mesh.current) return;
      const count = Math.round(COUNT[e.what] * (still.matches ? 0.4 : 1));
      for (let n = 0; n < count; n++) {
        const i = next.current;
        next.current = (i + 1) % POOL;
        const glass = e.what === 'glass';
        const size = glass ? 0.03 + Math.random() * 0.05 : 0.05 + Math.random() * 0.1;
        const a = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 2.2;
        pieces[i] = {
          x: e.x, y: e.y + Math.random() * 0.3, z: e.z,
          vx: Math.cos(a) * speed, vy: 1.5 + Math.random() * 2.5, vz: Math.sin(a) * speed,
          rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
          wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, wz: (Math.random() - 0.5) * 14,
          // Planks and staves are long, glass is a chip.
          sx: glass ? size : size * (2 + Math.random() * 3), sy: size * (glass ? 0.3 : 0.6), sz: size,
          age: 0,
        };
        const list = PALETTE[e.what];
        c.set(list[Math.floor(Math.random() * list.length)]);
        colours.set([c.r, c.g, c.b], i * 3);
      }
      mesh.current.instanceColor!.needsUpdate = true;
    });
  }, [pieces, colours, still]);

  useFrame((_, delta) => {
    if (!mesh.current || useApp.getState().phase !== 'playing') return;
    const dt = Math.min(delta, 0.05);
    pieces.forEach((p, i) => {
      if (p.age >= LIFE) {
        dummy.scale.setScalar(0);
      } else {
        p.age += dt;
        p.vy -= GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < p.sy) {
          p.y = p.sy;
          p.vy = Math.abs(p.vy) > 1 ? -p.vy * 0.3 : 0;
          p.vx *= 0.6;
          p.vz *= 0.6;
          p.wx *= 0.5; p.wy *= 0.5; p.wz *= 0.5;
        }
        p.rx += p.wx * dt;
        p.ry += p.wy * dt;
        p.rz += p.wz * dt;
        const fade = Math.min(1, (LIFE - p.age) / 0.5);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        dummy.scale.set(p.sx * fade, p.sy * fade, p.sz * fade);
      }
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, POOL]} frustumCulled={false} />;
}
