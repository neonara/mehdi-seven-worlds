/** Buying the bazooka with points and firing it, in the production build. Automated: not a human playtest or a real phone. */
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SHOTS = process.env.SHOTS;
async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('mehdi.opening', 'never'); });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__held && window.__bugs, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  if (!touch) await page.mouse.move(640, 360);
  await page.waitForFunction(() => 'bazooka' in window.__held!.guns());
  await page.evaluate(() => window.__game!.setPose(-20, 4, -Math.PI / 2, -0.12));
}
/** Points by the only way there is: awards. */
const earn = (page: Page) => page.evaluate(() => {
  for (const id of ['a', 'b', 'c']) window.__score!.getState().add('objective', id);
});
const kit = (page: Page) => page.evaluate(() => window.__arsenal!.getState().a.bazooka);

test('600 points buy the bazooka with B; it kills a Shellback, reloads, and is there after Continue', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await enter(page);
  await page.keyboard.press('b');
  await expect(page.locator('.notice')).toContainText('costs 600 points');
  expect((await kit(page)).owned).toBe(false);
  await earn(page);
  await expect(page.getByTestId('shop')).toContainText('press B');
  await page.keyboard.press('b');
  await expect(page.locator('.score')).toContainText('Score 0');
  await expect(page.getByTestId('ammo')).toHaveAttribute('data-gun', 'bazooka');
  await expect(page.getByTestId('slots')).toContainText('Bazooka');
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 3, to: null, left: 0 });
  await page.waitForTimeout(600);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/b1-held.png` });
  await page.evaluate(() => { window.__bugs!.place('shellback-1', -11, 4, Math.PI / 2); window.__bugs!.place('crawler-1', -11, 5.5, 0); });
  // The frames themselves, as drawn: a screenshot takes longer than the explosion does.
  const frames = page.evaluate(async (on) => {
    const out: string[] = [];
    if (!on) return out;
    const canvas = document.querySelector<HTMLCanvasElement>('.game-canvas canvas')!;
    const t0 = performance.now();
    while (performance.now() - t0 < 1400) {
      await new Promise(requestAnimationFrame);
      out.push(canvas.toDataURL('image/jpeg', 0.8));
    }
    return out;
  }, !!SHOTS);
  await page.mouse.down(); await page.mouse.up();
  (await frames).forEach((f, i) => writeFileSync(`${SHOTS}/f${String(i).padStart(3, '0')}.jpg`, Buffer.from(f.split(',')[1], 'base64')));
  await expect.poll(() => page.evaluate(() => window.__bugs!.list().filter((b) => b.state === 'dead').map((b) => b.id).sort())).toEqual(['crawler-1', 'shellback-1']);
  await expect.poll(() => kit(page)).toEqual({ owned: true, mag: 0, reserve: 3 });
  await page.keyboard.press('r');
  await expect.poll(() => kit(page)).toEqual({ owned: true, mag: 1, reserve: 2 });
  await page.evaluate(() => window.__story!.getState().checkpoint());
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await expect(page.getByTestId('ammo')).toHaveAttribute('data-gun', 'bazooka');
  expect(problems).toEqual([]);
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test.describe(`touch ${viewport.width}`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport });
    test('Buy appears at 600 points, clear of the other buttons, and gives a Fire button', async ({ page }) => {
      await enter(page, true);
      await expect(page.locator('.touch-button.buy')).toHaveCount(0);
      await earn(page);
      await page.evaluate(() => {
        const s = window.__story!;
        s.setState({ story: { ...s.getState().story, items: ['flashlight'], weapon: true, supplies: ['supplies-house-a'] } as never });
        // Everything that can be on the screen at once: Freeze, and Heal for the hurt.
        for (const b of window.__bugs!.list()) window.__score!.getState().add(b.kind, b.id);
        window.__vitals!.getState().strike(30);
        // The widest message, and a gun in hand.
        s.getState().tell('You can now freeze the Watcher');
        window.__arsenal!.getState().collect('rifle');
        window.__loadout!.getState().choose(2);
      });
      await expect(page.locator('.touch-button.freeze')).toBeVisible();
      await expect(page.locator('.touch-button.heal')).toBeVisible();
      await expect(page.getByTestId('ammo')).toBeVisible();
      const buy = page.locator('.touch-button.buy');
      await expect(buy).toBeVisible();
      await expect(page.locator('.touch-button.light')).toBeVisible();
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/b7-touch-${viewport.width}.png` });
      const boxes = await page.locator('.touch-button').evaluateAll((bs) => bs.map((b) => ({ n: b.className, r: b.getBoundingClientRect().toJSON() })));
      const mine = boxes.find((b) => b.n.includes('buy'))!.r;
      for (const { n, r } of boxes) if (!n.includes('buy')) expect(r.right <= mine.left || r.left >= mine.right || r.bottom <= mine.top || r.top >= mine.bottom, n).toBe(true);
      const text = await page.locator('.ammo, .notice, .vitals, .objective, .clock, .subtitle').evaluateAll((es) => es.map((e) => ({ n: e.className, r: e.getBoundingClientRect().toJSON() })));
      for (const { n, r } of text) expect(r.right <= mine.left || r.left >= mine.right || r.bottom <= mine.top || r.top >= mine.bottom, `Buy over ${n}`).toBe(true);
      await buy.tap();
      await expect(buy).toHaveCount(0);
      await expect(page.locator('.touch-button.fire')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 3, to: null, left: 0 });
      await page.locator('.touch-button.fire').tap();
      await expect.poll(async () => (await kit(page)).mag).toBe(0);
    });
  });
}
