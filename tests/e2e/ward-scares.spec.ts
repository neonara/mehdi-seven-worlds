/**
 * World 3's three moments with the Matron, and the five lights that save him once. The rules are in ward-play.test.ts; these
 * see them in the browser: that she and the lights are really drawn, in front of him and with nothing in between.
 */
import { expect, test, type Page } from '@playwright/test';
import type { Quest } from '../../src/levels/level03/quest/quest';
import { MATRON, VIGIL } from '../../src/levels/level03/ward.config';
import { enter, PIPE, read, seed, shot, standAt, watch } from './ward';

const CHARTS: Partial<Quest> = { entered: true, register: true, keys: true, charts: ['chart1', 'chart2', 'chart3'] };
const BANDS = ['band-1', 'band-2', 'band-3', 'band-4', 'band-5'];
const health = (page: Page) => page.evaluate(() => window.__vitals!.getState().v.health);
const state = (page: Page) => page.evaluate(() => window.__ward!.live.matron?.state ?? null);
const until = (page: Page, want: string) => page.waitForFunction((s) => window.__ward!.live.matron?.state === s, want, { polling: 'raf' });

/** Into the wards with the story at `q`, and only the Matron on duty. */
async function begin(page: Page, q: Partial<Quest>, at: readonly [number, number, number], staff = true) {
  const problems = watch(page);
  await seed(page, [1, 2], PIPE);
  await enter(page);
  await page.keyboard.press('Space');
  await expect(page.locator('.bottle-card')).toHaveCount(0);
  await page.evaluate(([q, at]) => {
    const { store, place } = window.__ward!;
    place(...at);
    store.setState((s) => ({ q: { ...s.q, ...q } }));
  }, [q, at] as const);
  if (!staff) return problems;
  // Some of the staff are there from the start: she comes with the third chart, and the rest of them in the same step.
  await page.waitForFunction(() => !!window.__ward!.live.matron);
  await page.evaluate(() => { const { live } = window.__ward!; live.orderlies = live.orderlies.map((o) => ({ ...o, state: 'dead' as const })); });
  return problems;
}
const putMatron = (page: Page, as: object) => page.evaluate((as) => { const { live } = window.__ward!; live.matron = { ...live.matron!, path: [], goal: null, t: 0, ...as }; }, as);

/** Whether what the player sees now has the Matron in it: drawn, inside the picture, and nothing solid before her. */
async function watchForHer(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { sheIsSeen: () => boolean };
    w.sheIsSeen = () => {
      const { scene, camera, raycaster, pointer } = window.__three!();
      const m = window.__ward!.live.matron;
      if (!m) return false;
      const chest = camera.position.clone().set(m.x, 1.3, m.z).project(camera);
      if (chest.z > 1 || Math.abs(chest.x) > 0.95 || Math.abs(chest.y) > 0.95) return false;
      raycaster.setFromCamera(pointer.clone().set(chest.x, chest.y), camera);
      const first = raycaster.intersectObject(scene, true).find(({ object, distance }) => {
        // His own hands are not in the way, and neither is what can be seen through.
        const { material } = object as unknown as { material?: { transparent?: boolean } };
        for (let o: typeof object | null = object; o; o = o.parent) if (!o.visible) return false;
        return distance > 0.9 && (object as { isMesh?: boolean }).isMesh === true && !material?.transparent;
      });
      return !!first && Math.hypot(first.point.x - m.x, first.point.z - m.z) < 0.9;
    };
  });
  return () => page.waitForFunction(() => (window as unknown as { sheIsSeen: () => boolean }).sheIsSeen(), null, { polling: 100 });
}

test('Space closes a card and he does not jump; with no card he does', async ({ page }) => {
  const problems = await begin(page, {}, [0, 40, 0], false);
  const highest = () => page.evaluate(async () => {
    let most = 0;
    for (const end = performance.now() + 700; performance.now() < end;) { await new Promise(requestAnimationFrame); most = Math.max(most, window.__game!.getState().y); }
    return most;
  });
  expect(await highest()).toBe(0);
  const rises = highest();
  await page.keyboard.press('Space');
  expect(await rises).toBeGreaterThan(0.2);
  expect(problems).toEqual([]);
});

test('with the fuse in hand, he turns and she walks past the dispensary door', async ({ page }) => {
  const problems = await begin(page, CHARTS, [11.9, 12, -Math.PI / 2]);
  const seen = await watchForHer(page);
  await putMatron(page, { x: -12, z: 9, state: 'patrol' });
  await standAt(page, 'cabinet', -1.2, 0);
  await page.keyboard.press('KeyE');
  for (const d of [4, 1, 7]) await page.keyboard.press(`Digit${d}`);
  await expect(page.locator('.keypad')).toHaveCount(0);
  // Not behind his back: she waits for him to turn.
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__ward!.live.scares.pass)).toBe(false);
  await page.evaluate(() => window.__ward!.place(11.9, 12, Math.PI / 2));
  await page.waitForFunction(() => window.__ward!.live.scares.pass);
  await seen();
  await page.waitForFunction(() => window.__ward!.live.matron!.z < 12.3, null, { polling: 'raf' });
  await shot(page, 'pass');
  await page.waitForFunction(() => window.__ward!.live.matron!.z < 10.5);
  expect(await health(page)).toBe(100);
  expect(problems).toEqual([]);
});

/** He stands still in the corridor and she comes to listen over him. */
async function leanedOver(page: Page) {
  const problems = await begin(page, CHARTS, [1.2, 2, Math.PI]);
  const seen = await watchForHer(page);
  await putMatron(page, { x: 0, z: 7, state: 'listen' });
  await until(page, 'approach');
  await until(page, 'lean');
  await seen();
  expect(await page.evaluate(() => { const { x, z } = window.__game!.getState(); const m = window.__ward!.live.matron!; return Math.hypot(m.x - x, m.z - z); })).toBeLessThan(1.8);
  return problems;
}
test('he stands still: she leans over him, and goes', async ({ page }) => {
  const problems = await leanedOver(page);
  await page.waitForTimeout(1200);
  await shot(page, 'lean');
  await until(page, 'patrol');
  await page.waitForFunction(() => { const { x, z } = window.__game!.getState(); const m = window.__ward!.live.matron!; return Math.hypot(m.x - x, m.z - z) > 4; });
  expect(await health(page)).toBe(100);
  expect(problems).toEqual([]);
});
test('he takes a step while she leans over him: she strikes', async ({ page }) => {
  const problems = await leanedOver(page);
  await page.keyboard.down('KeyS');
  await until(page, 'windup');
  await page.keyboard.up('KeyS');
  await expect.poll(() => health(page)).toBe(100 - MATRON.damage);
  expect(problems).toEqual([]);
});

test('he reads the wall of Room 7, turns round, and she is in the doorway', async ({ page }) => {
  const problems = await begin(page, { ...CHARTS, fuse: true, power: true }, [-8, -23.6, Math.PI / 2]);
  const seen = await watchForHer(page);
  await read(page, 'room7', 1.6, 0);
  await until(page, 'stand');
  await page.waitForTimeout(500);
  expect(await state(page)).toBe('stand');
  await page.evaluate(() => window.__ward!.place(-8, -23.6, -Math.PI / 2));
  await seen();
  await shot(page, 'doorway');
  // Seen, she goes; and she is not there a second time.
  await until(page, 'patrol');
  await page.waitForFunction(() => window.__ward!.live.matron!.z > -19);
  await page.evaluate(() => window.__ward!.place(-8, -23.6, Math.PI / 2));
  await page.waitForTimeout(800);
  expect(await state(page)).not.toBe('stand');
  expect(await health(page)).toBe(100);
  expect(problems).toEqual([]);
});

/** How many of the five lights are drawn, and how big the largest one's glow is. */
const lights = (page: Page) =>
  page.evaluate((places) => {
    const glows: number[] = [];
    window.__three!().scene.traverseVisible((o) => {
      if (!(o as { isSprite?: boolean }).isSprite) return;
      const e = o.matrixWorld.elements;
      if (places.some((l) => Math.hypot(e[12] - l.x, e[13] - l.y, e[14] - l.z) < 0.05)) glows.push(o.scale.x);
    });
    return { lit: glows.length, glow: Math.max(0, ...glows) };
  }, VIGIL.lights);
/** One point of health left, and her next blow on its way. */
const deadly = (page: Page) =>
  page.evaluate(() => {
    const { x, z } = window.__game!.getState();
    window.__vitals!.getState().reset(1);
    const { live } = window.__ward!;
    live.matron = { ...live.matron!, x, z: z - 1, yaw: Math.PI, state: 'windup', t: 0, ring: null, path: [], goal: null };
  });
const ROOM7: Partial<Quest> = { ...CHARTS, fuse: true, power: true, room7: true };
const dead = (page: Page) => expect(page.getByRole('heading', { name: 'SHE HEARD YOU' })).toBeVisible();

test('the fifth wristband lights five lights in the theatre, and they save him once in each fight', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = await begin(page, { ...ROOM7, bands: BANDS.slice(0, 4) }, [-4, -18, 0]);
  await putMatron(page, { x: 0, z: 9, state: 'listen' });
  expect((await lights(page)).lit).toBe(0);
  await standAt(page, 'band-5', 0, 1.2);
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(() => window.__ward!.store.getState().q.bands.length)).toBe(5);

  await page.evaluate(() => window.__ward!.place(0, -28.2, 0));
  await expect(page.locator('.boss')).toBeVisible();
  const burning = await lights(page);
  expect(burning.lit).toBe(5);
  await shot(page, 'lights');

  await deadly(page);
  await expect(page.locator('.boss')).toHaveAttribute('data-open', 'true');
  expect(await health(page)).toBe(VIGIL.health);
  await expect(page.locator('.notice').filter({ hasText: 'They remembered me back.' })).toBeVisible();
  const flare = await lights(page);
  expect(flare.lit).toBe(5);
  expect(flare.glow).toBeGreaterThan(burning.glow * 1.5);
  await shot(page, 'flare');
  await expect.poll(async () => (await lights(page)).lit).toBe(0);
  expect(await page.evaluate(() => window.__game!.getState().phase)).toBe('playing');

  // Only once: the next such blow kills. Tried again, they burn for him again.
  await deadly(page);
  await dead(page);
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game!.getState().phase === 'playing');
  await page.evaluate(() => window.__ward!.place(0, -28.2, 0));
  await expect(page.locator('.boss')).toBeVisible();
  expect((await lights(page)).lit).toBe(5);
  expect(problems).toEqual([]);
});

test('with four wristbands there are no lights, and the same blow kills', async ({ page }) => {
  const problems = await begin(page, { ...ROOM7, bands: BANDS.slice(0, 4) }, [0, -28.2, 0]);
  await expect(page.locator('.boss')).toBeVisible();
  expect((await lights(page)).lit).toBe(0);
  await deadly(page);
  await dead(page);
  expect(problems).toEqual([]);
});
