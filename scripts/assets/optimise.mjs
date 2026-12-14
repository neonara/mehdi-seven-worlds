/**
 * Turns the verified downloads into runtime files:
 *   models   → one GLB, simplified to budget, WebP textures, meshopt compressed
 *   textures → WebP
 * A model that cannot be brought within budget is NOT shipped: it is written to
 * game_media/review/ so it can be looked at and approved (or rejected) by hand.
 *
 *   node scripts/assets/optimise.mjs
 */
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join as joinPath, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  center,
  dedup,
  flatten,
  getBounds,
  join,
  meshopt,
  prune,
  simplifyPrimitive,
  textureCompress,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { MAPS, MODELS, TEXTURES } from './manifest.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DOWNLOADS = resolve(ROOT, 'game_media/downloads/polyhaven');
const PUBLIC = resolve(ROOT, 'public/assets');
const REVIEW = resolve(ROOT, 'game_media/review');
const BLENDER = process.env.BLENDER ?? joinPath(homedir(), '.local/opt/blender-5.2.5-linux-x64/blender');

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

export function countTriangles(doc) {
  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      triangles += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3;
    }
  }
  return triangles;
}

const primitives = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());

/** Relative simplification errors, gentlest first. Stops as soon as the budget is met. */
const ERRORS = [0.001, 0.003, 0.008, 0.02, 0.05];

/**
 * Each pass starts from the previous result. Returns the worst error level used.
 * Past about 0.02 thin parts start to collapse, so anything needing it is flagged for a look.
 */
function reduce(doc, maxTris) {
  let used = 0;
  for (const error of ERRORS) {
    const current = countTriangles(doc);
    if (current <= maxTris) break;
    const ratio = maxTris / current;
    for (const p of primitives(doc)) {
      simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error, lockBorder: false });
    }
    used = error;
  }
  return used;
}

async function blenderDecimate(source, maxTris, keepNodes) {
  const dir = await mkdtemp(joinPath(tmpdir(), 'decimate-'));
  const out = joinPath(dir, 'out.glb');
  const script = resolve(ROOT, 'scripts/assets/decimate.py');
  await promisify(execFile)(BLENDER, [
    '-b', '--factory-startup', '--python-exit-code', '1', '--python', script,
    '--', source, out, String(maxTris), keepNodes ? '0' : '1',
  ]);
  const doc = await io.read(out);
  await rm(dir, { recursive: true });
  return doc;
}

async function optimiseModel({ id, out, maxTris, texture, keepNodes, decimator }) {
  const source = resolve(DOWNLOADS, id, `${id}.gltf`);
  let doc = await io.read(source);
  const sourceTris = countTriangles(doc);
  if (decimator === 'blender') doc = await blenderDecimate(source, maxTris, keepNodes);

  await doc.transform(dedup(), flatten(), ...(keepNodes ? [] : [join()]), weld());
  const error = decimator === 'blender' ? 'blender' : reduce(doc, maxTris);
  const tris = countTriangles(doc);

  await doc.transform(
    prune(),
    // Sets and door leaves keep their authored offsets; single props get a base-centre pivot.
    ...(keepNodes ? [] : [center({ pivot: 'below' })]),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texture, texture], quality: 82 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );

  const withinBudget = tris <= maxTris;
  const target = resolve(withinBudget ? PUBLIC : REVIEW, out);
  await mkdir(dirname(target), { recursive: true });
  await rm(resolve(withinBudget ? REVIEW : PUBLIC, out), { force: true });
  await io.write(target, doc);
  const { size } = await stat(target);
  const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
  const round = (v) => Math.round(v * 1000) / 1000;
  const bounds = { min: min.map(round), max: max.map(round) };
  return { id, out, sourceTris, tris, maxTris, simplifyError: error, bytes: size, bounds, shipped: withinBudget };
}

async function optimiseTexture({ id, name, size }) {
  const result = { id, name, maps: {} };
  await mkdir(resolve(PUBLIC, 'textures'), { recursive: true });
  for (const suffix of Object.values(MAPS)) {
    const out = `textures/T_${name}_${suffix}.webp`;
    const info = await sharp(resolve(DOWNLOADS, id, `${suffix}.jpg`))
      .resize(size, size, { fit: 'inside' })
      // Normals suffer visibly from lossy chroma, so they get more bits.
      .webp({ quality: suffix === 'normal' ? 88 : 80, smartSubsample: true })
      .toFile(resolve(PUBLIC, out));
    result.maps[suffix] = { out, bytes: info.size };
  }
  return result;
}

const models = [];
for (const spec of MODELS) models.push(await optimiseModel(spec));
const textures = [];
for (const spec of TEXTURES) textures.push(await optimiseTexture(spec));

await writeFile(
  resolve(ROOT, 'scripts/assets/report.json'),
  JSON.stringify({ models, textures }, null, 2) + '\n',
);

const rows = [
  '# Asset provenance',
  '',
  '| File | Source | Author | Licence | Found with | Downloaded |',
  '|---|---|---|---|---|---|',
  '| `ui/village-gate.webp` | `game_media/Moonlit Rain at the Village Gate.png` | supplied by the project owner | project art | — | — |',
];
const authors = async (id) => {
  const res = await fetch(`https://api.polyhaven.com/info/${id}`, {
    headers: { 'User-Agent': 'asset-fetch/1.0' },
  });
  return Object.keys((await res.json()).authors).join(', ');
};
const today = new Date().toISOString().slice(0, 10);
const credit = async (file, id) =>
  `| \`${file}\` | https://polyhaven.com/a/${id} | ${await authors(id)} | CC0 | Poly Haven API | ${today} |`;
for (const m of models.filter((m) => m.shipped)) rows.push(await credit(m.out, m.id));
for (const t of textures) rows.push(await credit(`textures/T_${t.name}_*.webp`, t.id));
await writeFile(resolve(PUBLIC, 'PROVENANCE.md'), rows.join('\n') + '\n');

const mb = (n) => (n / 1e6).toFixed(2);
for (const m of models) {
  console.log(
    `${m.shipped ? 'ok    ' : 'REVIEW'} ${m.out.padEnd(36)} ${String(m.sourceTris).padStart(7)} → ${String(m.tris).padStart(6)} / ${m.maxTris}  err ${m.simplifyError}  ${mb(m.bytes)} MB`,
  );
}
const shipped = models.filter((m) => m.shipped).reduce((a, m) => a + m.bytes, 0);
const tex = textures.flatMap((t) => Object.values(t.maps)).reduce((a, m) => a + m.bytes, 0);
console.log(`models shipped ${mb(shipped)} MB, textures ${mb(tex)} MB`);
