/** Draws the staff from live.ts and moves their limbs. Orderlies and the Matron are original geometry made here in code. */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, Group, Mesh, MeshStandardMaterial, type Material } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useApp } from '../../core/appStore';
import { makeRig, pose, type Rig } from '../level01/bugRig';
import { combatEvents } from '../level01/combatEvents';
import { Forms } from './forms';
import { live } from './live';
import { MATRON, ORDERLIES, ORDERLY, SUTURES } from './ward.config';

const CLOTH = '#4e5650', SHADE = '#353d38', HOLLOW = '#020303', LEATHER = '#241a14';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const pivot = (y: number, x: number, mesh: Mesh) => { const g = new Group(); g.position.set(x, y, 0); g.add(mesh); return g; };

interface Body { root: Group; torso: Group; arms: [Group, Group]; fore: [Group, Group]; legs: [Group, Group]; head: Group; material: MeshStandardMaterial; flash: number; gait: number; last: { x: number; z: number } }

function orderlyForms() {
  // A buttoned tunic standing up with nobody in it: dark inside the collar and the cuffs.
  const torso = new Forms().turned(CLOTH, [[0.33, -0.66], [0.29, -0.34], [0.245, -0.02], [0.27, 0.2], [0.29, 0.36], [0.25, 0.47], [0.15, 0.55], [0.115, 0.61], [0.125, 0.66]], 0.1, 8, 48, 0.72)
    .tube(HOLLOW, 0, 0.6, 0, 0.1, 0.03).turned(LEATHER, [[0.262, -0.04], [0.268, 0], [0.262, 0.04]], 0, 0, 40, 0.74)
    // The placket, a breast pocket, and an armband with nothing on it.
    .box(SHADE, 0.045, 0.16, -0.2, 0.05, 0.62, 0.012, [0.03, 0, 0]).box(SHADE, -0.13, 0.24, -0.19, 0.1, 0.11, 0.012, [0.03, 0.3, 0]);
  for (let i = 0; i < 5; i++) torso.ball('#8b8a78', 0.045, -0.08 + i * 0.13, -0.209, 0.009);
  // The cap floats where a head would be.
  const head = new Forms().tube(SHADE, 0, 0.29, 0, 0.13, 0.1, undefined, 0.15, 18).tube(CLOTH, 0, 0.35, 0, 0.155, 0.03, undefined, 0.15, 18).box(LEATHER, 0, 0.245, -0.13, 0.18, 0.015, 0.1);
  const upper = new Forms().turned(CLOTH, [[0.07, -0.35], [0.082, -0.2], [0.098, -0.03], [0.07, 0.07], [0.01, 0.1]], 0.12, 5, 20);
  const lower = new Forms().turned(CLOTH, [[0.088, -0.33], [0.078, -0.2], [0.072, 0.02]], 0.12, 5, 20).tube(HOLLOW, 0, -0.332, 0, 0.066, 0.01).tube(LEATHER, 0, -0.42, 0, 0.02, 0.26);
  const leg = new Forms().turned(SHADE, [[0.105, -0.82], [0.085, -0.5], [0.1, -0.2], [0.125, 0.04]], 0.12, 5, 20).box(LEATHER, 0, -0.84, -0.05, 0.12, 0.09, 0.28);
  return { torso: torso.build(), head: head.build(), upper: upper.build(), lower: lower.build(), leg: leg.build() };
}
function matronForms() {
  const DRESS = '#1b2120', APRON = '#59605a', SKIN = '#77756a', WRAP = '#8b8878';
  const torso = new Forms().turned(DRESS, [[0.62, -1.5], [0.5, -1.1], [0.36, -0.5], [0.22, 0], [0.28, 0.35], [0.26, 0.5], [0.1, 0.62], [0.075, 0.82]], 0.13, 11, 64, 0.8)
    .box(APRON, 0, -0.62, -0.31, 0.5, 1.15, 0.02, [-0.17, 0, 0]).box(APRON, 0, 0.24, -0.235, 0.32, 0.5, 0.02, [0.03, 0, 0]).ring(APRON, 0, 0, 0, 0.23, 0.03, [Math.PI / 2, 0, 0]);
  // Keys, scissors and a stopped watch hang from her belt.
  torso.ring('#b9a05a', 0.24, -0.12, -0.1, 0.05, 0.008).tube('#b9a05a', 0.24, -0.24, -0.1, 0.01, 0.16).tube('#a7adaa', -0.24, -0.2, -0.12, 0.012, 0.26);
  // A bandage where her eyes would be, and large ears bared to listen.
  const head = new Forms().add(new Forms().turned(SKIN, [[0.02, -0.17], [0.075, -0.13], [0.115, 0], [0.12, 0.09], [0.08, 0.19], [0.01, 0.225]], 0, 0, 26).build(), SKIN)
    .ring(WRAP, 0, 0.045, 0, 0.115, 0.032, [Math.PI / 2, 0, 0]).ring(WRAP, 0, 0.02, 0, 0.117, 0.018, [Math.PI / 2 + 0.12, 0, 0]);
  for (const s of [-1, 1]) head.ring(SKIN, s * 0.135, 0.03, 0.01, 0.045, 0.014, [0, Math.PI / 2, 0]);
  head.box('#2a1210', 0, -0.085, -0.098, 0.075, 0.012, 0.02).tube(APRON, 0, 0.23, 0.03, 0.13, 0.08, [0.2, 0, 0], 0.17, 20).box(APRON, 0, 0.02, 0.15, 0.3, 0.5, 0.02, [-0.12, 0, 0]);
  const upper = new Forms().tube(DRESS, 0, -0.26, 0, 0.055, 0.56, undefined, 0.085, 12);
  const lower = new Forms().tube(SKIN, 0, -0.32, 0, 0.028, 0.64, undefined, 0.04, 10).ring(WRAP, 0, -0.03, 0, 0.05, 0.018, [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 4; k++) lower.tube(SKIN, -0.036 + k * 0.024, -0.78, -0.015, 0.005, 0.3, [0.12, 0, (k - 1.5) * -0.07], 0.01, 6);
  return { torso: torso.build(), head: head.build(), upper: upper.build(), lower: lower.build(), leg: new Forms().tube(DRESS, 0, -0.5, 0, 0.05, 0.1).build() };
}

type Set3 = ReturnType<typeof orderlyForms>;
function assemble(g: Set3, hip: number, shoulder: number, wide: number, elbow: number, neck: number): Body {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide });
  const mesh = (geometry: Set3['torso']) => new Mesh(geometry, material);
  const root = new Group();
  const torso = new Group();
  torso.position.y = hip;
  torso.add(mesh(g.torso));
  const head = pivot(neck, 0, mesh(g.head));
  torso.add(head);
  const fore = [0, 1].map(() => pivot(-elbow, 0, mesh(g.lower))) as [Group, Group];
  const arms = [-1, 1].map((s, i) => { const a = pivot(shoulder, s * wide, mesh(g.upper)); a.add(fore[i]); torso.add(a); return a; }) as [Group, Group];
  const legs = [-1, 1].map((s) => { const l = pivot(hip - 0.05, s * 0.12, mesh(g.leg)); root.add(l); return l; }) as [Group, Group];
  root.add(torso);
  root.visible = false;
  return { root, torso, arms, fore, legs, head, material, flash: 0, gait: 0, last: { x: 0, z: 0 } };
}
/** How far it has walked since it was last drawn turns its legs; standing, it is still. */
function stride(b: Body, at: { x: number; z: number }, length: number, dt: number) {
  const moved = Math.min(0.5, Math.hypot(at.x - b.last.x, at.z - b.last.z));
  b.last = { x: at.x, z: at.z };
  b.gait += (moved / length) * Math.PI;
  return dt > 0 ? clamp(moved / dt / 1.2) : 0;
}
const toward = (from: number, to: number, dt: number, rate = 12) => from + (to - from) * Math.min(1, dt * rate);

export function Staff() {
  const root = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const crawler = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}assets/enemies/crawler.glb`);
  const forms = useMemo(() => ({ o: orderlyForms(), m: matronForms() }), []);
  const orderlies = useMemo(() => new Map(ORDERLIES.map((o) => [o.id, assemble(forms.o, 0.92, 0.42, 0.31, 0.32, 0.6)])), [forms]);
  const matron = useMemo(() => assemble(forms.m, 1.5, 0.46, 0.3, 0.52, 0.93), [forms]);
  const sutures = useMemo(() => new Map(SUTURES.map((s) => {
    const group = new Group();
    const model = clone(crawler.scene);
    const materials: MeshStandardMaterial[] = [];
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const pale = (m: Material) => {
        const c = (m as MeshStandardMaterial).clone();
        // Bandage and bone: World 1's crawler, gone white under the beds.
        c.color.lerp(new Color('#8f8a78'), 0.72);
        c.roughness = 0.9;
        materials.push(c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(pale) : pale(o.material);
    });
    group.add(model);
    return [s.id, { group, rig: makeRig('crawler', model) as Rig, materials, last: { x: s.x, z: s.z }, speed: 0 }] as [string, { group: Group; rig: Rig; materials: MeshStandardMaterial[]; last: { x: number; z: number }; speed: number }];
  })), [crawler]);

  useEffect(() => {
    const at = root.current!;
    for (const b of [...orderlies.values(), matron]) at.add(b.root);
    for (const s of sutures.values()) at.add(s.group);
    const off = combatEvents.on((e) => {
      if (e.kind !== 'staff' || e.what === 'glance') return;
      if (e.who === 'matron') return void (matron.flash = 1);
      const near = live.orderlies.find((o) => o.x === e.x && o.z === e.z);
      const b = near && orderlies.get(near.id);
      if (b) b.flash = 1;
    });
    return () => {
      off();
      at.clear();
      for (const b of [...orderlies.values(), matron]) b.material.dispose();
      for (const s of sutures.values()) s.materials.forEach((m) => m.dispose());
      for (const g of [...Object.values(forms.o), ...Object.values(forms.m)]) g.dispose();
    };
  }, [orderlies, matron, sutures, forms]);

  useFrame(({ clock, camera }, delta) => {
    const dt = useApp.getState().phase === 'playing' ? Math.min(delta, 0.1) : 0;
    const t = clock.elapsedTime;
    const lit = (b: Body) => {
      b.flash = Math.max(0, b.flash - dt * 6);
      b.material.emissive.setRGB(0.55, 0.45, 0.32).multiplyScalar(b.flash);
    };
    for (const [id, b] of orderlies) {
      const o = live.orderlies.find((x) => x.id === id);
      b.root.visible = !!o && Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < 34;
      if (!o) continue;
      const pace = stride(b, o, 0.75, dt);
      b.root.position.set(o.x, 0, o.z);
      b.root.rotation.y = o.yaw;
      lit(b);
      const dead = o.state === 'dead' ? smooth(clamp(o.t / 0.7)) : 0;
      if (o.state === 'dead' && dt) live.orderlies = live.orderlies.map((x) => (x.id === id && x.t < 3 ? { ...x, t: x.t + dt } : x));
      const raise = o.state === 'windup' ? smooth(clamp(o.t / ORDERLY.windup)) : o.state === 'strike' ? 1 - clamp(o.t / ORDERLY.strike) * 1.5 : 0;
      const hunting = o.state === 'chase' ? 1 : 0;
      const swing = Math.sin(b.gait) * pace;
      // Falling, it empties: the cloth folds down on itself.
      b.root.scale.set(1 + dead * 0.35, 1 - dead * 0.9, 1 + dead * 0.35);
      b.legs[0].rotation.x = swing * 0.6;
      b.legs[1].rotation.x = -swing * 0.6;
      b.torso.position.y = 0.92 + Math.abs(Math.cos(b.gait)) * 0.03 * pace;
      b.torso.rotation.set(toward(b.torso.rotation.x, o.state === 'stagger' ? 0.45 : -0.12 * hunting - 0.3 * (o.state === 'strike' ? 1 : 0), dt), 0, Math.sin(t * 1.1 + b.gait) * 0.02);
      b.arms[0].rotation.x = toward(b.arms[0].rotation.x, hunting ? 1.25 : -swing * 0.5, dt);
      b.arms[1].rotation.x = toward(b.arms[1].rotation.x, raise ? raise * 2.7 : hunting ? 1.1 : swing * 0.5, dt, raise ? 30 : 12);
      b.fore[0].rotation.x = b.fore[1].rotation.x = 0.25 + hunting * 0.3;
      b.head.rotation.set(0, o.state === 'search' ? Math.sin(o.t * 1.6) * 0.8 : 0, Math.sin(t * 0.7) * 0.06);
      b.head.position.y = 0.6 + Math.sin(t * 1.4 + b.gait) * 0.012;
    }
    // The Matron, or the figure that is seen once at the corridor's end.
    const m = live.matron;
    const b = matron;
    b.root.visible = !!m || live.glimpse > 0;
    if (!m && live.glimpse > 0) {
      const k = 1 - live.glimpse / 4;
      b.root.position.set(-2 + 4 * k, 0, -6.6);
      b.root.rotation.y = -Math.PI / 2;
      b.head.rotation.y = 1.5 * smooth(clamp((k - 0.35) * 4)) * (1 - smooth(clamp((k - 0.75) * 5)));
      b.root.scale.setScalar(1);
    } else if (m) {
      const pace = stride(b, m, 1.1, dt);
      b.root.position.set(m.x, 0, m.z);
      b.root.rotation.y = m.yaw;
      lit(b);
      const dead = m.state === 'dead' ? smooth(clamp(m.t / 1.6)) : 0;
      if (m.state === 'dead' && dt && m.t < 3) live.matron = { ...m, t: m.t + dt };
      const down = m.state === 'open' ? smooth(clamp(m.t / 0.4)) * (1 - smooth(clamp((m.t - m.openFor + 0.5) / 0.5))) : 0;
      const raise = m.state === 'windup' ? smooth(clamp(m.t / MATRON.windup)) : m.state === 'strike' ? 1 - 1.4 * clamp(m.t / MATRON.strike) : 0;
      const cry = m.state === 'scream' ? smooth(clamp(m.t / MATRON.scream.windup)) : m.state === 'break' ? 0.7 : 0;
      const set = m.state === 'aim' ? smooth(clamp(m.t / MATRON.charge.aim)) : m.state === 'charge' ? 1 : 0;
      b.root.scale.set(1 + dead * 0.4, 1 - dead * 0.92, 1 + dead * 0.4);
      b.torso.position.y = 1.5 - down * 0.55;
      b.torso.rotation.x = toward(b.torso.rotation.x, down * -0.5 - set * 0.6 + cry * 0.35 + (m.state === 'stagger' ? 0.3 : -0.06), dt);
      b.torso.rotation.z = Math.sin(b.gait) * 0.05 * pace + (set && m.state === 'aim' ? Math.sin(t * 40) * 0.015 : 0);
      for (const i of [0, 1] as const) {
        const s = i ? 1 : -1;
        b.arms[i].rotation.x = toward(b.arms[i].rotation.x, raise * 2.6 + down * 1.9 + set * 1.4 + (m.state === 'hunt' ? 0.9 : 0.15) + Math.sin(b.gait + i * Math.PI) * 0.15 * pace, dt, raise ? 26 : 9);
        b.arms[i].rotation.z = toward(b.arms[i].rotation.z, s * (0.12 + cry * 1.2 + down * 0.3), dt);
        b.fore[i].rotation.x = toward(b.fore[i].rotation.x, 0.35 + down * 0.9, dt);
      }
      // Her head finds the sound before the rest of her does.
      b.head.rotation.set(cry * 0.5, m.state === 'listen' ? Math.sin(m.t * 1.9) * 0.9 : 0, m.state === 'listen' ? Math.sin(m.t * 1.1) * 0.35 : 0);
    }
    const r = ring.current!;
    r.visible = !!m?.ring;
    if (m?.ring) { r.position.set(m.ring.x, 0.9, m.ring.z); r.scale.set(Math.max(0.01, m.ring.r), 1, Math.max(0.01, m.ring.r)); }

    for (const [id, s] of sutures) {
      const x = live.sutures.find((l) => l.bug.id === id);
      s.group.visible = !!x;
      if (!x) continue;
      const moved = dt > 0 ? Math.hypot(x.bug.x - s.last.x, x.bug.z - s.last.z) / dt : 0;
      s.speed = toward(s.speed, Math.min(8, moved), dt, 10);
      s.last = { x: x.bug.x, z: x.bug.z };
      s.group.position.set(x.bug.x, 0, x.bug.z);
      s.group.rotation.y = x.bug.yaw;
      pose(s.rig, x.bug, s.speed, t, dt, false);
    }
  }, -0.9);

  return (
    <>
      <group ref={root} />
      {/* The scream, seen: a low wall of air crossing the floor. */}
      <mesh ref={ring} visible={false}>
        <cylinderGeometry args={[1, 1, 1.8, 56, 1, true]} />
        <meshBasicMaterial color="#b9d8cc" transparent opacity={0.22} depthWrite={false} side={DoubleSide} />
      </mesh>
    </>
  );
}
