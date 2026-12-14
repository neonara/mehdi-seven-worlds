import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { fx } from './director/live';
import { BOUNDS } from './level01.config';
import { LANTERN_GLOWS, lightsOn, type LightSource } from './props';
import { useGame } from './story/store';
import { ROOFS, underRoof } from './structures';
import {
  haloFragment,
  haloVertex,
  mistFragment,
  mistVertex,
  rainFragment,
  rainVertex,
  splashFragment,
  splashVertex,
} from './weatherShaders';

/** A quad repeated once per entry, with four numbers of per-instance data. */
function quads(data: number[][]) {
  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('uv', plane.getAttribute('uv'));
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(data.flat()), 4));
  geometry.instanceCount = data.length;
  return geometry;
}

function randoms(start: number) {
  let seed = start;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const roofUniforms = () => ({
  uRoof: { value: ROOFS.map((r) => new Vector4(r.x, r.z, r.halfWidth, r.halfDepth)) },
  uRoofShape: { value: ROOFS.map((r) => new Vector4(Math.cos(r.rotation), Math.sin(r.rotation), r.eave, r.rise)) },
});

interface LayerProps {
  data: number[][];
  vertexShader: string;
  fragmentShader: string;
  additive?: boolean;
  order: number;
  /** Lamps that light the particles. */
  sources: LightSource[];
  /** Runs every frame on the layer's instance data, for something that changes one instance. */
  tune?: (seed: Float32Array) => boolean;
}

function Layer({ data, vertexShader, fragmentShader, additive, order, sources, tune }: LayerProps) {
  const geometry = useMemo(() => quads(data), [data]);
  const material = useMemo(() => {
    const lamps = sources.map((l) => new Vector3(l.x, l.y, l.z));
    return new ShaderMaterial({
      vertexShader,
      fragmentShader,
      defines: { ROOFS: ROOFS.length, LAMPS: lamps.length },
      uniforms: { uTime: { value: 0 }, uLamps: { value: lamps }, ...roofUniforms() },
      transparent: true,
      depthWrite: false,
      ...(additive && { blending: AdditiveBlending }),
    });
  }, [vertexShader, fragmentShader, additive, sources]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, delta) => {
    material.uniforms.uTime.value += Math.min(delta, 0.25);
    const seed = geometry.getAttribute('seed') as InstancedBufferAttribute;
    if (tune?.(seed.array as Float32Array)) seed.needsUpdate = true;
  });
  // Instances are placed in the shader, so three.js cannot cull them by bounds.
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={order} />;
}

export function VillageWeather({ rain, splashes, mist }: { rain: number; splashes: number; mist: number }) {
  const rainData = useMemo(() => {
    const r = randoms(31);
    return Array.from({ length: rain }, () => [r(), r(), r(), r()]);
  }, [rain]);
  const splashData = useMemo(() => {
    const r = randoms(47);
    return Array.from({ length: splashes }, () => [r(), r(), r(), r()]);
  }, [splashes]);
  const mistData = useMemo(() => {
    const r = randoms(59);
    const banks: number[][] = [];
    while (banks.length < mist) {
      const x = BOUNDS.minX + r() * (BOUNDS.maxX - BOUNDS.minX);
      const z = BOUNDS.minZ + r() * (BOUNDS.maxZ - BOUNDS.minZ);
      if (!underRoof(x, 1, z)) banks.push([x, z, r() * 20, 6 + r() * 6]);
    }
    return banks;
  }, [mist]);
  const power = useGame((s) => s.story.generatorOn);
  const sources = useMemo(() => lightsOn(power), [power]);
  const haloData = useMemo(
    () => [
      ...sources.map((l) => [l.x, l.y, l.z, l.intensity > 20 ? 3.2 : 2]),
      ...LANTERN_GLOWS.map((l) => [l.x, l.y, l.z, 0.9]),
    ],
    [sources],
  );

  // A lamp that stutters loses its halo with its light: the halo's size is scaled to nothing and back.
  const stuttered = useRef(false);
  const tuneHalos = (seed: Float32Array) => {
    const active = fx.lamps.size > 0;
    if (!active && !stuttered.current) return false;
    stuttered.current = active;
    sources.forEach((l, i) => {
      seed[i * 4 + 3] = haloData[i][3] * (fx.lamps.get(l.id) ?? 1);
    });
    return true;
  };

  return (
    <>
      {mist > 0 && <Layer sources={sources} key={`mist-${mist}`} order={1} data={mistData} vertexShader={mistVertex} fragmentShader={mistFragment} />}
      {splashes > 0 && (
        <Layer sources={sources} key={`splash-${splashes}`} order={2} data={splashData} vertexShader={splashVertex} fragmentShader={splashFragment} />
      )}
      <Layer sources={sources} key={`rain-${rain}`} order={3} data={rainData} vertexShader={rainVertex} fragmentShader={rainFragment} />
      <Layer sources={sources} order={4} data={haloData} vertexShader={haloVertex} fragmentShader={haloFragment} additive tune={tuneHalos} />
    </>
  );
}
