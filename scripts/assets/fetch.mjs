/**
 * Downloads the approved source files into game_media/downloads (git-ignored),
 * one directory per asset, and verifies every file against Poly Haven's md5.
 * Re-running skips files that already match. Downloads are data only: nothing
 * in them is executed.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS, MODELS, TEXTURES } from './manifest.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DOWNLOADS = resolve(ROOT, 'game_media/downloads/polyhaven');
const HOSTS = new Set(['api.polyhaven.com', 'dl.polyhaven.org']);

async function get(url) {
  if (!HOSTS.has(new URL(url).hostname)) throw new Error(`Unexpected host: ${url}`);
  const res = await fetch(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

const md5 = (data) => createHash('md5').update(data).digest('hex');

async function fetchFile(dir, name, { url, md5: expected }) {
  const path = resolve(dir, name);
  // File names come from a remote API: never write outside the asset's directory.
  if (!path.startsWith(dir + sep)) throw new Error(`Unsafe file name: ${name}`);
  const existing = await readFile(path).catch(() => null);
  if (existing && md5(existing) === expected) return existing.length;
  const data = await get(url);
  if (md5(data) !== expected) throw new Error(`Checksum mismatch: ${url}`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
  return data.length;
}

async function files(id) {
  return JSON.parse(await get(`https://api.polyhaven.com/files/${id}`));
}

let total = 0;
for (const { id } of MODELS) {
  const gltf = (await files(id)).gltf['1k'].gltf;
  const dir = resolve(DOWNLOADS, id);
  let bytes = await fetchFile(dir, `${id}.gltf`, gltf);
  for (const [name, file] of Object.entries(gltf.include ?? {})) {
    bytes += await fetchFile(dir, name, file);
  }
  total += bytes;
  console.log(`model   ${id} ${(bytes / 1e6).toFixed(2)} MB`);
}

for (const { id } of TEXTURES) {
  const list = await files(id);
  const dir = resolve(DOWNLOADS, id);
  let bytes = 0;
  for (const [key, suffix] of Object.entries(MAPS)) {
    const file = list[key]?.['1k']?.jpg;
    if (!file) throw new Error(`${id} has no 1k jpg ${key} map`);
    bytes += await fetchFile(dir, `${suffix}.jpg`, file);
  }
  total += bytes;
  console.log(`texture ${id} ${(bytes / 1e6).toFixed(2)} MB`);
}

console.log(`verified ${(total / 1e6).toFixed(1)} MB`);
