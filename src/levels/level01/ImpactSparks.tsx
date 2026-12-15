/** Draws the sparks a blow throws (see impactSparks.ts). It decides nothing. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Points, PointsMaterial } from 'three';
import { useApp } from '../../core/appStore';
import { MAX_FRAME } from '../../core/clock';
import { SPARKS } from '../../core/combat/config';
import { body } from '../../player/body';
import { combatEvents } from './combatEvents';
import { burst, glow, newSparks, stepSparks, type SparkKind } from './impactSparks';
import { watcherBody } from './watcher/encounter';

/** About the Watcher's chest, and a little way towards you so the burst is not inside it. */
const CHEST = 1.25;
const OUT = 0.35;
/** A warm, pale white: it should read as metal meeting something, not as fire. */
const WARM = [1, 0.82, 0.55] as const;

export default function ImpactSparks() {
  const sparks = useMemo(() => newSparks(), []);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const points = useRef<Points>(null);
  const { geometry, material } = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(sparks.pos, 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(SPARKS.pool * 3), 3));
    // A soft round dot: points are squares otherwise.
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const ctx = dot.getContext('2d')!;
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
    const material = new PointsMaterial({
      map: new CanvasTexture(dot),
      size: SPARKS.size,
      sizeAttenuation: true,
      vertexColors: true,
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
    });
    return { geometry, material };
  }, [sparks]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useEffect(
    () =>
      combatEvents.on((event) => {
        if (event.kind !== 'blow') return;
        const { blow } = event;
        const kind: SparkKind = blow.kind === 'stagger' ? (blow.heavy ? 'heavy' : 'light') : blow.kind;
        const dx = body.x - watcherBody.x;
        const dz = body.z - watcherBody.z;
        const length = Math.hypot(dx, dz) || 1;
        const toward = { x: dx / length, z: dz / length };
        burst(
          sparks,
          kind,
          { x: watcherBody.x + toward.x * OUT, y: CHEST, z: watcherBody.z + toward.z * OUT },
          toward,
          still.matches,
        );
        window.__sparks && (window.__sparks.bursts += 1);
      }),
    [sparks, still],
  );

  useEffect(() => {
    if (!new URLSearchParams(location.search).has('debug')) return;
    window.__sparks = { bursts: 0, live: () => sparks.live };
    return () => {
      delete window.__sparks;
    };
  }, [sparks]);

  useFrame(({ camera }, delta) => {
    if (useApp.getState().phase !== 'playing' || sparks.live === 0) return;
    stepSparks(sparks, Math.min(delta, MAX_FRAME));
    const color = geometry.getAttribute('color') as BufferAttribute;
    for (let i = 0; i < SPARKS.pool; i++) {
      // Fades out as it nears the eye, so that none ever fills the view.
      const { near, far } = SPARKS.fade;
      const d = Math.hypot(sparks.pos[i * 3] - camera.position.x, sparks.pos[i * 3 + 1] - camera.position.y, sparks.pos[i * 3 + 2] - camera.position.z);
      const g = glow(sparks, i) * Math.max(0, Math.min(1, (d - near) / (far - near)));
      color.setXYZ(i, WARM[0] * g, WARM[1] * g * g, WARM[2] * g * g * g);
    }
    color.needsUpdate = true;
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}
