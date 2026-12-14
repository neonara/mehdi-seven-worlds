/**
 * Renders each source model beside its optimised GLB into contact sheets.
 *   node tools/render-compare.mjs <output-dir>
 * Needs `npm run dev` on port 5199.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { MODELS } from '../scripts/assets/manifest.mjs';

const out = resolve(process.argv[2] ?? 'test-results/compare');
const PER_SHEET = 6;
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 720, height: 380 } });
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));

const shots = [];
for (const { id, out: file } of MODELS) {
  const shipped = `public/assets/${file}`;
  const optimised = existsSync(shipped) ? shipped : `game_media/review/${file}`;
  const models = `/game_media/downloads/polyhaven/${id}/${id}.gltf,/${optimised}`;
  await page.goto(`http://127.0.0.1:5199/tools/viewer.html?models=${models}`);
  await page.waitForSelector('body[data-ready]', { timeout: 30_000 });
  const label = `<svg width="720" height="380"><text x="8" y="18" font-size="14" fill="#fff" font-family="sans-serif">${id}: source | optimised${optimised === shipped ? '' : ' (REVIEW)'}</text></svg>`;
  shots.push(await sharp(await page.screenshot()).composite([{ input: Buffer.from(label) }]).png().toBuffer());
}
await browser.close();

const { mkdir } = await import('node:fs/promises');
await mkdir(out, { recursive: true });
for (let s = 0; s * PER_SHEET < shots.length; s++) {
  const group = shots.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
  await sharp({ create: { width: 1440, height: 1140, channels: 3, background: '#000' } })
    .composite(group.map((input, i) => ({ input, left: (i % 2) * 720, top: Math.floor(i / 2) * 380 })))
    .png()
    .toFile(`${out}/compare-${s + 1}.png`);
}
console.log(`${shots.length} models → ${out}`, problems.length ? problems : '');
