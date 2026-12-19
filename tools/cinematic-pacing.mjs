/**
 * Measures how smoothly the opening plays while the village loads underneath it (New Game with the opening on).
 *   node tools/cinematic-pacing.mjs <base url> [seconds] [cpuThrottle] [WxH]
 * Prints the frame gaps seen by requestAnimationFrame and how long the village took to be ready. This is an emulation
 * on this machine (optionally with the CPU slowed), not a real phone.
 */
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4322';
const seconds = Number(process.argv[3] ?? 30);
const throttle = Number(process.argv[4] ?? 1);
const [width, height] = (process.argv[5] ?? '1280x720').split('x').map(Number);

const browser = await chromium.launch({
  args: process.env.PW_GPU ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000 });
await context.addInitScript(() => localStorage.setItem('mehdi.opening', 'auto'));
const page = await context.newPage();
if (throttle > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: throttle });
await page.goto(base + '/');
await page.evaluate(() => {
  const w = window;
  w.__gaps = [];
  w.__slow = [];
  let last = performance.now();
  const f = (now) => {
    w.__gaps.push(now - last);
    // Where on the opening's own clock a long gap fell.
    if (now - last > 100) w.__slow.push(`${(now - last).toFixed(0)} ms at ${document.querySelector('.cin')?.getAttribute('data-time') ?? '-'} s`);
    last = now;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
const started = Date.now();
await page.getByRole('button', { name: 'New Game' }).click();
await page.waitForSelector('.cin');
const ready = page.getByRole('button', { name: /Click to enter|Tap to begin/ }).waitFor({ timeout: 120_000 }).then(() => (Date.now() - started) / 1000);
await page.waitForTimeout(seconds * 1000);
const gaps = await page.evaluate(() => window.__gaps);
const slow = await page.evaluate(() => window.__slow);
const time = await page.locator('.cin').getAttribute('data-time');
const loaded = await Promise.race([ready, new Promise((r) => setTimeout(() => r(null), 1))]);
const sorted = [...gaps].sort((a, b) => a - b);
const pct = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))].toFixed(1);
console.log(
  `${width}x${height} cpu x${throttle}: ${gaps.length} frames in ${seconds} s, median ${pct(0.5)} ms, p99 ${pct(0.99)} ms, worst ${sorted.at(-1).toFixed(0)} ms; ` +
    `gaps over 50 ms: ${gaps.filter((g) => g > 50).length}, over 100 ms: ${gaps.filter((g) => g > 100).length}, over 250 ms: ${gaps.filter((g) => g > 250).length}; ` +
    `cinematic clock at the end: ${time} s (wall ${seconds} s); village ready screen reached after ${loaded === null ? 'not yet' : loaded.toFixed(1) + ' s'}`,
);
if (slow.length) console.log('  gaps over 100 ms: ' + slow.join('; '));
await browser.close();
