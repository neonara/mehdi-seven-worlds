/**
 * Spent brass thrown from the gun's ejection port. Each casing is a small brass cylinder that tumbles as it arcs out
 * to the right, falls, bounces once on the ground, rolls to a stop and then fades by shrinking. Drawn only; nothing
 * reads them. Left out for people who ask for less motion.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CylinderGeometry, InstancedMesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { combatEvents } from './combatEvents';

const POOL = 24;
const GRAVITY = 9;
/** Seconds a casing lives; it spends the last FADE of them shrinking away. */
const LIFE = 2.2;
const FADE = 0.4;
/** Length and radius in metres: roughly the real 9 mm and 5.56 mm cases, a little enlarged to read on a phone. */
const SIZE = {
  handgun: { length: 0.03, radius: 0.0072 },
  rifle: { length: 0.048, radius: 0.0072 },
} as const;
/** Where the port is, from the eye: forward, to the right, down. The gun is in the left hand, left of centre; its port faces the middle of the view. */
const PORT = { forward: 0.45, right: -0.24, down: 0.2 } as const;

export default function Casings() {
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const state = useMemo(
    () => ({
      pos: Array.from({ length: POOL }, () => new Vector3(0, -100, 0)),
      vel: Array.from({ length: POOL }, () => new Vector3()),
      spin: Array.from({ length: POOL }, () => new Vector3()),
      rot: Array.from({ length: POOL }, () => new Vector3()),
      left: new Float32Array(POOL),
      next: 0,
      camera: null as null | { position: Vector3; getWorldDirection: (v: Vector3) => Vector3 },
    }),
    [],
  );
  const mesh = useMemo(() => {
    // Unit-length cylinder along Y, a touch wider at the mouth; scaled per casing.
    const geometry = new CylinderGeometry(0.46, 0.5, 1, 10, 1);
    geometry.rotateZ(Math.PI / 2);
    // Brass, with a little glow of its own so it still reads in the dark and in the rain.
    const material = new MeshStandardMaterial({ color: '#d1a24a', metalness: 0.85, roughness: 0.32, emissive: '#6a4a14', emissiveIntensity: 0.55 });
    const m = new InstancedMesh(geometry, material, POOL);
    m.frustumCulled = false;
    m.count = POOL;
    const hidden = new Object3D();
    hidden.position.set(0, -100, 0);
    hidden.updateMatrix();
    for (let i = 0; i < POOL; i++) m.setMatrixAt(i, hidden.matrix);
    return m;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
    },
    [mesh],
  );
  const kind = useMemo(() => new Array<'handgun' | 'rifle'>(POOL).fill('handgun'), []);

  useEffect(
    () =>
      combatEvents.on((event) => {
        if (event.kind !== 'shot' || event.gun === 'bazooka' || still.matches || !state.camera) return;
        const cam = state.camera;
        const forward = cam.getWorldDirection(new Vector3());
        const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
        const i = state.next;
        state.next = (state.next + 1) % POOL;
        const from = cam.position.clone().addScaledVector(forward, PORT.forward).addScaledVector(right, PORT.right);
        from.y -= PORT.down;
        const out = 0.9 + Math.random() * 0.9;
        state.pos[i].copy(from);
        state.vel[i].set(
          right.x * out + (Math.random() - 0.5) * 0.4 + forward.x * 0.3,
          1.0 + Math.random() * 0.9,
          right.z * out + (Math.random() - 0.5) * 0.4 + forward.z * 0.3,
        );
        state.spin[i].set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
        state.rot[i].set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        state.left[i] = LIFE;
        kind[i] = event.gun;
      }),
    [state, still, kind],
  );

  const dummy = useMemo(() => new Object3D(), []);
  useFrame(({ camera }, delta) => {
    state.camera = camera;
    if (useApp.getState().phase !== 'playing') return;
    const dt = Math.min(delta, MAX_FRAME);
    let any = false;
    for (let i = 0; i < POOL; i++) {
      if (state.left[i] <= 0) continue;
      any = true;
      state.left[i] -= dt;
      const p = state.pos[i];
      const v = state.vel[i];
      if (state.left[i] <= 0) {
        p.set(0, -100, 0);
        dummy.position.copy(p);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const resting = p.y <= 0.0081 && Math.abs(v.y) < 0.3;
      if (!resting) {
        v.y -= GRAVITY * dt;
        p.addScaledVector(v, dt);
        if (p.y < 0.008 && v.y < 0) {
          p.y = 0.008;
          v.y *= -0.35;
          v.x *= 0.55;
          v.z *= 0.55;
          state.spin[i].multiplyScalar(0.4);
        }
        state.rot[i].addScaledVector(state.spin[i], dt);
      } else {
        // Rolling to a stop on the ground.
        v.x *= Math.max(0, 1 - 5 * dt);
        v.z *= Math.max(0, 1 - 5 * dt);
        p.x += v.x * dt;
        p.z += v.z * dt;
        state.spin[i].multiplyScalar(Math.max(0, 1 - 6 * dt));
        state.rot[i].addScaledVector(state.spin[i], dt);
      }
      const shrink = Math.min(1, state.left[i] / FADE);
      const size = SIZE[kind[i]];
      dummy.position.copy(p);
      dummy.rotation.set(state.rot[i].x, state.rot[i].y, state.rot[i].z);
      dummy.scale.set(size.length * shrink, size.radius * 2 * shrink, size.radius * 2 * shrink);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    if (any) mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={mesh} />;
}
