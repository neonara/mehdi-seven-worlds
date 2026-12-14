/**
 * Screenshots and performance figures from the production build, on the real GPU.
 *   npm run build && node tools/measure.mjs <output-dir> [--only=desktop,software]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';

const out = resolve(process.argv[2] ?? 'test-results/measure');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
await mkdir(out, { recursive: true });

// The level layout is TypeScript, so it is loaded through Vite rather than copied here.
const loader = await createServer({ server: { middlewareMode: true, ws: false }, logLevel: 'error' });
const { BUILDINGS } = await loader.ssrLoadModule('/src/levels/level01/level01.config.ts');
const { toWorld } = await loader.ssrLoadModule('/src/levels/level01/structures.ts');
await loader.close();

const at = (id, x, z) => {
  const b = BUILDINGS.find((b) => b.id === id);
  return toWorld(b, x, typeof z === 'function' ? z(b) : z);
};
const look = (from, to, pitch = 0) => ({ from, yaw: Math.atan2(from.x - to.x, from.z - to.z), pitch });

const VIEWS = {
  '01-spawn': null,
  '02-gate': look({ x: -21, z: 4 }, { x: -31, z: 4 }),
  '03-square': look({ x: -12, z: 6 }, { x: 8, z: -9 }),
  '04-house-a': look(at('house-a', 5, 12), at('house-a', 0, 0)),
  '05-house-a-inside': look(at('house-a', 1.5, 2.6), at('house-a', -1.5, -3)),
  '06-garage': look(at('garage', 3, 13), at('garage', 0, 0)),
  '07-garage-inside': look(at('garage', 1, 3.2), at('garage', -1.5, -4)),
  '08-church': look(at('church', 9, 22), at('church', -1, 0), 0.2),
  '09-church-inside': look(at('church', 2, 5.6), at('church', 0, -6), 0.08),
  '10-south': look({ x: 8, z: 8 }, { x: -2, z: 20 }),
  '11-house-b-inside': look(at('house-b', -0.6, 2.4), at('house-b', 0.6, -2)),
  '12-pews': look(at('church', 0.2, 3.6), at('church', 0, -6)),
  '13-rear-gate': look({ x: 24, z: -23 }, { x: 24, z: -30 }),
  '14-main-street': look({ x: -17, z: 2 }, { x: 0, z: 3 }),
  '15-car': look({ x: -19, z: 8 }, { x: -24, z: 11 }, -0.1),
};

const server = await preview({ preview: { port: 4319, host: '127.0.0.1' }, logLevel: 'error' });
const BASE = 'http://127.0.0.1:4319/?debug';
const GPU = ['--use-angle=gl', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
const SOFTWARE = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const DESKTOP = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };

const fps = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        let frames = 0;
        let start;
        const tick = (now) => {
          start ??= now;
          frames++;
          if (now - start < 3000) requestAnimationFrame(tick);
          else done(Math.round(((frames - 1) * 10000) / (now - start)) / 10);
        };
        requestAnimationFrame(tick);
      }),
  );

/** `network` is { mbps, latencyMs } to imitate a slower connection. */
async function run(name, { args = GPU, options = DESKTOP, quality, views = [], shots = true, network }) {
  if (only && !only.some((o) => name.startsWith(o))) return null;
  const browser = await chromium.launch({ args });
  const page = await browser.newPage(options);
  page.setDefaultTimeout(120_000);
  const problems = [];
  const bytes = {};
  const pending = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => {
    // Textures unpacked from a GLB come back as blob: URLs; they are not downloads.
    if (r.url().startsWith('blob:')) return;
    if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
    pending.push(
      r.body().then((body) => {
        const type = r.url().match(/\.(js|css|webp|glb)(\?|$)/)?.[1] ?? 'html';
        bytes[type] = (bytes[type] ?? 0) + body.length;
      }, () => {}),
    );
  });
  if (network) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: network.latencyMs,
      downloadThroughput: (network.mbps * 1e6) / 8,
      uploadThroughput: (network.mbps * 1e6) / 8,
    });
  }

  await page.goto(BASE + (quality ? `&quality=${quality}` : ''));
  const started = Date.now();
  await page.getByRole('button', { name: 'New Game' }).click();
  const button = options.hasTouch ? 'Tap to begin' : 'Click to enter';
  await page.getByRole('button', { name: button }).waitFor();
  const loadMs = Date.now() - started;
  await page.getByRole('button', { name: button }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  await Promise.all(pending);

  const rows = [];
  for (const [view, pose] of views) {
    if (pose) {
      await page.evaluate(({ from, yaw, pitch }) => window.__game.setPose(from.x, from.z, yaw, pitch), pose);
    }
    await page.waitForTimeout(1200);
    const rate = await fps(page);
    const stats = await page.evaluate(() => window.__renderStats());
    rows.push({ view, fps: rate, ...stats });
    if (shots) await page.screenshot({ path: `${out}/${name}-${view}.png` });
  }
  await browser.close();
  return { name, loadMs, bytes, rows, problems };
}

const all = Object.entries(VIEWS);
const pick = (pattern) => all.filter(([v]) => pattern.test(v));
const runs = [];
for (const [name, config] of [
  ['desktop-high', { quality: 'high', views: all }],
  ['desktop-low', { quality: 'low', views: pick(/03|05|12/) }],
  ['phonesize-auto', { options: PHONE, views: pick(/03|12|14/) }],
  ['software-auto', { args: SOFTWARE, views: pick(/01|03|05|12|14/) }],
  ['software-high', { args: SOFTWARE, quality: 'high', views: pick(/03/), shots: false }],
  ['net-20mbps', { quality: 'high', network: { mbps: 20, latencyMs: 40 } }],
  ['net-5mbps', { quality: 'high', network: { mbps: 5, latencyMs: 100 } }],
  ['net-5mbps-low', { quality: 'low', network: { mbps: 5, latencyMs: 100 } }],
]) {
  const result = await run(name, config);
  if (!result) continue;
  runs.push(result);
  const total = Object.values(result.bytes).reduce((a, b) => a + b, 0);
  console.log(`\n${name}  ready ${result.loadMs} ms  total ${(total / 1e6).toFixed(2)} MB  problems: ${result.problems.length ? result.problems.slice(0, 5) : 'none'}`);
  console.log('  ' + Object.entries(result.bytes).map(([k, v]) => `${k} ${(v / 1e6).toFixed(2)}`).join(', '));
  for (const v of result.rows) console.log(`  ${v.view.padEnd(20)} ${v.calls} calls  ${v.triangles} tris  ${v.fps} fps`);
  if (result.rows[0]) console.log('  ' + result.rows[0].renderer.slice(0, 90));
}
await server.close();
await writeFile(`${out}/report.json`, JSON.stringify(runs, null, 2));
