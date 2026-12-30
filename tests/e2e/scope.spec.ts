/** The bazooka's scope and the headshot, in the production build. Automated: not a human playtest or a real phone. */
import { expect, test, type Page } from '@playwright/test';

const SHOTS = process.env.SHOTS;
async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('mehdi.opening', 'never'); });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__held && window.__bugs && window.__watcher, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  if (!touch) await page.mouse.move(640, 360);
  await page.waitForFunction(() => 'bazooka' in window.__held!.guns());
  await page.evaluate(() => {
    const s = window.__story!;
    s.setState({ story: { ...s.getState().story, items: ['flashlight', 'fuse', 'canister'], radioHeard: true, weapon: true } as never });
    for (const b of window.__bugs!.list()) window.__score!.getState().add(b.kind, b.id);
    window.__arsenal!.getState().collect('bazooka');
    window.__loadout!.getState().choose(3);
    window.__game!.setPose(-20, 4, -Math.PI / 2, 0);
  });
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 3, to: null, left: 0 });
}
/** Stands the Watcher `away` metres in front, held by the freeze, and puts the aim `down` metres below the middle of its head. */
async function face(page: Page, away: number, down: number) {
  await page.evaluate((d) => window.__watcher!.place(-20 + d, 4, Math.PI / 2), away);
  await page.keyboard.press('g');
  await expect.poll(() => page.evaluate(() => window.__watcher!.get().frozen)).toBeGreaterThan(0);
  await page.waitForTimeout(150);
  await page.evaluate((d) => {
    const h = window.__watcher!.head();
    const g = window.__game!.getState();
    const x = h.x - g.x;
    const z = h.z - g.z;
    window.__game!.setPose(g.x, g.z, Math.atan2(-x, -z), Math.atan2(h.y - d - g.eye, Math.hypot(x, z)));
  }, down);
}
const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());
const kit = (page: Page) => page.evaluate(() => window.__arsenal!.getState().a.bazooka);

test('hold right click for the scope; a headshot kills the Watcher outright', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await enter(page);
  await page.waitForTimeout(500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/s1-hip.png` });
  const wide = await page.evaluate(() => window.__game!.getState().fov);
  await face(page, 13, 0);
  await page.mouse.down({ button: 'right' });
  const glass = page.getByTestId('scope');
  await expect(glass).toHaveAttribute('data-head', 'true');
  await expect.poll(() => page.evaluate(() => window.__game!.getState().fov)).toBeLessThan(wide / 3);
  await expect(page.getByTestId('scope-range')).toHaveText(/^1[23] m$/);
  await expect(page.locator('.crosshair')).toHaveCount(0);
  await expect(page.getByTestId('hits-left')).toHaveText('Dies in 1 headshot or 3 rockets');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/s2-scope.png` });
  await page.mouse.down(); await page.mouse.up();
  await expect(page.locator('.headshot')).toHaveText('Headshot');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/s3-headshot.png` });
  await expect.poll(() => page.evaluate(() => window.__story!.getState().story.foesDown)).toContain('watcher');
  await page.keyboard.press('r');
  // Reloading takes the eye from the glass, and it goes back while the button is still held.
  await expect(glass).toHaveCount(0);
  await expect.poll(async () => (await kit(page)).mag).toBe(1);
  await expect(glass).toHaveCount(1);
  await page.mouse.up({ button: 'right' });
  await expect(glass).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__game!.getState().fov)).toBeCloseTo(wide, 0);
  expect(problems).toEqual([]);
});

test('a rocket to the chest is not a headshot, and the pipe has no scope', async ({ page }) => {
  await enter(page);
  await face(page, 12, 0.75);
  await page.mouse.down({ button: 'right' });
  await expect(page.getByTestId('scope')).toHaveAttribute('data-head', 'false');
  await page.mouse.down(); await page.mouse.up();
  await expect.poll(async () => (await watcher(page)).resolve).toBe(60);
  await expect(page.locator('.headshot')).toHaveCount(0);
  await page.keyboard.press('1');
  await expect(page.getByTestId('scope')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 0, to: null, left: 0 });
  await expect(page.getByTestId('scope')).toHaveCount(0);
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test.describe(`touch ${viewport.width}`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport });
    test('Scope is a button, clear of the others, and turns on and off', async ({ page }) => {
      await enter(page, true);
      const button = page.locator('.touch-button.scope-button');
      await expect(button).toBeVisible();
      const boxes = await page.locator('.touch-button, .ammo, .vitals, .objective, .clock').evaluateAll((bs) => bs.map((b) => ({ n: b.className, r: b.getBoundingClientRect().toJSON() })));
      const mine = boxes.find((b) => b.n.includes('scope-button'))!.r;
      for (const { n, r } of boxes) if (!n.includes('scope-button')) expect(r.right <= mine.left || r.left >= mine.right || r.bottom <= mine.top || r.top >= mine.bottom, n).toBe(true);
      await button.tap();
      await expect(page.getByTestId('scope')).toBeVisible();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await page.evaluate(() => window.__watcher!.place(-8, 4, Math.PI / 2));
      await page.waitForTimeout(300);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/s4-touch-${viewport.width}.png` });
      await page.locator('.touch-button.fire').tap();
      await expect.poll(async () => (await kit(page)).mag).toBe(0);
      await button.tap();
      await expect(page.getByTestId('scope')).toHaveCount(0);
    });
  });
}
