/**
 * World 2's way out of the cannery: taking the paraffin lets the sea back in, three of the Choir rise out of it, and it is over at
 * the head of the steps. Run on the game's own clock, so that a slow computer changes nothing.
 */
import { expect, test, type Page } from '@playwright/test';

const FRAME = 1000 / 60;
async function run(page: Page, seconds: number) {
  for (let t = 0; t < seconds * 1000; t += FRAME) await page.clock.runFor(FRAME);
}
const now = (page: Page) =>
  page.evaluate(() => {
    const h = window.__harbour!;
    const { x, z, phase } = window.__game!.getState();
    const { q, checkpoint, sluiceShut } = h.quest.getState();
    return {
      x, z, phase, sluiceShut, wet: h.state.getState().wet, paraffin: q.paraffin, saved: checkpoint?.id,
      health: Math.round(Number(document.querySelector('[aria-label="Health"]')?.getAttribute('aria-valuenow'))),
      three: h.choir.c.members.filter((m) => m.group === 'cannery').map(({ id, state, rising, z }) => ({ id, state, rising, z })),
    };
  });

/** At the drum in the drained cannery, at low tide, the paraffin just taken with the key, and turned to the door. */
async function takeIt(page: Page) {
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('mehdi.worlds', '[1]'));
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10_000);
  await page.evaluate(() => {
    const h = window.__harbour!;
    h.clock.played = 5;
    h.quest.setState({ q: { ...h.quest.getState().q, bottles: ['b1'], lantern: true, office: true, beacon: true } });
    h.place(-25, -12.2, 0, 1.5);
  });
  await run(page, 0.2);
  await page.keyboard.down('KeyE');
  await run(page, 4.3);
  await page.keyboard.up('KeyE');
  expect((await now(page)).sluiceShut).toBe(true);
  await run(page, 20.5);
  await page.evaluate(() => window.__harbour!.place(-16, -10.4, 0, -0.9));
  await run(page, 0.2);
  await expect(page.locator('.prompt')).toContainText('paraffin');
  expect(await now(page)).toMatchObject({ wet: 'dry', health: 100 });
  await page.keyboard.press('KeyE');
  await run(page, 0.05);
  await page.evaluate(() => window.__harbour!.place(-16, -10.4, Math.PI, -0.9));
}

test.describe('the way out of the cannery', () => {
  test.setTimeout(180_000);

  test('the sea comes in, three rise, and walking for the door gets him out', async ({ page }, info) => {
    const problems: string[] = [];
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(e.message));
    await takeIt(page);
    expect(await now(page)).toMatchObject({ paraffin: true, saved: 'C3', sluiceShut: false });
    expect((await now(page)).three.every((m) => m.state === 'gone')).toBe(true);
    await run(page, 1);
    expect((await now(page)).wet).toBe('wading');
    expect((await now(page)).three.find((m) => m.id === 'floor')!.rising).toBeGreaterThan(0);
    await page.screenshot({ path: info.outputPath('01-rising.png') });
    await run(page, 0.95);
    // Nobody is touched in the first two seconds.
    expect((await now(page)).health).toBe(100);
    await run(page, 0.8);
    expect((await now(page)).three.map((m) => m.state)).toEqual(['here', 'here', 'here']);
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 40 && (await now(page)).z < 0; i++) await run(page, 0.5);
    await page.keyboard.up('KeyW');
    const out = await now(page);
    expect(out.z).toBeGreaterThanOrEqual(0);
    expect(out.wet).toBe('dry');
    expect(out.health).toBeGreaterThanOrEqual(60);
    expect(out.three.every((m) => m.state === 'gone')).toBe(true);
    // And they do not follow him, or come back.
    await run(page, 3);
    expect(await now(page)).toMatchObject({ health: out.health });
    expect((await now(page)).three.every((m) => m.state === 'gone')).toBe(true);
    expect(problems).toEqual([]);
  });

  test('taken there with little health left, he starts again at the door, paraffin in hand and nothing after him', async ({ page }) => {
    await takeIt(page);
    await page.evaluate(() => window.__vitals!.setState(({ v }) => ({ v: { ...v, health: 10 } })));
    for (let i = 0; i < 40 && (await now(page)).phase === 'playing'; i++) await run(page, 0.5);
    expect((await now(page)).phase).toBe('over');
    await page.evaluate(() => window.__harbour!.quest.getState().retry());
    await run(page, 0.2);
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await run(page, 4);
    const again = await now(page);
    expect(again).toMatchObject({ phase: 'playing', paraffin: true, wet: 'dry', health: 100 });
    expect(again.z).toBeCloseTo(1, 1);
    expect(again.three.every((m) => m.state === 'gone')).toBe(true);
  });
});
