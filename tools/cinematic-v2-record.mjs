/**
 * Records the revised opening in real time through the game's own flow, as a video.
 *   node tools/cinematic-v2-record.mjs <base url> <output dir> <width>x<height> <new-game|watch> [name]
 * new-game: New Game with the opening switched on -> opening -> the real village -> "Click to enter" -> the game's own cards.
 * watch:    "Watch the opening" on the title menu -> opening -> fades back to the title menu (the game does not start).
 * Set PW_GPU=1 to render with the graphics card.
 */
import { mkdirSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4322';
const out = resolve(process.argv[3] ?? 'game_media/review/cinematic-12-17/v2');
const [width, height] = (process.argv[4] ?? '1280x720').split('x').map(Number);
const mode = process.argv[5] ?? 'new-game';
const name = process.argv[6] ?? `${mode}-${width}x${height}`;
mkdirSync(out, { recursive: true });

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

await page.goto(`${base}/`);
await page.evaluate(() => localStorage.setItem('mehdi.opening', 'auto'));
await page.goto(`${base}/`);
const started = Date.now();
if (mode === 'watch') {
  await page.getByRole('button', { name: /watch the opening/i }).click();
  await page.waitForSelector('.cin[data-version="nour"]');
  await page.waitForFunction(() => !document.querySelector('.cin'), undefined, { timeout: 200_000 });
  await page.waitForTimeout(3000);
} else {
  await page.getByRole('button', { name: /new game/i }).click();
  await page.waitForSelector('.cin[data-version="nour"]');
  await page.waitForSelector('.cin-enter button', { timeout: 220_000 });
  await page.waitForTimeout(4000);
  await page.locator('.cin-enter button').click();
  await page.waitForTimeout(14_000);
}
const seconds = (Date.now() - started) / 1000;
const video = page.video();
await context.close();
renameSync(await video.path(), resolve(out, `${name}.webm`));
await browser.close();
console.log(`${name}.webm: ${seconds.toFixed(1)} s of wall time`);
if (problems.length) {
  console.log('PROBLEMS:\n' + [...new Set(problems)].join('\n'));
  process.exitCode = 1;
}
