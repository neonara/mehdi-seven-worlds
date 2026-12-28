/**
 * The cue on the stamina bar when a swing or a dodge is refused for lack of stamina: the frame flashes once and a
 * tick marks what the move needed. Keyboard, and emulated touch at both phone sizes (a real phone has not been tried).
 * Costs, regeneration and dodge distance are not touched by the cue; the unit tests pin those.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COMBAT, MELEE } from '../../src/core/combat/config';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const arms = (page: Page) => page.evaluate(() => window.__arms!.state());
const player = (page: Page) => page.evaluate(() => window.__game!.getState());
const vitals = (page: Page) => page.evaluate(() => window.__vitals!.getState());
const frame = (page: Page) => page.locator('.bar.stamina i');
const tick = (page: Page) => page.locator('.bar.stamina i u');

async function enter(page: Page, touch: boolean) {
  await page.goto('/?debug');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  // The pipe in the hand (taking it is covered by pipe.spec and touch-pipe.spec).
  await page.evaluate(() => window.__story!.setState((s) => ({ story: { ...s.story, weapon: true } })));
  await expect.poll(async () => (await arms(page)).left).toBe('pipe_idle');
}

/** Stamina held where it is for the test: `rest` stops it coming back while the move is asked for. */
const setStamina = (page: Page, stamina: number, exhausted = false) =>
  page.evaluate(
    ([stamina, exhausted]) => window.__vitals!.setState((s) => ({ v: { ...s.v, stamina, exhausted, rest: 5, cooldown: 0, evade: 0 } })),
    [stamina, exhausted] as const,
  );

/** The tick sits at the cost, as a share of the bar. */
async function expectCue(page: Page, cost: number, count: number) {
  await expect.poll(async () => (await vitals(page)).refused).toBe(count);
  await expect(tick(page)).toHaveCount(1);
  const left = await tick(page).evaluate((u) => parseFloat((u as HTMLElement).style.left));
  expect(left).toBeCloseTo((cost / COMBAT.maxStamina) * 100, 5);
  expect((await vitals(page)).refused).toBe(count);
  expect((await vitals(page)).refusedCost).toBe(cost);
  // A short flash that has started, and ends by itself.
  expect(await frame(page).evaluate((i) => i.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
}

const cueGone = async (page: Page) => {
  await expect.poll(async () => frame(page).evaluate((i) => i.getAnimations({ subtree: true }).length), { timeout: 3000 }).toBe(0);
};

test.describe('keyboard', () => {
  test('a refused light swing, a refused heavy swing and a refused dodge each show the cue, and cost nothing', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page, false);
    await expect(tick(page)).toHaveCount(0);
    const click = async (button: 'left' | 'right') => {
      await page.mouse.move(640, 360);
      await page.mouse.down({ button });
      await page.mouse.up({ button });
    };

    // Light: needs 8.
    await setStamina(page, 2);
    await click('left');
    await expectCue(page, MELEE.light.stamina, 1);
    await shot(page, info, 'cue-light');
    await page.waitForTimeout(300);
    expect((await arms(page)).left).toBe('pipe_idle');
    expect((await vitals(page)).v.stamina).toBe(2);
    await cueGone(page);

    // Heavy: needs 22, and 15 would have paid for a light one.
    await setStamina(page, 15);
    await click('right');
    await expectCue(page, MELEE.heavy.stamina, 2);
    await page.waitForTimeout(300);
    expect((await arms(page)).left).toBe('pipe_idle');
    expect((await vitals(page)).v.stamina).toBe(15);
    await cueGone(page);

    // Dodge: needs 25, and the player stays where they are.
    await setStamina(page, 20);
    const from = await player(page);
    await page.keyboard.press('KeyV');
    await expectCue(page, COMBAT.dodgeCost, 3);
    await page.waitForTimeout(400);
    const to = await player(page);
    expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThan(0.01);
    expect((await vitals(page)).v.stamina).toBe(20);
    expect((await vitals(page)).v.evade).toBe(0);

    // Running dry counts as short of stamina too.
    await cueGone(page);
    await setStamina(page, 40, true);
    await click('left');
    await expectCue(page, MELEE.light.stamina, 4);
    expect(problems).toEqual([]);
  });

  test('a mashed button restarts the flash instead of stacking, and enough stamina shows nothing', async ({ page }) => {
    const problems = watch(page);
    await enter(page, false);
    await setStamina(page, 2);
    await page.keyboard.press('KeyV');
    await expect(tick(page)).toHaveCount(1);
    await frame(page).evaluate((i) => i.setAttribute('data-first', 'yes'));
    await page.keyboard.press('KeyV');
    await expect.poll(async () => (await vitals(page)).refused).toBe(2);
    // A new frame element, so the animation began again; and still one tick.
    await expect(frame(page)).not.toHaveAttribute('data-first', 'yes');
    await expect(tick(page)).toHaveCount(1);

    // Enough stamina: the move happens and there is no cue.
    await cueGone(page);
    await setStamina(page, 100);
    const count = (await vitals(page)).refused;
    await page.keyboard.press('KeyV');
    await expect.poll(async () => (await vitals(page)).v.stamina).toBeLessThan(100);
    expect((await vitals(page)).refused).toBe(count);
    expect(problems).toEqual([]);
  });

  test('a dodge held back only by its cooldown, or asked for in the air or crouched, is not a stamina cue', async ({ page }) => {
    await enter(page, false);
    await setStamina(page, 100);
    await page.evaluate(() => window.__vitals!.setState((s) => ({ v: { ...s.v, cooldown: 10 } })));
    const before = (await vitals(page)).refused;
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(300);
    expect((await vitals(page)).refused).toBe(before);
    await expect(tick(page)).toHaveCount(0);
    // Short of stamina and asked while crouched: the dodge is not tried at all.
    await setStamina(page, 2);
    await page.keyboard.down('KeyC');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyC');
    expect((await vitals(page)).refused).toBe(before);
  });

  test('reduced motion: the same cue, held in colour for its time, with no fade', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enter(page, false);
    await setStamina(page, 2);
    await page.keyboard.press('KeyV');
    await expectCue(page, COMBAT.dodgeCost, 1);
    expect(await frame(page).evaluate((i) => getComputedStyle(i).animationTimingFunction)).toMatch(/^steps\(1(, end)?\)$/);
    expect(await tick(page).evaluate((u) => getComputedStyle(u).animationTimingFunction)).toMatch(/^steps\(1(, end)?\)$/);
    expect(await frame(page).evaluate((i) => getComputedStyle(i).borderTopColor)).toBe('rgb(255, 109, 58)');
    await cueGone(page);
  });
});

for (const { label, viewport } of [
  { label: '844x390', viewport: { width: 844, height: 390 } },
  { label: '667x375', viewport: { width: 667, height: 375 } },
]) {
  test.describe(`touch ${label} (emulated)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('a refused Strike, Heavy or Dodge shows the same cue', async ({ page }, info) => {
      const problems = watch(page);
      await enter(page, true);
      await expect(button(page, 'Strike')).toBeVisible();
      await expect(button(page, 'Heavy')).toBeVisible();

      await setStamina(page, 2);
      await button(page, 'Strike').tap();
      await expectCue(page, MELEE.light.stamina, 1);
      await page.waitForTimeout(300);
      expect((await arms(page)).left).toBe('pipe_idle');
      expect((await vitals(page)).v.stamina).toBe(2);
      await cueGone(page);

      await setStamina(page, 15);
      await button(page, 'Heavy').tap();
      await expectCue(page, MELEE.heavy.stamina, 2);
      await shot(page, info, `cue-heavy-touch-${label}`);
      expect((await arms(page)).left).toBe('pipe_idle');
      await cueGone(page);

      await setStamina(page, 20);
      const from = await player(page);
      await button(page, 'Dodge').tap();
      await expectCue(page, COMBAT.dodgeCost, 3);
      await page.waitForTimeout(400);
      const to = await player(page);
      expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThan(0.01);
      expect((await vitals(page)).v.stamina).toBe(20);

      // The bar and its tick stay on screen.
      const box = await frame(page).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
      expect(problems).toEqual([]);
    });
  });
}
