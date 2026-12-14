/**
 * watcher-raw.glb (from build_watcher.py) → watcher.glb: WebP textures, resampled
 * keys and meshopt compression. No simplification: it is built within budget.
 *   node scripts/assets/watcher/optimise_watcher.mjs <dir>
 */
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const dir = process.argv[2] ?? 'game_media/trials/watcher';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const document = await io.read(join(dir, 'watcher-raw.glb'));
for (const material of document.getRoot().listMaterials()) {
  // The frayed hem is a cut-out, which sorts correctly without blending.
  if (material.getName().includes('cloth')) material.setAlphaMode('MASK').setAlphaCutoff(0.5);
}
await document.transform(
  dedup(),
  resample(),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(join(dir, 'watcher.glb'), document);

const root = document.getRoot();
const triangles = root
  .listMeshes()
  .flatMap((m) => m.listPrimitives())
  .reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0);
const report = {
  triangles,
  drawCalls: root.listMeshes().flatMap((m) => m.listPrimitives()).length,
  joints: root.listSkins()[0].listJoints().length,
  clips: root.listAnimations().map((a) => a.getName()),
  textures: root.listTextures().map((t) => ({
    name: t.getName(),
    size: t.getSize().join('×'),
    kB: Math.round(t.getImage().byteLength / 1024),
  })),
  fileBytes: statSync(join(dir, 'watcher.glb')).size,
};
writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
console.log(report);
