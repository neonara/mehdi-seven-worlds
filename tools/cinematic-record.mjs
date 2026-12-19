/**
 * Records the opening cinematic playing in real time, start to finish, as a video, for judging its pacing.
 *   node tools/cinematic-record.mjs <base url> <output dir> <width>x<height> [name]
 * Needs the built game served at <base url>. Set PW_GPU=1 to render with the graphics card (software rendering is the default).
 */
import { mkdirSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4322';
const out = resolve(process.argv[3] ?? 'game_media/review/cinematic-12-17/stage2');
const [width, height] = (process.argv[4] ?? '1280x720').split('x').map(Number);
const name = process.argv[5] ?? `playthrough-${width}x${height}`;

mkdirSync(out, { recursive: true });
// PW_GPU=1 uses the graphics card, like the game's own browser tests. Software rendering can make the picture lag the clock.
const browser = await chromium.launch({
  args: process.env.PW_GPU ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({
  viewport: { width, height },
  hasTouch: width < 1000,
  recordVideo: { dir: resolve(out, '.recording'), size: { width, height } },
});
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));

const started = Date.now();
await page.goto(`${base}/?cinematic`);
await page.waitForSelector('.cin');
// It leaves by itself at the end (the root fades, then goes).
await page.waitForFunction(() => !document.querySelector('.cin'), undefined, { timeout: 200_000 });
const seconds = (Date.now() - started) / 1000;
await page.waitForTimeout(800);
const video = page.video();
await context.close();
renameSync(await video.path(), resolve(out, `${name}.webm`));
await browser.close();
console.log(`${name}.webm: played ${seconds.toFixed(1)} s of wall time (script is 123 s)`);
if (problems.length) {
  console.log('PROBLEMS:\n' + [...new Set(problems)].join('\n'));
  process.exitCode = 1;
}
