/** The third weapon brings the dead Watcher back, in the production build. Automated: not a human playtest or a real phone. */
import { expect, test } from '@playwright/test';

const SHOTS = process.env.SHOTS;
test('taking the rifle, the third weapon, raises the dead Watcher: it comes into the church to fight', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/?debug');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('mehdi.opening', 'never'); });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__held && window.__bugs && window.__watcher, null, { timeout: 60_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await page.mouse.move(640, 360);
  await page.evaluate(() => {
    const s = window.__story!;
    s.setState({ story: { ...s.getState().story, items: ['flashlight', 'fuse', 'canister', 'gear', 'key'], installed: ['fuse', 'canister', 'gear'], generatorOn: true, churchOpen: true, radioHeard: true, weapon: true, foesDown: ['watcher'] } as never });
    for (const b of window.__bugs!.list()) window.__score!.getState().add(b.kind, b.id);
    window.__arsenal!.getState().collect('handgun');
  });
  await page.waitForTimeout(7000);
  expect((await page.evaluate(() => window.__watcher!.get())).present).toBe(false);
  // Beside the rifle in the church, looking at it.
  await page.evaluate(() => {
    // From inside the church (rotation -0.72), local (1.45, 1.5); the player stands a step nearer its aisle.
    const world = (x: number, z: number) => ({ x: 14 + x * Math.cos(-0.72) + z * Math.sin(-0.72), z: -16 - x * Math.sin(-0.72) + z * Math.cos(-0.72) });
    const at = world(1.45, 1.5);
    const me = world(0.2, 1.5);
    window.__game!.setPose(me.x, me.z, Math.atan2(me.x - at.x, me.z - at.z), -0.6);
  });
  await expect(page.locator('.prompt')).toContainText('Take the assault rifle');
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => window.__arsenal!.getState().a.rifle.owned)).toBe(true);
  await expect(page.locator('.notice')).toContainText('The Watcher is back');
  expect(await page.evaluate(() => window.__watcher!.get().resolve)).toBe(100);
  await expect.poll(async () => (await page.evaluate(() => window.__watcher!.get())).state, { timeout: 45_000, intervals: [100] }).toMatch(/chase|attack/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/r1-back.png` });
  await expect(page.locator('.threat')).toBeVisible();
  const log = await page.evaluate(() => { const w = window.__watcher!.get(); const g = window.__game!.getState(); return Math.hypot(w.x - g.x, w.z - g.z); });
  console.log('distance when it had seen the player', log.toFixed(1));
  // It reaches the player.
  await expect.poll(() => page.evaluate(() => window.__vitals!.getState().v.health), { timeout: 30_000 }).toBeLessThan(100);
  expect(problems).toEqual([]);
});
