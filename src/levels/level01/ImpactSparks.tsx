/** Draws the sparks a blow throws (see impactSparks.ts). It decides nothing. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DynamicDrawUsage, Points, PointsMaterial } from 'three';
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
/** What a spark is made of: 0 metal (warm), 1 dust off stone, 2 a bug's ichor, 3 wood splinters, 4 glass. */
export const TINT = { metal: 0, dust: 1, ichor: 2, wood: 3, glass: 4 } as const;
const COLOURS: readonly (readonly [number, number, number])[] = [WARM, [0.6, 0.57, 0.5], [0.4, 0.85, 0.18], [0.68, 0.46, 0.22], [0.75, 0.92, 1]];
/** Everything but metal is drawn as solid flecks, not light: a glow adds nothing to a lit cobble, a fleck shows. */
const SOFT_SIZE = 0.085;

export default function ImpactSparks() {
  const sparks = useMemo(() => newSparks(), []);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const glowing = useRef<Points>(null);
  const flecks = useRef<Points>(null);
  const { geometries, materials, colour, index } = useMemo(() => {
    const position = new BufferAttribute(sparks.pos, 3);
    position.setUsage(DynamicDrawUsage);
    // r, g, b and alpha per spark.
    const colour = new BufferAttribute(new Float32Array(SPARKS.pool * 4), 4);
    colour.setUsage(DynamicDrawUsage);
    // Metal sparks and the rest are drawn separately (light, and solid), each from its own list of indices.
    const index = [0, 1].map(() => {
      const a = new BufferAttribute(new Uint16Array(SPARKS.pool), 1);
      a.setUsage(DynamicDrawUsage);
      return a;
    });
    const geometries = index.map((list) => {
      const g = new BufferGeometry();
      g.setAttribute('position', position);
      g.setAttribute('color', colour);
      g.setIndex(list);
      g.setDrawRange(0, 0);
      return g;
    });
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
    const map = new CanvasTexture(dot);
    const common = { map, sizeAttenuation: true, vertexColors: true, depthWrite: false, transparent: true, fog: false } as const;
    const materials = [
      new PointsMaterial({ ...common, size: SPARKS.size, blending: AdditiveBlending }),
      new PointsMaterial({ ...common, size: SOFT_SIZE }),
    ];
    return { geometries, materials, colour, index };
  }, [sparks]);

  useEffect(
    () => () => {
      geometries.forEach((g) => g.dispose());
      materials[0].map?.dispose();
      materials.forEach((m) => m.dispose());
    },
    [geometries, materials],
  );

  useEffect(
    () =>
      combatEvents.on((event) => {
        if (event.kind === 'bullet') {
          // On the Watcher it is the blow event that shows (the flinch). Anything else throws a few sparks.
          if (event.on === 'watcher') return;
          const from = { x: body.x - event.x, z: body.z - event.z };
          const length = Math.hypot(from.x, from.z) || 1;
          const at = { x: event.x, y: event.y, z: event.z };
          const toward = { x: from.x / length, z: from.z / length };
          if (event.on === 'bug') burst(sparks, 'heavy', at, toward, still.matches, Math.random, TINT.ichor);
          else if (event.on === 'prop') burst(sparks, 'heavy', at, toward, still.matches, Math.random, TINT.wood);
          else {
            // Stone and ground: a few bright chips and a puff of dust.
            burst(sparks, 'flinch', at, toward, still.matches);
            burst(sparks, 'heavy', at, toward, still.matches, Math.random, TINT.dust);
          }
          window.__sparks && (window.__sparks.bursts += 1);
          return;
        }
        if (event.kind === 'blast') {
          const away = Math.hypot(body.x - event.x, body.z - event.z) || 1;
          burst(sparks, 'finish', { x: event.x, y: Math.max(0.4, event.y), z: event.z }, { x: (body.x - event.x) / away, z: (body.z - event.z) / away }, still.matches);
          window.__sparks && (window.__sparks.bursts += 1);
          return;
        }
        if (event.kind === 'broke') {
          const at = { x: event.x, y: Math.max(0.3, event.y), z: event.z };
          const from = { x: body.x - at.x, z: body.z - at.z };
          const length = Math.hypot(from.x, from.z) || 1;
          const toward = { x: from.x / length, z: from.z / length };
          burst(sparks, 'break', at, toward, still.matches, Math.random, event.what === 'glass' ? TINT.glass : TINT.wood);
          window.__sparks && (window.__sparks.bursts += 1);
          return;
        }
        if (event.kind === 'bug') {
          // A bug that is struck or dies splashes: the bigger for a death.
          if (event.what !== 'hurt' && event.what !== 'died') return;
          const at = { x: event.x, y: event.bug === 'shellback' ? 0.6 : 0.2, z: event.z };
          const from = { x: body.x - at.x, z: body.z - at.z };
          const length = Math.hypot(from.x, from.z) || 1;
          burst(sparks, event.what === 'died' ? 'finish' : 'heavy', at, { x: from.x / length, z: from.z / length }, still.matches, Math.random, TINT.ichor);
          window.__sparks && (window.__sparks.bursts += 1);
          return;
        }
        if (event.kind === 'staff') {
          // Empty cloth gives dust; a blow that does nothing rings like metal.
          const from = { x: body.x - event.x, z: body.z - event.z };
          const length = Math.hypot(from.x, from.z) || 1;
          const kind: SparkKind = event.what === 'died' ? 'finish' : event.heavy ? 'heavy' : 'light';
          burst(sparks, kind, event, { x: from.x / length, z: from.z / length }, still.matches, Math.random, event.what === 'glance' ? TINT.metal : TINT.dust);
          window.__sparks && (window.__sparks.bursts += 1);
          return;
        }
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
    if (useApp.getState().phase !== 'playing' || sparks.live === 0) {
      if (geometries[0].drawRange.count || geometries[1].drawRange.count) geometries.forEach((g) => g.setDrawRange(0, 0));
      return;
    }
    stepSparks(sparks, Math.min(delta, MAX_FRAME));
    const lists = [index[0].array as Uint16Array, index[1].array as Uint16Array];
    const counts = [0, 0];
    for (let i = 0; i < SPARKS.pool; i++) {
      if (sparks.left[i] <= 0) continue;
      // Fades out as it nears the eye, so that none ever fills the view.
      const { near, far } = SPARKS.fade;
      const d = Math.hypot(sparks.pos[i * 3] - camera.position.x, sparks.pos[i * 3 + 1] - camera.position.y, sparks.pos[i * 3 + 2] - camera.position.z);
      const g = glow(sparks, i) * Math.max(0, Math.min(1, (d - near) / (far - near)));
      const c = COLOURS[sparks.tint[i]] ?? WARM;
      const soft = sparks.tint[i] === 0 ? 0 : 1;
      // Metal cools from white to orange to dark; the rest keep their colour and thin out.
      if (soft === 0) colour.setXYZW(i, c[0] * g, c[1] * g * g, c[2] * g * g * g, 1);
      else colour.setXYZW(i, c[0], c[1], c[2], Math.min(1, g * 1.8));
      lists[soft][counts[soft]++] = i;
    }
    geometries.forEach((g, k) => {
      g.setDrawRange(0, counts[k]);
      index[k].needsUpdate = true;
    });
    colour.needsUpdate = true;
    geometries[0].getAttribute('position').needsUpdate = true;
  });

  return (
    <>
      <points ref={glowing} geometry={geometries[0]} material={materials[0]} frustumCulled={false} renderOrder={5} />
      <points ref={flecks} geometry={geometries[1]} material={materials[1]} frustumCulled={false} renderOrder={6} />
    </>
  );
}
