/** Nour's photograph, in the standing picture frame the village already uses. Where it stands is in photograph.ts. */
import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BufferAttribute,
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { modelPath } from '../../core/assets';
import { PHOTOGRAPH, photographSpot } from './photograph';

const FRAME = import.meta.env.BASE_URL + modelPath('PROP_Frame');
const PICTURE = import.meta.env.BASE_URL + PHOTOGRAPH.url;
/** The frame model's artwork opening is this much taller than wide, and its UVs use the middle of its texture. */
const OPENING = { u0: 0.16, u1: 0.84 };

/** The supplied picture, unaltered, on a cream card cut to the frame's opening. */
function mount(picture: HTMLImageElement | ImageBitmap, aspect: number) {
  const width = 512;
  const height = Math.round(width / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e6dfcf';
  ctx.fillRect(0, 0, width, height);
  const margin = Math.round(width * PHOTOGRAPH.mat);
  const w = width - margin * 2;
  const h = (w * PHOTOGRAPH.height) / PHOTOGRAPH.width;
  ctx.drawImage(picture, margin, Math.round((height - h) / 2), w, h);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // glTF texture coordinates run from the top.
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

export default function NourPhotograph() {
  const gltf = useLoader(GLTFLoader, FRAME, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const picture = useLoader(TextureLoader, PICTURE);
  const spot = photographSpot();

  const frame = useMemo(() => {
    const scene = gltf.scene.clone(true);
    scene.traverse((o: Object3D) => {
      if (!(o instanceof Mesh)) return;
      const material = o.material as Material;
      if (material.name.endsWith('_artwork')) {
        const geometry = o.geometry.clone();
        const uv = geometry.getAttribute('uv') as BufferAttribute;
        const pos = geometry.getAttribute('position') as BufferAttribute;
        // The opening's width and height, from its own corners.
        const box = { y: [Infinity, -Infinity], z: [Infinity, -Infinity] };
        for (let i = 0; i < pos.count; i++) {
          box.y = [Math.min(box.y[0], pos.getY(i)), Math.max(box.y[1], pos.getY(i))];
          box.z = [Math.min(box.z[0], pos.getZ(i)), Math.max(box.z[1], pos.getZ(i))];
        }
        const aspect = (box.z[1] - box.z[0]) / (box.y[1] - box.y[0]);
        // Stretch the frame's own coordinates over the whole opening, so the card fills it.
        for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) - OPENING.u0) / (OPENING.u1 - OPENING.u0));
        o.geometry = geometry;
        o.material = new MeshStandardMaterial({ map: mount(picture.image as HTMLImageElement, aspect), roughness: 0.55, metalness: 0 });
      } else if (material.name.endsWith('_glass')) {
        const glass = (material as MeshStandardMaterial).clone();
        glass.transparent = true;
        glass.opacity = 0.08;
        glass.depthWrite = false;
        o.material = glass;
      }
    });
    return scene;
  }, [gltf, picture]);

  return (
    <group position={[spot.x, spot.y, spot.z]} rotation={[0, spot.yaw, 0]} scale={spot.scale}>
      <primitive object={frame} />
    </group>
  );
}
