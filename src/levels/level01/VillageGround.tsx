import { useEffect, useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const SIZE = 140;
const TILE_METRES = 5;

/** DEV PLACEHOLDER: code-generated cobblestone until a PBR ground set lands (backlog 2.2). */
function cobbleTexture() {
  const px = 512;
  const cells = 10;
  const step = px / cells;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14161a';
  ctx.fillRect(0, 0, px, px);

  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < cells; row++) {
    const shift = (row % 2) * (step / 2);
    for (let col = 0; col < cells; col++) {
      const shade = 52 + Math.floor(random() * 34);
      ctx.fillStyle = `rgb(${shade - 4}, ${shade}, ${shade + 8})`;
      const x = col * step + shift + 2;
      const w = step - 3 - random() * 4;
      const h = step - 3 - random() * 4;
      // Drawn twice so stones that cross the right edge wrap around.
      for (const ox of [0, -px]) {
        ctx.beginPath();
        ctx.roundRect(x + ox, row * step + 2, w, h, 12);
        ctx.fill();
      }
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(SIZE / TILE_METRES, SIZE / TILE_METRES);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function VillageGround() {
  const map = useMemo(cobbleTexture, []);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh rotation-x={-Math.PI / 2}>
      <planeGeometry args={[SIZE, SIZE]} />
      <meshStandardMaterial map={map} roughness={0.42} metalness={0.15} />
    </mesh>
  );
}
