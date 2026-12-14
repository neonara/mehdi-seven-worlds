/**
 * Prepares the trial truck: weathered paint, then cut to 15k triangles. Output
 * stays in game_media/trials (never shipped). Preview with `npm run dev` and
 * ?trial=truck.
 */
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const DIR = resolve('game_media/trials/vintage-truck');
const RUST = resolve('game_media/downloads/polyhaven/rusty_metal_02/albedo.jpg');
const BUDGET = 15000;
const BLENDER = process.env.BLENDER ?? resolve(homedir(), '.local/opt/blender-5.2.5-linux-x64/blender');

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const reduced = `${DIR}/truck-reduced.glb`;
await promisify(execFile)(BLENDER, [
  '-b', '--factory-startup', '--python-exit-code', '1', '--python', resolve('scripts/assets/decimate.py'),
  '--', `${DIR}/vintage-truck.glb`, reduced, String(BUDGET), '0',
]);

const doc = await io.read(reduced);
for (const material of doc.getRoot().listMaterials()) {
  const name = material.getName();
  if (/(body|tailgate)_pbr/.test(name)) {
    // The paint's shading, multiplied over a rust photograph.
    const texture = material.getBaseColorTexture();
    const [width, height] = texture.getSize();
    const shade = await sharp(Buffer.from(texture.getImage())).grayscale().toColourspace('srgb').png().toBuffer();
    const rust = await sharp(RUST).resize(width, height).png().toBuffer();
    const mixed = await sharp(rust).composite([{ input: shade, blend: 'multiply' }]).png().toBuffer();
    texture.setImage(await sharp(mixed).resize(1024).jpeg({ quality: 85 }).toBuffer()).setMimeType('image/jpeg');
    material.setBaseColorFactor([0.55, 0.42, 0.34, 1]).setRoughnessFactor(0.85).setMetallicFactor(0.05).setMetallicRoughnessTexture(null);
  } else if (/rim|hubcap/.test(name)) {
    material.setBaseColorFactor([0.09, 0.07, 0.06, 1]).setRoughnessFactor(0.85);
  } else if (/glass/.test(name)) {
    material.setBaseColorFactor([0.04, 0.06, 0.08, 0.55]).setRoughnessFactor(0.1);
  }
}

await doc.transform(
  dedup(),
  weld(),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
const out = `${DIR}/truck-15k.glb`;
await io.write(out, doc);

let triangles = 0;
for (const mesh of doc.getRoot().listMeshes()) {
  for (const p of mesh.listPrimitives()) triangles += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3;
}
const { statSync } = await import('node:fs');
const { getBounds } = await import('@gltf-transform/functions');
const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
console.log(`truck: ${triangles} triangles, ${(statSync(out).size / 1e6).toFixed(2)} MB, size ${max.map((v, i) => (v - min[i]).toFixed(2))}, min ${min.map((v) => v.toFixed(2))}`);
