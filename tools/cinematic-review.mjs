/**
 * Captures the opening cinematic's review frames: thirteen chosen moments at four screen sizes, using the
 * freeze-frame address `?cinematic&at=<seconds>`.
 *   node tools/cinematic-review.mjs <base url> <output dir>
 * Needs the built game served at <base url> (for instance `vite preview --port 4322`).
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4322';
const out = resolve(process.argv[3] ?? 'game_media/review/cinematic-12-17/stage2');

/** [seconds, what it shows] */
export const MOMENTS = [
  [4, 'nour-card'],
  [12, 'mehdi-card'],
  [22, 'light-card'],
  [36, 'cooling'],
  [42, 'caption-someone'],
  [48.2, 'flicker'],
  [53.5, 'dark'],
  [57, 'door'],
  [62, 'card-three'],
  [83, 'nobody-comes'],
  [99, 'seven-lights'],
  [109, 'promise-first-light'],
  [119, 'rear-handover'],
];
export const SIZES = [
  [1920, 1080],
  [1280, 720],
  [844, 390],
  [667, 375],
];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [];
let n = 0;
for (const [width, height] of SIZES) {
  const dir = resolve(out, `${width}x${height}`);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 1000 });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${width}x${height}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${width}x${height}: ${m.text()}`));
  for (const [t, name] of MOMENTS) {
    await page.goto(`${base}/?cinematic&at=${t}`);
    await page.waitForSelector('.cin[data-ready="1"]', { timeout: 30_000 });
    // Let the fonts and the last layout settle.
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const index = MOMENTS.findIndex((m) => m[0] === t) + 1;
    const file = `${String(index).padStart(2, '0')}-${String(t).replace('.', '_')}s-${name}.jpg`;
    await page.screenshot({ path: resolve(dir, file), type: 'jpeg', quality: 92 });
    n++;
  }
  await context.close();
}
await browser.close();
console.log(`${n} frames in ${out}`);
if (problems.length) {
  console.log('PROBLEMS:\n' + [...new Set(problems)].join('\n'));
  process.exitCode = 1;
}
