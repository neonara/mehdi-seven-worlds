/**
 * The Watcher in the production build, behind `?watcher`. Its model is not approved
 * and so not in the build: these tests hand the page the trial copy.
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COMBAT } from '../../src/core/combat/config';
import { POINTS } from '../../src/core/combat/score';
import { WATCHER } from '../../src/levels/level01/watcher/watcher.config';

const MODEL = 'game_media/trials/watcher/watcher.glb';
const URL = '/?debug&watcher';
const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;

test.skip(!existsSync(MODEL), 'the trial model is not on this machine');

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const serveModel = (page: Page) =>
  page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: MODEL, contentType: 'model/gltf-binary' }));
const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());
const player = (page: Page) => page.evaluate(() => window.__game!.getState());
const vitals = (page: Page) => page.evaluate(() => window.__vitals!.getState().v);
const story = (page: Page) => page.evaluate(() => window.__story!.getState().story);
const pose = (page: Page, x: number, z: number, yaw: number) =>
  page.evaluate(([x, z, yaw]) => window.__game!.setPose(x, z, yaw), [x, z, yaw] as const);
const place = (page: Page, x: number, z: number, yaw: number) =>
  page.evaluate(([x, z, yaw]) => window.__watcher!.place(x, z, yaw), [x, z, yaw] as const);
const gap = async (page: Page) => {
  const [a, b] = await Promise.all([watcher(page), player(page)]);
  return Math.hypot(a.x - b.x, a.z - b.z);
};
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });

async function enter(page: Page, { touch = false, url = URL } = {}) {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
}

/** Carrying two components, which is when it starts to hunt. */
const startHunt = (page: Page, components = ['fuse', 'canister']) =>
  page.evaluate((components) => {
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', ...components] as typeof s.story.items, flashlightOn: true, radioHeard: true },
    }));
  }, components);

/** On open ground facing east, with the Watcher `ahead` metres away looking back. */
async function confront(page: Page, ahead: number) {
  await pose(page, 6, 2, EAST);
  await startHunt(page);
  await place(page, 6 + ahead, 2, WEST);
}

test('the normal game has the Watcher, from the model the build ships', async ({ page }) => {
  const problems = watch(page);
  const asked: number[] = [];
  page.on('response', (r) => r.url().endsWith('/assets/characters/watcher.glb') && asked.push(r.status()));
  // No flag and no help from the test: the shipped file.
  await enter(page, { url: '/?debug' });
  await startHunt(page);
  await expect.poll(async () => page.evaluate(() => window.__watcher !== undefined), { timeout: 30_000 }).toBe(true);
  expect(asked).toEqual([200]);
  expect(problems).toEqual([]);
});

test('?nowatcher leaves it out and never asks for its model', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('watcher.glb') && asked.push(r.url()));
  await enter(page, { url: '/?debug&nowatcher' });
  await startHunt(page);
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => window.__watcher)).toBeUndefined();
  expect(asked).toEqual([]);
});

test('a missing model is reported, not silently ignored', async ({ page }) => {
  await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ status: 404 }));
  await page.goto(URL);
  await page.getByRole('button', { name: 'New Game' }).click();
  await expect(page.getByRole('alert')).toContainText('watcher.glb');
});

test('every animation fits through a house door', async ({ page }) => {
  const problems = watch(page);
  await serveModel(page);
  await enter(page);
  const reach = await page.evaluate(() => window.__watcher!.reach());
  console.log(Object.entries(reach).map(([k, v]) => `${k} ${(v.halfWidth * 2).toFixed(2)}x${v.height.toFixed(2)}`).join('  '));
  expect(Object.keys(reach)).toHaveLength(9);
  for (const [clip, size] of Object.entries(reach)) {
    // Doors are 1.6 m wide and 2.4 m high.
    expect(size.halfWidth, `${clip} width`).toBeLessThan(0.7);
    expect(size.height, `${clip} height`).toBeLessThan(2.36);
  }
  expect(problems).toEqual([]);
});

test('it enters far away when the hunt starts, then sees, chases and strikes', async ({ page }, info) => {
  const problems = watch(page);
  await serveModel(page);
  await enter(page);
  await pose(page, 6, 2, EAST);
  expect((await watcher(page)).present).toBe(false);
  await startHunt(page);
  await expect.poll(async () => (await watcher(page)).present, { timeout: 60_000 }).toBe(true);
  expect(await gap(page)).toBeGreaterThanOrEqual(WATCHER.spawnDistance - 2);

  await place(page, 13, 2, WEST);
  await expect.poll(async () => (await watcher(page)).state).toBe('chase');
  await expect(page.locator('.threat')).toContainText('It has seen you');
  await expect(page.locator('.subtitle')).toContainText('Run!');
  await shot(page, info, 'chase');
  expect((await story(page)).timesSpotted).toBe(1);
  await expect.poll(async () => (await watcher(page)).state, { intervals: [50] }).toBe('attack');
  await shot(page, info, 'attack-warning');
  await expect.poll(async () => (await vitals(page)).health).toBeLessThanOrEqual(COMBAT.maxHealth - WATCHER.attack.damage);
  expect(problems).toEqual([]);
});

test('it brings you down: Game Over, and Retry starts the village again', async ({ page }) => {
  const problems = watch(page);
  await serveModel(page);
  await enter(page);
  await confront(page, 3);
  await expect(page.getByRole('heading', { name: 'YOU FELL' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await watcher(page)).present).toBe(false);
  expect((await vitals(page)).health).toBe(COMBAT.maxHealth);
  expect(problems).toEqual([]);
});

test('V as the swing lands avoids it and scores', async ({ page }) => {
  await serveModel(page);
  await enter(page);
  const before = await page.evaluate(() => window.__vitals!.getState().hits);
  // Press from inside the page, so the timing does not depend on the test's round trips.
  await page.evaluate(() => {
    const press = () => {
      const w = window.__watcher!.get();
      if (w.state === 'attack' && document.querySelector('.threat.striking')) {
        setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })), 350);
      } else requestAnimationFrame(press);
    };
    requestAnimationFrame(press);
  });
  await confront(page, 2);
  await expect(page.locator('.vitals')).toContainText(`+${POINTS.dodge}`, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__vitals!.getState().hits)).toBe(before);
});

test('you cannot walk through it', async ({ page }) => {
  await serveModel(page);
  await enter(page);
  await confront(page, 3);
  await page.keyboard.down('KeyW');
  let closest = Infinity;
  for (let i = 0; i < 25; i++) {
    await page.evaluate(() => window.__vitals!.getState().reset());
    closest = Math.min(closest, await gap(page));
    await page.waitForTimeout(80);
  }
  await page.keyboard.up('KeyW');
  expect(closest).toBeGreaterThan(0.7);
});

test('it cannot see through a house', async ({ page }) => {
  await serveModel(page);
  await enter(page);
  // Inside house A, crouched with the light off; it stands outside behind the back wall.
  await pose(page, -10, -14, 0);
  await startHunt(page);
  await page.keyboard.press('KeyF');
  await page.keyboard.down('KeyC');
  await place(page, -15, -22, Math.PI * 1.25);
  await page.waitForTimeout(3000);
  expect((await watcher(page)).state).not.toBe('chase');
  expect((await vitals(page)).health).toBe(COMBAT.maxHealth);
});

test.describe('on a phone', () => {
  for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport, isMobile: true, hasTouch: true });

      test('the warning shows and covers no control', async ({ page }, info) => {
        await serveModel(page);
        await enter(page, { touch: true });
        await confront(page, 7);
        await expect(page.locator('.threat p')).toBeVisible();
        const boxes = await page.evaluate(() =>
          [...document.querySelectorAll('.threat p, .touch-ui button, .objective, .vitals, .subtitle')].map((el) => {
            const r = el.getBoundingClientRect();
            return { name: el.closest('.threat') ? 'threat' : el.textContent!.slice(0, 20), x: r.x, y: r.y, right: r.right, bottom: r.bottom };
          }),
        );
        const warning = boxes.find((b) => b.name === 'threat')!;
        for (const b of boxes.filter((b) => b !== warning)) {
          const overlap = warning.x < b.right && b.x < warning.right && warning.y < b.bottom && b.y < warning.bottom;
          expect(overlap, `the warning covers ${b.name}`).toBe(false);
        }
        await shot(page, info, `phone-${viewport.width}x${viewport.height}`);
      });
    });
  }
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test(`the warning never lies over its face, ${viewport.width}x${viewport.height}`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize(viewport);
    await serveModel(page);
    await enter(page);
    let seen = 0;
    for (const [ahead, pitch] of [[1.3, 0], [1.3, 0.35], [1.3, -0.35], [2.5, 0], [5, 0.1]]) {
      await page.evaluate(() => window.__vitals!.getState().reset());
      await page.evaluate((pitch) => window.__game!.setPose(6, 2, -Math.PI / 2, pitch), pitch);
      await startHunt(page);
      await place(page, 6 + ahead, 2, WEST);
      // Every frame as it notices, closes in and draws back to strike.
      const frames = await page.evaluate(async () => {
        const out: { gap: number; said: string }[] = [];
        for (let i = 0; i < 90; i++) {
          await new Promise(requestAnimationFrame);
          const box = document.querySelector('.threat')?.getBoundingClientRect();
          const face = window.__watcher!.face();
          if (!box?.width || !face) continue;
          const dx = Math.max(box.left - face.x, face.x - box.right, 0);
          const dy = Math.max(box.top - face.y, face.y - box.bottom, 0);
          out.push({ gap: Math.hypot(dx, dy) - face.r, said: document.querySelector('.threat p')!.textContent! });
        }
        return out;
      });
      seen += frames.length;
      for (const f of frames) expect(f.gap, `${f.said} at ${ahead} m, pitch ${pitch}`).toBeGreaterThan(0);
    }
    expect(seen).toBeGreaterThan(100);
    expect(problems).toEqual([]);
  });
}
