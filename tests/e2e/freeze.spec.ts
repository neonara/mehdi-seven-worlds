/** Killing every bug, freezing the Watcher and killing it, in the production build. Automated: not a human playtest or a real phone. */
import { expect, test, type Page } from '@playwright/test';

const SHOTS = process.env.SHOTS;
async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('mehdi.opening', 'never'); });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__held && window.__watcher && window.__bugs, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  if (!touch) await page.mouse.move(640, 360);
}
const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());
/** Kills the bugs by shooting each where it is put, in front of the player. */
async function killBugs(page: Page, touch = false) {
  await page.evaluate(() => { window.__arsenal!.getState().collect('rifle'); });
  await page.evaluate(() => window.__loadout!.getState().choose(2));
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 2, to: null });
  const ids = await page.evaluate(() => window.__bugs!.list().map((b) => b.id));
  for (const id of ids) {
    await page.evaluate((id) => {
      window.__game!.setPose(-20, 4, -Math.PI / 2, -0.32);
      window.__bugs!.place(id, -16, 4, Math.PI / 2);
    }, id);
    await expect(async () => {
      await page.evaluate((id) => {
        window.__arsenal!.setState((s) => ({ a: { ...s.a, rifle: { ...s.a.rifle, mag: 30 } } }) as never);
        window.__bugs!.place(id, -16, 4, Math.PI / 2);
      }, id);
      if (touch) await page.locator('.fire').tap();
      else { await page.mouse.down(); await page.waitForTimeout(250); await page.mouse.up(); }
      expect(await page.evaluate((id) => window.__bugs!.list().find((b) => b.id === id)!.state, id)).toBe('dead');
    }).toPass({ timeout: 60_000 });
  }
}

test('every bug dead: G freezes the Watcher for five seconds, the hits count down, and it dies for good', async ({ page }) => {
  await enter(page);
  await killBugs(page);
  await expect(page.locator('.notice')).toContainText('freeze the Watcher');
  await expect(page.getByTestId('power')).toContainText('press G');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/1-earned.png` });
  await page.evaluate(() => {
    const s = window.__story!;
    s.getState().takeWeapon();
    s.setState({ story: { ...s.getState().story, items: ['flashlight', 'fuse', 'gear'], flashlightOn: true } as never });
    window.__loadout!.getState().choose(0);
    window.__game!.setPose(-20, 4, -Math.PI / 2, 0);
  });
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 0, to: null, left: 0 });
  await page.evaluate(() => window.__watcher!.place(-18.2, 4, Math.PI / 2));
  await page.keyboard.press('g');
  await expect.poll(async () => (await watcher(page)).frozen).toBeGreaterThan(0);
  await expect(page.locator('.threat.frozen')).toContainText('Frozen');
  await expect(page.getByTestId('hits-left')).toHaveText('Dies in 10 hits or 7 heavy');
  await expect(page.getByTestId('power')).toContainText('Freeze in');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/2-frozen.png` });
  await page.mouse.down(); await page.mouse.up();
  await expect(page.getByTestId('hits-left')).toHaveText('Dies in 9 hits or 6 heavy');
  await page.evaluate(() => window.__watcher!.setResolve(10));
  await expect(page.getByTestId('hits-left')).toHaveText('Dies in 1 hit or 1 heavy');
  await page.waitForTimeout(500);
  await page.mouse.down(); await page.mouse.up();
  await expect(page.locator('.threat.dead')).toContainText('The Watcher is dead');
  if (SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${SHOTS}/3-dying.png` }); }
  await expect.poll(async () => (await watcher(page)).present).toBe(false);
  await expect(page.getByTestId('power')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.level01')!).story.foesDown)).toEqual(['watcher']);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  test('a Freeze button appears once every bug is dead, clear of the others', async ({ page }) => {
    await enter(page, true);
    await killBugs(page, true);
    const button = page.locator('.touch-button.freeze');
    await expect(button).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/4-touch.png` });
    const boxes = await page.locator('.touch-button').evaluateAll((bs) => bs.map((b) => ({ n: b.className, r: b.getBoundingClientRect().toJSON() })));
    const mine = boxes.find((b) => b.n.includes('freeze'))!.r;
    for (const { n, r } of boxes) if (!n.includes('freeze')) expect(r.right <= mine.left || r.left >= mine.right || r.bottom <= mine.top || r.top >= mine.bottom, n).toBe(true);
    await page.evaluate(() => {
      const s = window.__story!;
      s.setState({ story: { ...s.getState().story, items: ['flashlight', 'fuse', 'gear'] } as never });
      window.__game!.setPose(-20, 4, -Math.PI / 2, 0);
      window.__watcher!.place(-16, 4, Math.PI / 2);
    });
    await button.tap();
    await expect.poll(async () => (await watcher(page)).frozen).toBeGreaterThan(0);
  });
});
