/**
 * The ten-minute mission clock, Game Over and Retry, in the production build.
 * Saves are doctored through localStorage and Continue, the way a real player
 * would meet them, so that the whole path is tried.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const SAVE = 'mehdi.level01';
const CLOCK = 'mehdi.level01.clock';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });
const left = (page: Page) => page.evaluate(() => window.__story!.getState().left);
const clockText = (page: Page) => page.locator('.clock .time').innerText();

async function fresh(page: Page, { touch = false } = {}) {
  await page.goto('/?debug');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
}

async function skipIntro(page: Page, touch = false) {
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
}

/**
 * Leaves the page, as a player does (which saves), makes the saved run look as if
 * `seconds` had been played, and continues from it. The doctoring happens on the
 * title screen, where nothing writes a save, and a second load picks it up.
 */
async function continueAt(page: Page, seconds: number, { touch = false } = {}) {
  await page.reload();
  await page.evaluate(
    ([seconds, SAVE, CLOCK]) => {
      const save = JSON.parse(localStorage.getItem(SAVE as string)!);
      save.story.playSeconds = seconds;
      localStorage.setItem(SAVE as string, JSON.stringify(save));
      localStorage.setItem(CLOCK as string, String(seconds));
    },
    [seconds, SAVE, CLOCK] as const,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
}

test.describe('the mission clock', () => {
  test('stays at 10:00 through the opening, then runs, and stops for pause and journal', async ({ page }, info) => {
    const problems = watch(page);
    await fresh(page);
    // The opening is not play time.
    await page.waitForTimeout(2500);
    expect(await left(page)).toBe(600);
    await page.keyboard.press('Space');
    await expect(page.locator('.clock')).toBeVisible();
    expect(await clockText(page)).toMatch(/^(10:00|9:5\d)$/);
    await expect.poll(() => left(page), { timeout: 10_000 }).toBeLessThanOrEqual(597);
    await shot(page, info, 'clock-running');

    // Paused: not a second lost.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    const paused = await left(page);
    await page.waitForTimeout(3000);
    expect(await left(page)).toBe(paused);
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect.poll(() => left(page), { timeout: 10_000 }).toBeLessThan(paused);

    // The journal holds it too.
    await page.keyboard.press('KeyJ');
    await expect(page.locator('.journal')).toBeVisible();
    const held = await left(page);
    await page.waitForTimeout(2500);
    expect(await left(page)).toBe(held);
    await page.keyboard.press('KeyJ');
    expect(problems).toEqual([]);
  });

  test('is not reset by moving about, and keeps counting indoors', async ({ page }) => {
    await fresh(page);
    await skipIntro(page);
    const before = await left(page);
    // Into the garage and out again, by teleport (the clock should not care).
    await page.evaluate(() => window.__game!.setPose(27, 6, 0));
    await page.waitForTimeout(2200);
    await page.evaluate(() => window.__game!.setPose(-20, 4, 0));
    await page.waitForTimeout(1200);
    expect(await left(page)).toBeLessThanOrEqual(before - 3);
  });

  test('quitting and pressing Continue does not give the time back', async ({ page }) => {
    await fresh(page);
    await skipIntro(page);
    await page.waitForTimeout(4500);
    const shown = await left(page);
    expect(shown).toBeLessThanOrEqual(596);
    // The save was written at the start; only the clock record has the 4 seconds.
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await left(page)).toBeLessThanOrEqual(596);
    expect(await left(page)).toBeGreaterThanOrEqual(shown - 3);
  });

  test('a new game is the only way to get the ten minutes back', async ({ page }) => {
    await fresh(page);
    await skipIntro(page);
    await continueAt(page, 400);
    expect(await left(page)).toBeLessThanOrEqual(200);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart level' }).click();
    await page.getByRole('button', { name: 'Lose progress?' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await left(page)).toBe(600);
  });

  test('warns at 5:00, 2:00, 1:00 and 0:30, with the clock growing more urgent', async ({ page }, info) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await fresh(page);
    await skipIntro(page);
    // `at` is seconds played, 1.4 s before each warning is due.
    const cases = [
      { at: 600 - 300 - 1.4, word: '5 minutes left', level: 'low' },
      { at: 600 - 120 - 1.4, word: '2 minutes left', level: 'high' },
      { at: 600 - 60 - 1.4, word: '1 minute left', level: 'critical' },
      { at: 600 - 30 - 1.4, word: '30 seconds left', level: 'critical' },
    ];
    for (const { at, word, level } of cases) {
      await continueAt(page, at);
      await expect(page.locator('.clock .flag')).toHaveText(word, { timeout: 8000 });
      await expect(page.locator('.clock')).toHaveClass(new RegExp(level));
      await shot(page, info, `clock-warning-${level}-${Math.round(at)}`);
      await skipIntro(page).catch(() => {});
    }
    expect(problems).toEqual([]);
  });
});

test.describe('Game Over by time', () => {
  test('shows the summary, stops play, offers Retry and Main menu, and Retry starts again', async ({ page }, info) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await fresh(page);
    await skipIntro(page);
    // Something to show in the summary.
    await page.evaluate(() => {
      window.__story!.getState().speak([]);
    });
    await continueAt(page, 597.5);
    await expect(page.getByRole('heading', { name: "TIME'S UP" })).toBeVisible({ timeout: 10_000 });
    for (const label of ['Score', 'Survived', 'Watcher driven off', 'Objectives completed', 'Best score']) {
      await expect(page.locator('.summary')).toContainText(label);
    }
    await expect(page.locator('.summary')).toContainText('10:00');
    await page.waitForTimeout(1800);
    await shot(page, info, 'time-up');
    // Nothing goes on behind it.
    expect(await page.evaluate(() => window.__game!.getState().phase)).toBe('over');
    expect(await page.evaluate(([S, C]) => [localStorage.getItem(S), localStorage.getItem(C)], [SAVE, CLOCK])).toEqual([null, null]);
    await page.keyboard.press('KeyH');
    await page.keyboard.press('KeyE');

    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await left(page)).toBe(600);
    await expect(page.locator('.score')).toContainText('Score 0');
    expect(problems).toEqual([]);
  });

  test('Main menu leaves nothing to continue, and keeps the best score', async ({ page }) => {
    await fresh(page);
    await skipIntro(page);
    await page.evaluate(() => localStorage.setItem('mehdi.level01.best', '777'));
    await continueAt(page, 598);
    await expect(page.getByRole('heading', { name: "TIME'S UP" })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.summary')).toContainText('777');
    await page.getByRole('button', { name: 'Main menu' }).click();
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('mehdi.level01.best'))).toBe('777');
  });
});

for (const { label, viewport } of [
  { label: '844x390', viewport: { width: 844, height: 390 } },
  { label: '667x375', viewport: { width: 667, height: 375 } },
]) {
  test.describe(`touch ${label} (emulated)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the clock sits clear of every panel and button, and Game Over can be tapped through', async ({ page }, info) => {
      const problems = watch(page);
      await fresh(page, { touch: true });
      await skipIntro(page, true);
      await expect(page.locator('.clock')).toBeVisible();
      const boxes = await page
        .locator('.touch-button, .vitals, .objective, .clock')
        .evaluateAll((all) => all.map((e) => ({ name: (e.textContent || e.className).slice(0, 24), ...e.getBoundingClientRect().toJSON() })));
      for (const [i, a] of boxes.entries()) {
        expect(a.left >= 0 && a.top >= 0 && a.right <= viewport.width && a.bottom <= viewport.height, `${a.name} on screen`).toBe(true);
        for (const b of boxes.slice(i + 1)) {
          const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
          expect(apart, `${a.name} over ${b.name}`).toBe(true);
        }
      }
      await shot(page, info, `clock-touch-${label}`);

      await continueAt(page, 597.5, { touch: true });
      await expect(page.getByRole('heading', { name: "TIME'S UP" })).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(1800);
      await shot(page, info, `time-up-touch-${label}`);
      const retry = await page.getByRole('button', { name: 'Retry' }).boundingBox();
      const menu = await page.getByRole('button', { name: 'Main menu' }).boundingBox();
      for (const b of [retry!, menu!]) {
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.y + b.height).toBeLessThanOrEqual(viewport.height);
      }
      await page.getByRole('button', { name: 'Retry' }).tap();
      await page.getByRole('button', { name: 'Tap to begin' }).tap();
      await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
      expect(await left(page)).toBe(600);
      expect(problems).toEqual([]);
    });
  });
}
