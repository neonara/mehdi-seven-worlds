/** World 2's boat, used with real keys on the game's own clock: shown on the map, too dear, bought, saved, and across to the island. */
import { expect, test } from '@playwright/test';
import { PEOPLE } from '../../src/levels/level02/choir/street.config';
import { PLACES } from '../../src/levels/level02/choir/waiting';
import { BOAT, LANDING, MOORING } from '../../src/levels/level02/boat/boat.config';
import { BOAT_LINES, BOAT_PIN, PROMPTS } from '../../src/levels/level02/quest/text';

test('the boat is on the map, costs 700 points, stays his after a reload, and takes him to the island', async ({ page }, info) => {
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
    // From the page's own clock: the steps below run it ahead of the real one.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 120_000);
  };
  const steps = async (seconds: number) => {
    for (let t = 0; t < seconds * 30; t++) await page.clock.runFor(1000 / 30);
  };
  const atBoat = () => page.evaluate(([x, z]) => window.__harbour!.place(x, z, 0), [MOORING.x, MOORING.z + 1.6]);
  const free = (ids: string[]) => page.evaluate((ids) => ids.forEach((id) => window.__harbour!.quest.getState().free(id)), ids);

  await enter('Play');
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, bottles: ['b1'], lantern: true, office: true, beacon: true } })));
  await free(PEOPLE.slice(0, 6).map((p) => p.id));
  // Whoever is free waits on the quay by the boat and cannot be walked through; the place of one not yet free is empty.
  const nearest = async (id: string) => {
    await page.evaluate(([x, z]) => window.__harbour!.place(x, z, 0), [PLACES[id].x, PLACES[id].z + 1.5]);
    await page.keyboard.down('w');
    await steps(0.9);
    await page.keyboard.up('w');
    return (await page.evaluate(() => window.__harbour!.body.z)) - PLACES[id].z;
  };
  expect(await nearest('street-coat')).toBeGreaterThan(0.5);
  expect(await nearest('lifeboat-cap')).toBeLessThan(0.1);
  await atBoat();
  await steps(0.3);
  await expect(page.locator('.points')).toHaveText(/Points 600 · Freed 6 of 10/);
  await expect(page.locator('.prompt')).toContainText(PROMPTS.boat);
  await page.keyboard.press('e');
  await steps(0.2);
  await expect(page.locator('.notice')).toHaveText(BOAT_LINES.short(600));
  await page.keyboard.press('m');
  await steps(0.4);
  await expect(page.locator('.harbour-map')).toContainText(BOAT_PIN.sale);
  await expect(page.locator('.harbour-map .map-pin.wanted')).toHaveCount(3);
  await page.keyboard.press('m');

  await free([PEOPLE[6].id]);
  await steps(0.2);
  await expect(page.locator('.notice')).toHaveText(BOAT_LINES.enough);
  await page.keyboard.press('e');
  await steps(0.2);
  await expect(page.locator('.points')).toHaveText(/Points 0/);
  await expect(page.locator('.notice')).toHaveText(BOAT_LINES.bought);
  // Without the paraffin it does not leave.
  await page.keyboard.press('e');
  await steps(0.2);
  await expect(page.locator('.notice')).toHaveText(BOAT_LINES.fuel);

  await page.clock.resume();
  await enter('Continue');
  expect(await page.evaluate(() => window.__harbour!.quest.getState().q)).toMatchObject({ boat: true, sailed: false });
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, paraffin: true } })));
  await steps(0.4);
  await expect(page.locator('.objective')).toHaveText(BOAT_LINES.waits);
  await atBoat();
  await steps(0.3);
  await expect(page.locator('.prompt')).toContainText(PROMPTS.sail);
  await page.keyboard.press('e');
  await steps(BOAT.board + BOAT.cross / 2);
  const mid = await page.evaluate(() => ({ ...window.__harbour!.body }));
  expect(mid.z).toBeLessThan(-30);
  expect(mid.ground).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('crossing.png') });
  await steps(BOAT.cross / 2 + BOAT.land + 0.5);
  const on = await page.evaluate(() => ({ ...window.__harbour!.body }));
  expect(Math.hypot(on.x - LANDING.x, on.z - LANDING.z)).toBeLessThan(0.5);
  expect(on.ground).toBeCloseTo(LANDING.level, 1);
  // And he can walk off it.
  await page.keyboard.down('w');
  await steps(1);
  await page.keyboard.up('w');
  expect(await page.evaluate(() => window.__harbour!.body.z)).toBeLessThan(on.z - 1);
  expect(errors).toEqual([]);
});
