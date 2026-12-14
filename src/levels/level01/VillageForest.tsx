import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Object3D,
  SRGBColorSpace,
} from 'three';
import { BOUNDS } from './level01.config';

/**
 * Pines as textured cards: a crossed silhouette for the shape and a few drooping
 * fronds for depth, about 70 triangles each. The needle texture is drawn in code.
 * The atlas has the whole tree on the left half and one frond on the right.
 */
function needleTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const needle = (x: number, y: number, angle: number, length: number) => {
    const green = 38 + Math.floor(random() * 34);
    ctx.strokeStyle = `rgb(${green * 0.45}, ${green}, ${green * 0.75})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
  };
  /** A twig from (x, y) with needles along it. */
  const bough = (x: number, y: number, angle: number, length: number) => {
    for (let t = 0; t < 1; t += 3.5 / length) {
      const px = x + Math.cos(angle) * length * t;
      const py = y + Math.sin(angle) * length * t + 14 * t * t;
      const reach = 8 + 14 * (1 - t);
      needle(px, py, angle + 0.9 + random() * 0.5, reach);
      needle(px, py, angle - 0.9 - random() * 0.5, reach);
    }
  };

  // Left: a full tree, 256 wide.
  ctx.fillStyle = '#1a130f';
  ctx.fillRect(124, 60, 8, 450);
  for (let y = 24; y < 450; y += 9) {
    const spread = 14 + (y / 450) * 108;
    for (const side of [0, Math.PI]) {
      bough(128, y + random() * 8, side === 0 ? 0.3 + random() * 0.2 : side - 0.3 - random() * 0.2, spread * (0.7 + random() * 0.35));
    }
  }
  // Right: one frond running outwards from the middle of the left edge.
  bough(262, 256, 0, 236);
  for (let x = 275; x < 470; x += 26) {
    const length = (500 - x) * 0.45;
    bough(x, 256, 0.75 + random() * 0.2, length);
    bough(x, 256, -0.75 - random() * 0.2, length);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A pine about 9 m tall with its origin at the foot. */
function pineGeometry() {
  const position: number[] = [];
  const uv: number[] = [];
  const quad = (p: number[][], t: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...p[i]);
      uv.push(...t[i]);
    }
  };
  // Crossed silhouettes.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const [x, z] = [Math.cos(a) * 2.2, Math.sin(a) * 2.2];
    quad(
      [[-x, 0.3, -z], [x, 0.3, z], [x, 9, z], [-x, 9, -z]],
      [[0, 0], [0.5, 0], [0.5, 1], [0, 1]],
    );
  }
  // Fronds, shorter and higher tier by tier.
  for (let tier = 0; tier < 5; tier++) {
    const y = 2.1 + tier * 1.3;
    const reach = 2.5 - tier * 0.4;
    for (let b = 0; b < 5; b++) {
      const a = ((b + tier * 0.5) / 5) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const [w, droop] = [reach * 0.42, reach * 0.38];
      quad(
        [
          [0, y, 0],
          [cos * reach - sin * w, y - droop, sin * reach + cos * w],
          [cos * reach * 1.15, y - droop * 1.1, sin * reach * 1.15],
          [cos * reach + sin * w, y - droop, sin * reach - cos * w],
        ],
        [[0.5, 0.5], [0.85, 0.2], [1, 0.5], [0.85, 0.8]],
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // Upward normals give the cards one even wash of moonlight instead of flat facets.
  geometry.setAttribute('normal', new Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

/** Forest ring outside the playable bounds, two draw calls in total. */
export function VillageForest({ trees }: { trees: number }) {
  const trunks = useRef<InstancedMesh>(null);
  const crowns = useRef<InstancedMesh>(null);
  const texture = useMemo(needleTexture, []);
  const geometry = useMemo(pineGeometry, []);
  useEffect(
    () => () => {
      texture.dispose();
      geometry.dispose();
    },
    [texture, geometry],
  );

  useLayoutEffect(() => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dummy = new Object3D();
    const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
    const cz = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
    const rx = (BOUNDS.maxX - BOUNDS.minX) / 2 + 3;
    const rz = (BOUNDS.maxZ - BOUNDS.minZ) / 2 + 3;

    for (let i = 0; i < trees; i++) {
      const angle = (i / trees) * Math.PI * 2;
      // Project the angle onto a rectangle so the ring hugs the bounds.
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const k = 1 / Math.max(Math.abs(cos), Math.abs(sin));
      const jitter = random() * 10;
      const scale = 0.75 + random() * 0.75;
      dummy.position.set(cx + cos * k * (rx + jitter), 0, cz + sin * k * (rz + jitter));
      dummy.rotation.y = random() * Math.PI * 2;
      dummy.scale.set(scale, scale * (0.9 + random() * 0.3), scale);
      dummy.updateMatrix();
      crowns.current!.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 2 * dummy.scale.y;
      dummy.updateMatrix();
      trunks.current!.setMatrixAt(i, dummy.matrix);
    }
    for (const mesh of [trunks.current!, crowns.current!]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [trees]);

  return (
    <>
      <instancedMesh key={`trunks-${trees}`} ref={trunks} args={[undefined, undefined, trees]}>
        <cylinderGeometry args={[0.12, 0.26, 4, 5, 1, true]} />
        <meshLambertMaterial color="#1d1612" />
      </instancedMesh>
      <instancedMesh key={`crowns-${trees}`} ref={crowns} args={[geometry, undefined, trees]}>
        <meshLambertMaterial map={texture} alphaTest={0.45} side={DoubleSide} />
      </instancedMesh>
    </>
  );
}
