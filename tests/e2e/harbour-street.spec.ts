/** World 2's fight on the harbour street, played with real clicks on the game's own clock: no pipe before the beacon, then one brought to their knees, freed, scored and saved. */
import { expect, test } from '@playwright/test';
import { FIGHT_HINTS } from '../../src/levels/level02/quest/text';

const STEP = 1000 / 60;

test('the pipe comes with the beacon; one is beaten, freed for 100 points, and stays free after a reload', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('mehdi.worlds', '[1]'));
  const enter = async (name: string) => {
    await page.goto('/?debug');
    await page.getByRole('button', { name: 'Worlds' }).click();
    await page.locator('.worlds li').nth(1).getByRole('button').click();
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
  };
  await enter('Play');
  await page.clock.pauseAt(Date.now() + 60_000);
  const quest = (more: object) =>
    page.evaluate((more) => {
      const { quest } = window.__harbour!;
      quest.setState((s) => ({ q: { ...s.q, bottles: ['b1'], lantern: true, office: true, ...more } }));
    }, more);

  // On the way to the beacon there is nothing in the left hand to hit with, and nobody on the street.
  await quest({});
  await page.evaluate(() => window.__harbour!.place(4, 12, 1.2));
  await page.clock.runFor(4000);
  await expect(page.locator('.points')).toHaveCount(0);
  expect(await page.evaluate(() => window.__harbour!.street.st.people.every((f) => f.doing === 'away'))).toBe(true);

  await quest({ beacon: true });
  let wait = 0;
  let clicks = 0;
  const seen = new Set<string>();
  for (let i = 0; i < 1500; i++) {
    await page.clock.runFor(STEP);
    const at = await page.evaluate(() => {
      const { street, body } = window.__harbour!;
      const near = street.st.people.map((f) => ({ doing: f.doing, light: f.light, x: f.x, z: f.z, d: Math.hypot(f.x - body.x, f.z - body.z), off: 9 }));
      const up = near.filter((f) => ['coming', 'reaching', 'spent', 'reeling'].includes(f.doing)).sort((a, b) => a.d - b.d)[0];
      const down = near.find((f) => f.doing === 'down');
      const to = down && (!up || up.d > 2.3 || down.light > 0.6) ? down : up;
      if (to) {
        const turn = Math.atan2(-(to.x - body.x), -(to.z - body.z)) - body.yaw;
        const by = Math.atan2(Math.sin(turn), Math.cos(turn));
        body.yaw += Math.max(-0.12, Math.min(0.12, by));
        to.off = Math.abs(by);
      }
      return { to, free: near.some((f) => f.doing === 'freed') };
    });
    if (at.free) break;
    wait--;
    if (!at.to) continue;
    if (!seen.has(at.to.doing)) {
      seen.add(at.to.doing);
      if (at.to.doing === 'coming') await expect(page.locator('.notice')).toHaveText(FIGHT_HINTS.pipe.keys);
      if (at.to.doing === 'down') await expect(page.locator('.notice')).toHaveText(FIGHT_HINTS.kneels.keys);
    }
    if (at.to.doing !== 'down' && at.to.d < 2.1 && at.to.off < 0.3 && wait <= 0) {
      wait = 38;
      await page.mouse.click(640, 300, { button: clicks++ % 3 ? 'left' : 'right' });
    }
  }
  expect([...seen]).toEqual(expect.arrayContaining(['coming', 'reeling', 'down']));
  await expect(page.locator('.points')).toHaveText(/Points 100/);
  await expect(page.locator('.notice')).toHaveText(FIGHT_HINTS.freed.keys);
  // Freeing them is not something the hand does: the pipe stays in it.
  await page.clock.runFor(150);
  expect(await page.evaluate(() => window.__carry!().left)).toMatch(/^pipe_/);
  await page.screenshot({ path: info.outputPath('freed.png') });

  // Saved as it happened: the beacon still burns, and whoever is free does not come back.
  await page.clock.resume();
  await enter('Continue');
  await expect(page.locator('.points')).toHaveText(/Points 100/);
  const again = await page.evaluate(() => ({ beacon: window.__harbour!.quest.getState().q.beacon, gone: window.__harbour!.street.st.people.filter((f) => f.doing === 'gone').length }));
  expect(again).toEqual({ beacon: true, gone: 1 });
  // With the paraffin in hand the pipe is put away; the points stay.
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, paraffin: true } })));
  await expect(page.locator('.hint')).not.toContainText('Click hit');
  await expect(page.locator('.points')).toHaveText(/Points 100/);
  expect(errors).toEqual([]);
});
