/** World 2's help on the way to the paraffin: what the wheel says, what the lighthouse door says, and that the map is left clear. */
import { expect, test } from '@playwright/test';
import { LINES, WHEEL_HINTS } from '../../src/levels/level02/quest/text';

test('the wheel says what to do as the tide and the sluice change; the door says where the paraffin is; nothing covers the map', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('mehdi.worlds', '[1]'));
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
  const put = (played: number, x: number, z: number, yaw: number, feet: number) =>
    page.evaluate(([played, x, z, yaw, feet]) => {
      window.__harbour!.clock.played = played;
      window.__harbour!.place(x, z, yaw, feet);
    }, [played, x, z, yaw, feet]);
  const turn = async () => {
    const was = await page.evaluate(() => window.__harbour!.quest.getState().sluiceShut);
    await page.keyboard.down('KeyE');
    await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().sluiceShut), { timeout: 15_000 }).toBe(!was);
    await page.keyboard.up('KeyE');
    await page.waitForTimeout(200);
  };
  const says = page.locator('.notice');

  // Closed at high tide, against the advice; then as the line says.
  await put(160, -25, -12.4, 0, 1.5);
  await expect(says).toHaveText(WHEEL_HINTS.wait);
  await turn();
  await expect(says).toHaveText(WHEEL_HINTS.trapped);
  await page.evaluate(() => void (window.__harbour!.clock.played = 275));
  await turn();
  await expect(says).toHaveText(WHEEL_HINTS.now);
  await turn();
  await expect(says).toHaveText(WHEEL_HINTS.draining);
  await expect(says).toHaveText(WHEEL_HINTS.dry, { timeout: 40_000 });
  await put(5, -20, 12, 0, 1.5);
  await expect(says).toHaveCount(0);

  // The lighthouse door without fuel, and the map opened over it.
  await put(5, 0, -91, 0, 1.8);
  await expect(says).toHaveText(LINES.towerDoor);
  await page.screenshot({ path: info.outputPath('door.png') });
  await page.keyboard.press('KeyM');
  await expect(page.locator('.harbour-map')).toBeVisible();
  await expect(says).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('map.png') });
});
