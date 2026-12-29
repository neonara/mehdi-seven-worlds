import { useLoader } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type BufferAttribute,
  type Material,
  MeshStandardMaterial,
  RepeatWrapping,
  TextureLoader,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../core/quality';
import { useBroken } from './breakables';
import { dressing, MUD, VARIANTS, type Dressing, type DressingKind } from './dressing';
import { TILE_METRES } from './villageGeometry';
import { useVillageMaterials } from './villageMaterials';
import { noiseTexture, weather } from './weathering';

const RUST_URLS = ['albedo', 'normal', 'arm'].map((map) => `${import.meta.env.BASE_URL}assets/textures/T_Rust_${map}.webp`);

function randoms(start: number) {
  let seed = start;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

type Patch = readonly [u0: number, v0: number, u1: number, v1: number];
/** Single stones, boards and slates picked out of the village's own textures, one per variant. */
const PATCHES: Record<'stone' | 'plank' | 'slate', readonly Patch[]> = {
  stone: [[0.38, 0.49, 0.72, 0.62], [0.17, 0.34, 0.44, 0.44], [0.23, 0.68, 0.44, 0.77], [0.58, 0.78, 0.77, 0.91]],
  plank: [[0.05, 0.853, 0.6, 0.876], [0.3, 0.6, 0.95, 0.645], [0.1, 0.3, 0.7, 0.335], [0.35, 0.09, 0.95, 0.125]],
  slate: [[0.1, 0.3, 0.14, 0.33], [0.4, 0.55, 0.44, 0.58], [0.72, 0.2, 0.76, 0.23], [0.25, 0.7, 0.29, 0.73]],
};

/** A unit box showing one patch of a texture on every face, its corners knocked about by `rough`. */
function block(patch: Patch, rough: number, seed: number) {
  const r = randoms(seed);
  const box = new BoxGeometry(1, 1, 1);
  const position = box.getAttribute('position') as BufferAttribute;
  const uv = box.getAttribute('uv') as BufferAttribute;
  const moved = new Map<string, number[]>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.sign(v)).join();
    if (!moved.has(key)) moved.set(key, [r(), r(), r()].map((v) => 1 - v * rough));
    const m = moved.get(key)!;
    position.setXYZ(i, position.getX(i) * m[0], position.getY(i) * m[1], position.getZ(i) * m[2]);
    uv.setXY(i, patch[0] + uv.getX(i) * (patch[2] - patch[0]), patch[1] + uv.getY(i) * (patch[3] - patch[1]));
  }
  const flat = box.toNonIndexed();
  flat.computeVertexNormals();
  box.dispose();
  return flat;
}

/** A spoked cart wheel, one metre across, facing +Z. */
function wheel() {
  const spokes = Array.from({ length: 5 }, (_, i) => new BoxGeometry(0.92, 0.045, 0.04).rotateZ((i / 5) * Math.PI));
  const parts = [new TorusGeometry(0.455, 0.036, 5, 22), new CylinderGeometry(0.075, 0.09, 0.15, 9).rotateX(Math.PI / 2), ...spokes];
  const merged = mergeGeometries(parts);
  const uv = merged.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.1 + uv.getX(i) * 0.5, 0.6 + uv.getY(i) * 0.04);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Three crossed cards standing on the ground, each with its own back. A double-sided material would turn the normal over on
 * the backs, and light them from below: black.
 */
function tuft() {
  const quads = [0, 1, 2, 3, 4, 5].map((i) => new PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY((i * Math.PI) / 3));
  const merged = mergeGeometries(quads);
  quads.forEach((q) => q.dispose());
  // Upward normals, like the pines: one even wash of moonlight.
  const normal = merged.getAttribute('normal') as BufferAttribute;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return merged;
}

function drawn(size: number, seed: number, draw: (ctx: CanvasRenderingContext2D, r: () => number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, randoms(seed));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Wet, half-dead grass: blades fanning out from the foot. */
const grassTexture = () =>
  drawn(256, 7, (ctx, r) => {
    for (let i = 0; i < 58; i++) {
      const x = 128 + (r() - 0.5) * 130;
      const tip = x + (x - 128) * (0.4 + r() * 0.5) + (r() - 0.5) * 50;
      const top = 14 + r() * r() * 190;
      const dead = r() < 0.38;
      const l = 50 + r() * 50;
      ctx.fillStyle = dead ? `rgb(${l * 1.2}, ${l * 1.05}, ${l * 0.72})` : `rgb(${l * 0.78}, ${l}, ${l * 0.62})`;
      const w = 2.4 + r() * 3;
      ctx.beginPath();
      ctx.moveTo(x - w, 256);
      ctx.quadraticCurveTo(x - w * 0.6, (256 + top) / 2, tip, top);
      ctx.quadraticCurveTo(x + w * 0.9, (256 + top) / 2, x + w, 256);
      ctx.fill();
    }
  });

/** A clump of ivy leaves, denser in the middle. */
const ivyTexture = () =>
  drawn(256, 19, (ctx, r) => {
    for (let i = 0; i < 74; i++) {
      const [a, d] = [r() * Math.PI * 2, Math.sqrt(r()) * 104];
      const s = 11 + r() * 11;
      const l = 34 + r() * 48;
      ctx.save();
      ctx.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
      ctx.rotate(r() * Math.PI * 2);
      ctx.fillStyle = r() < 0.06 ? `rgb(${l * 1.1}, ${l * 0.85}, ${l * 0.55})` : `rgb(${l * 0.66}, ${l}, ${l * 0.68})`;
      ctx.beginPath();
      // Three lobes and a point.
      ctx.moveTo(0, s);
      ctx.lineTo(-s * 0.9, s * 0.35);
      ctx.lineTo(-s * 0.45, -s * 0.05);
      ctx.lineTo(-s * 0.6, -s * 0.6);
      ctx.lineTo(0, -s);
      ctx.lineTo(s * 0.6, -s * 0.6);
      ctx.lineTo(s * 0.45, -s * 0.05);
      ctx.lineTo(s * 0.9, s * 0.35);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 170, 130, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(0, -s * 0.8);
      ctx.stroke();
      ctx.restore();
    }
  });

/** A soft dark patch, for where something meets the ground. */
const shadowTexture = () =>
  drawn(64, 1, (ctx) => {
    const image = ctx.createImageData(64, 64);
    const fade = (i: number) => {
      const t = Math.min(1, (1 - Math.abs((i + 0.5) / 32 - 1)) / 0.55);
      return t * t * (3 - 2 * t);
    };
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) image.data[(y * 64 + x) * 4 + 3] = 255 * fade(x) * fade(y);
    ctx.putImageData(image, 0, 0);
  });

/** Ragged flat patches of mud, just above the cobbles, with the village's own texture in metres. */
function mudGeometry() {
  const r = randoms(41);
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  for (const m of MUD) {
    const steps = 22;
    const rim = Array.from({ length: steps }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      const d = m.radius * (0.7 + r() * 0.42);
      return [m.x + Math.cos(a) * d, m.z + Math.sin(a) * d];
    });
    // Solid in the middle, thinning to nothing at the rim, so the cobbles sink into it.
    const bed = rim.map(([x, z]) => [m.x + (x - m.x) * 0.62, m.z + (z - m.z) * 0.62]);
    const add = (corners: [number[], number][]) => {
      for (const [[x, z], alpha] of corners) {
        position.push(x, 0.012, z);
        uv.push(x / TILE_METRES.Mud, -z / TILE_METRES.Mud);
        color.push(1, 1, 1, alpha);
      }
    };
    rim.forEach((p, i) => {
      const j = (i + 1) % steps;
      add([[[m.x, m.z], 0.95], [bed[j], 0.9], [bed[i], 0.9]]);
      add([[bed[i], 0.9], [bed[j], 0.9], [p, 0]]);
      add([[bed[j], 0.9], [rim[j], 0], [p, 0]]);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 4));
  geometry.setAttribute('normal', new Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

function Batch({ geometry, material, items, order = 0 }: { geometry: BufferGeometry; material: Material; items: Dressing[]; order?: number }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const [m, q, e, c] = [new Matrix4(), new Quaternion(), new Euler(0, 0, 0, 'YXZ'), new Color()];
    items.forEach((d, i) => {
      q.setFromEuler(e.set(d.pitch, d.yaw, d.roll, 'YXZ'));
      mesh.setMatrixAt(i, m.compose(new Vector3(d.x, d.y, d.z), q, new Vector3(...d.size)));
      mesh.setColorAt(i, c.setRGB(...d.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, geometry, material]);
  return <instancedMesh key={items.length} ref={ref} args={[geometry, material, items.length]} renderOrder={order} />;
}

/** Everything in dressing.ts, one instanced draw per kind and variant. */
export function VillageDressing({ quality, detailMaps }: { quality: Quality; detailMaps: boolean }) {
  const village = useVillageMaterials(detailMaps);
  const rust = useLoader(TextureLoader, detailMaps ? RUST_URLS : []);
  const noise = useMemo(noiseTexture, []);
  useEffect(() => () => noise.dispose(), [noise]);
  const broken = useBroken((s) => s.keys);

  const geometry = useMemo(() => {
    const blocks = (kind: keyof typeof PATCHES, rough: number) => PATCHES[kind].map((p, i) => block(p, rough, 101 + i * 7));
    const log = new CylinderGeometry(0.5, 0.5, 1, 8);
    const uv = log.getAttribute('uv') as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.1 + uv.getY(i) * 0.2, 0.853 + uv.getX(i) * 0.022);
    return {
      stone: blocks('stone', 0.24),
      plank: blocks('plank', 0.05),
      slate: blocks('slate', 0.12),
      log: [log],
      iron: [new CylinderGeometry(0.5, 0.5, 1, 7)],
      wheel: [wheel()],
      grass: [tuft()],
      ivy: [new PlaneGeometry(1, 1)],
      shadow: [new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)],
    } satisfies Record<DressingKind, BufferGeometry[]>;
  }, []);
  const mud = useMemo(mudGeometry, []);
  useEffect(
    () => () => {
      Object.values(geometry).flat().forEach((g) => g.dispose());
      mud.dispose();
    },
    [geometry, mud],
  );

  const textures = useMemo(() => ({ grass: grassTexture(), ivy: ivyTexture(), shadow: shadowTexture() }), []);
  useEffect(() => () => Object.values(textures).forEach((t) => t.dispose()), [textures]);

  const material = useMemo(() => {
    const leaf = (map: CanvasTexture) => new MeshLambertMaterial({ map, alphaTest: 0.4 });
    // One stone or board cut from a texture is darker than the wall it belongs to, mortar and highlights being left out.
    const lifted = (source: Material, by: number) => {
      const copy = source.clone() as MeshStandardMaterial;
      copy.color.multiplyScalar(by);
      return copy;
    };
    const plank = lifted(village.Planks, 1.9);
    let rusted: MeshStandardMaterial | null = null;
    if (rust.length) {
      const [map, normalMap, arm] = rust;
      for (const t of rust) {
        t.wrapS = t.wrapT = RepeatWrapping;
        t.repeat.set(0.35, 3);
        t.needsUpdate = true;
      }
      map.colorSpace = SRGBColorSpace;
      rusted = new MeshStandardMaterial({ map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: 0.6, color: '#8f7d74' });
    }
    const decal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    const mudded = lifted(village.Mud, 0.8);
    weather(mudded, 'Mud', noise);
    Object.assign(mudded, decal, { transparent: true, vertexColors: true, depthWrite: false });
    return {
      stone: lifted(village.StoneBlock, 2.5),
      plank,
      slate: lifted(village.Slate, 1.9),
      log: plank,
      wheel: plank,
      iron: rusted ?? new MeshLambertMaterial({ color: '#2b2320' }),
      grass: leaf(textures.grass),
      ivy: leaf(textures.ivy),
      shadow: new MeshBasicMaterial({ map: textures.shadow, color: '#05070c', transparent: true, opacity: 0.72, depthWrite: false, ...decal, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      mud: mudded,
    };
  }, [village, textures, rust, noise]);
  useEffect(() => () => Object.values(material).forEach((m) => m.dispose()), [material]);

  const batches = useMemo(() => {
    const groups = new Map<string, { kind: DressingKind; variant: number; items: Dressing[] }>();
    for (const d of dressing(quality)) {
      if (d.under && broken.has(d.under)) continue;
      const variant = d.variant % Math.min(VARIANTS, geometry[d.kind].length);
      const key = `${d.kind}-${variant}`;
      if (!groups.has(key)) groups.set(key, { kind: d.kind, variant, items: [] });
      groups.get(key)!.items.push(d);
    }
    return [...groups];
  }, [quality, broken, geometry]);

  return (
    <group name="dressing">
      <mesh geometry={mud} material={material.mud} />
      {batches.map(([key, { kind, variant, items }]) => (
        <Batch key={key} geometry={geometry[kind][variant]} material={material[kind]} items={items} />
      ))}
    </group>
  );
}
