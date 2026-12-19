/**
 * Screenshots of the revised opening for review.
 *   node tools/cinematic-v2-shots.mjs <base url> <output dir> <width>x<height> <name>
 * Frozen frames come from `?cinematic&at=<s>`; the transition frames from the real New Game flow (`mehdi.opening=auto`,
 * `?from=<s>` joins the opening part-way), grabbed as the opening's own clock passes each second.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4322';
const out = resolve(process.argv[3] ?? 'game_media/review/cinematic-12-17/v2');
const [width, height] = (process.argv[4] ?? '1280x720').split('x').map(Number);
const name = process.argv[5] ?? 'desktop';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  args: process.env.PW_GPU ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000, isMobile: width < 1000 });
const page = await context.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
const file = (n) => resolve(out, `${name}-${n}.png`);

// Frozen frames: Nour in the pool, going out with the light.
for (const at of [4, 12, 20, 46, 51, 52.6]) {
  await page.goto(`${base}/?cinematic&at=${at}`);
  await page.waitForSelector('.cin[data-ready="1"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: file(`frozen-${String(at).replace('.', '_')}`) });
}

// The real flow: New Game with the opening switched on, joined near its end.
await page.goto(`${base}/`);
await page.evaluate(() => localStorage.setItem('mehdi.opening', 'auto'));
await page.goto(`${base}/?from=112`);
await page.getByRole('button', { name: /new game/i }).click();
await page.waitForSelector('.cin[data-version="nour"]');
for (const t of [113, 115, 116.5, 118, 119, 120, 121]) {
  await page.waitForFunction((t) => Number(document.querySelector('.cin')?.getAttribute('data-time') ?? 0) >= t, t, { timeout: 60_000 });
  await page.screenshot({ path: file(`transition-${String(t).replace('.', '_')}`) });
}
await page.waitForSelector('.cin-enter button');
await page.waitForTimeout(600);
await page.screenshot({ path: file('prompt') });
await page.locator('.cin-enter button').click();
await page.waitForTimeout(2500);
await page.screenshot({ path: file('after-click') });
await browser.close();
console.log(`${name}: done`);
if (problems.length) console.log('PROBLEMS:\n' + [...new Set(problems)].join('\n'));
