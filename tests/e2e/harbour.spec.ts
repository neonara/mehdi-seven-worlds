/**
 * World 2, Stage 2: the greybox can be entered from World select once World 1 is finished, walked down the cliff road,
 * read on the map, flooded by the tide and climbed to the lamp room; World 1's saves are never touched, and World 1
 * still starts afterwards. Screenshots are for the review.
 */
import { expect, test, type Page } from '@playwright/test';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(`failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}

const state = (page: Page) => page.evaluate(() => window.__game!.getState());

/** World 1 finished, and a World 1 clock to prove nothing in World 2 writes it. */
async function finishedWorld1(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('mehdi.worlds', '[1]');
    localStorage.setItem('mehdi.level01.clock', '123');
  });
}

async function enterHarbour(page: Page, button: string) {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  const world2 = page.locator('.worlds li').nth(1);
  await expect(world2).toContainText('The Drowned Lighthouse');
  await world2.getByRole('button').click();
  await page.getByRole('button', { name: 'Walk the greybox (Stage 2)' }).click();
  await expect(page.getByRole('heading', { name: 'The Drowned Lighthouse' })).toBeVisible();
  await page.getByRole('button', { name: button }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
}

test.describe('World 2 greybox, desktop', () => {
  test('walk down from the gate, read the tide and the map, flood the causeway, climb to the lamp room', async ({ page }, info) => {
    test.setTimeout(240_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');

    // On the cliff top, eyes 1.65 m above 6 m of ground; the World 1 HUD is not there.
    const start = await state(page);
    expect(start.ground).toBe(6);
    expect(start.eye).toBeCloseTo(6 + 1.65, 1);
    await expect(page.locator('.objective')).toHaveCount(0);
    await expect(page.locator('.tide')).toContainText('Low tide');
    await expect(page.getByText('World 2 · greybox for review (Stage 2)')).toBeVisible();
    await page.mouse.move(640, 360);
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath('01-gate.png') });

    // Down the cliff road: walking forward takes the ground down with it.
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await state(page)).z, { timeout: 60_000 }).toBeLessThan(24);
    await page.keyboard.up('KeyW');
    expect((await state(page)).ground).toBeCloseTo(1.2, 1);
    await page.screenshot({ path: info.outputPath('02-harbour-street.png') });

    await page.keyboard.press('KeyM');
    await expect(page.locator('.harbour-map')).toBeVisible();
    await expect(page.locator('.harbour-map')).toContainText('Low tide');
    await page.screenshot({ path: info.outputPath('03-map-low.png') });
    await page.keyboard.press('KeyM');

    // On the causeway at low tide: dry. At high tide: deep, the warning shows, and the current moves the player.
    await page.evaluate(() => window.__harbour!.place(-1, -30, 0, 0.5));
    await page.waitForTimeout(400);
    await expect(page.getByText('Get to higher ground')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('04-causeway-low.png') });
    await page.evaluate(() => {
      window.__harbour!.clock.played = 100 + 50 + 30;
    });
    await expect(page.getByText('Get to higher ground')).toBeVisible();
    await expect(page.locator('.tide')).toContainText('High tide');
    const swept = await state(page);
    await expect.poll(async () => Math.hypot((await state(page)).x - swept.x, (await state(page)).z - swept.z)).toBeGreaterThan(0.5);
    await page.screenshot({ path: info.outputPath('05-causeway-high.png') });
    await page.keyboard.press('KeyM');
    await expect(page.locator('.harbour-map')).toContainText('High tide');
    await page.screenshot({ path: info.outputPath('06-map-high.png') });
    await page.keyboard.press('KeyM');

    // The tower: the foot of the stair, then the lamp room twelve metres up.
    await page.evaluate(() => {
      window.__harbour!.clock.played = 10;
      window.__harbour!.place(0, -80, 0, 1.6);
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath('07-island-tower.png') });
    await page.evaluate(() => window.__harbour!.place(1.2, -94.4, 2.2, 1.6));
    await page.waitForTimeout(500);
    expect((await state(page)).ground).toBeCloseTo(1.5, 1);
    await page.screenshot({ path: info.outputPath('08-stair-foot.png') });
    await page.evaluate(() => window.__harbour!.place(1.6, -95.2, 2.6, 13));
    await page.waitForTimeout(500);
    const top = await state(page);
    expect(top.ground).toBeCloseTo(12, 1);
    // Standing in the lamp room, it stays there: nothing gives way under the feet.
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyW');
    expect((await state(page)).ground).toBeCloseTo(12, 1);
    await page.screenshot({ path: info.outputPath('09-lamp-room.png') });

    // Pausing in World 2 writes nothing of World 1's.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await expect(page.getByText('M map')).toBeVisible();
    expect(await page.evaluate(() => [localStorage.getItem('mehdi.level01'), localStorage.getItem('mehdi.level01.clock')])).toEqual([null, '123']);

    // Restart puts the player back at the gate.
    await page.getByRole('button', { name: 'Restart level' }).click();
    await page.getByRole('button', { name: 'Lose progress?' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect((await state(page)).ground).toBe(6);

    // And World 1 still starts as before, with its own HUD on flat ground.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toBeVisible();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !window.__harbour);
    await page.keyboard.press('Space');
    await expect(page.locator('.objective')).toBeVisible();
    expect((await state(page)).ground).toBe(0);
    await expect(page.locator('.tide')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 greybox, touch 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('shows only the controls World 2 has: move, look, run, jump, dodge, crouch, map, pause', async ({ page }, info) => {
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Tap to begin');
    for (const name of ['Run', 'Jump', 'Dodge', 'Crouch', 'Map', 'Pause']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    }
    for (const name of ['Use', 'Light', 'Journal', 'Strike', 'Heavy']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await page.screenshot({ path: info.outputPath('touch-gate.png') });
    await page.getByRole('button', { name: 'Map', exact: true }).tap();
    await expect(page.locator('.harbour-map')).toBeVisible();
    await page.screenshot({ path: info.outputPath('touch-map.png') });
    expect(problems).toEqual([]);
  });
});
