/**
 * The opening when things go wrong or the player's device asks for something different: a picture that will not load,
 * reduced motion, a phone held upright, a hidden page, and the village being built under it.
 */
import { expect, test, type Page } from '@playwright/test';

/** Console errors and page errors, leaving out the browser's own note about a request the test cut on purpose. */
function watch(page: Page, allow: RegExp[] = []) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !allow.some((a) => a.test(m.text())) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}
// The opening logs its own note when a picture cannot be loaded; that is on purpose.
const CUT = [/Failed to load resource/, /net::ERR_/, /The opening could not load/];
const time = (page: Page) => page.locator('.cin').getAttribute('data-time').then(Number);
const AUTO = {
  cookies: [],
  origins: [{ origin: 'http://127.0.0.1:4317', localStorage: [{ name: 'mehdi.opening', value: 'auto' }] }],
};

test.describe('a picture that cannot be loaded', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  for (const [file, from] of [
    ['mehdi-portrait', 0],
    ['mehdi-front', 26],
    ['mehdi-profile', 44],
    ['mehdi-rear', 114],
  ] as const) {
    test(`${file}: the opening says so and lets the player go on`, async ({ page }) => {
      const problems = watch(page, CUT);
      await page.route(`**/${file}.webp`, (route) => route.abort());
      await page.goto(`/?cinematic&from=${from}&version=nour`);
      const alert = page.getByRole('alert');
      await expect(alert).toBeVisible({ timeout: 40_000 });
      await expect(alert).toContainText('could not be loaded');
      await expect(alert).toContainText(`${file}.webp`);
      // The clock is held while it is up: nothing runs on behind it.
      const held = await time(page);
      await page.waitForTimeout(1200);
      expect(await time(page)).toBe(held);
      await alert.getByRole('button', { name: 'Continue' }).click();
      await expect(page.locator('.cin')).toHaveCount(0);
      expect(problems).toEqual([]);
    });
  }

  test('a picture that is slow, not lost, only makes the opening wait and then go on', async ({ page }) => {
    const problems = watch(page);
    await page.route('**/mehdi-front.webp', async (route) => {
      await new Promise((r) => setTimeout(r, 6000));
      await route.continue();
    });
    await page.goto('/?cinematic&from=26&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    // It reaches 27 s, where the front still is due, and waits there until the picture arrives.
    await expect.poll(() => time(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(27);
    await expect(page.locator('.cin-still img')).toHaveCount(1, { timeout: 30_000 });
    await expect.poll(() => time(page), { timeout: 15_000 }).toBeGreaterThan(28);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  /** The front still's size while the opening plays (the frozen review frame ignores this setting, on purpose). */
  const scaleFrom = async (page: Page, from: number) => {
    await page.goto(`/?cinematic&from=${from}&version=nour`);
    const front = page.locator('.cin-still:has(img[alt*="standing"])');
    await expect(front).toHaveCount(1, { timeout: 20_000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'paused');
    return front.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  };

  test('holds each picture at its starting size: no slow push', async ({ page }) => {
    // The front still is up from 27 to 47.5 s. Normally it grows between those two moments.
    const early = await scaleFrom(page, 31);
    const late = await scaleFrom(page, 45);
    expect(late).toBeGreaterThan(early + 0.01);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await scaleFrom(page, 45)).toBeCloseTo(await scaleFrom(page, 31), 5);
  });

  test('still plays, and still ends', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?cinematic&from=120&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await expect(page.locator('.cin')).toHaveCount(0, { timeout: 15_000 });
  });
});

test.describe('a phone held upright', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('holds the opening still until the phone is turned', async ({ page }) => {
    await page.goto('/?cinematic&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.waitForTimeout(1800);
    expect(await time(page)).toBeLessThan(0.3);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(() => time(page), { timeout: 15_000 }).toBeGreaterThan(1);
  });
});

test.describe('a hidden page', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('holds the opening and its sound, and goes on when the page is back', async ({ page }) => {
    await page.goto('/?cinematic&from=114&audiodebug&version=nour');
    await page.mouse.click(5, 300);
    await expect.poll(() => time(page)).toBeGreaterThan(114.5);
    const hide = (hidden: boolean) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await hide(true);
    await page.waitForTimeout(300);
    const held = await time(page);
    await expect.poll(() => page.evaluate(() => window.__audio?.stats().paused)).toBe(true);
    await page.waitForTimeout(1500);
    expect(await time(page)).toBe(held);
    await hide(false);
    await expect.poll(() => time(page)).toBeGreaterThan(held + 0.5);
    await expect.poll(() => page.evaluate(() => window.__audio?.stats().paused)).toBe(false);
  });
});

test.describe('the village under the opening', () => {
  test.use({ viewport: { width: 1280, height: 720 }, storageState: AUTO });

  test('is not built while the opening plays: it waits for the dark beat, then for nothing more', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=50&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    // Before the beat (53 s on the opening's clock) there is no scene yet.
    await page.waitForTimeout(500);
    expect(await time(page)).toBeLessThan(53);
    await expect(page.locator('canvas')).toHaveCount(0);
    // After it the scene is built under the opening, and the opening is still on top.
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 30_000 });
    expect(await time(page)).toBeGreaterThanOrEqual(53);
    await expect(page.locator('.cin')).toHaveCount(1);
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
    expect(problems).toEqual([]);
  });

  test('a skip at the start builds it at once', async ({ page }) => {
    await page.goto('/?version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
  });

  test('a second New Game in the same visit, with the village already built, goes straight on', async ({ page }) => {
    await page.goto('/?debug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click({ timeout: 60_000 });
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    await page.evaluate(() => window.__strike!(10_000, `t-${Math.random()}`));
    await expect(page.getByRole('heading', { name: 'YOU FELL' })).toBeVisible();
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    // The village is already there, so the ready screen is waiting under the opening.
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 15_000 });
  });
});

for (const [w, h, touch] of [
  [1920, 1080, false],
  [1280, 720, false],
  [844, 390, true],
  [667, 375, true],
] as const) {
  test.describe(`the opening in the game flow at ${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, storageState: AUTO });

    test('fills the screen, never scrolls, and keeps Skip on screen and easy to hit', async ({ page }) => {
      const problems = watch(page);
      await page.goto('/?version=nour');
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
      const m = await page.evaluate(() => {
        const cin = document.querySelector('.cin')!.getBoundingClientRect();
        const skip = document.querySelector('.cin-skip')!.getBoundingClientRect();
        return {
          cin: [cin.left, cin.top, cin.right, cin.bottom],
          skip: [skip.left, skip.top, skip.right, skip.bottom],
          scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        };
      });
      expect(m.cin).toEqual([0, 0, w, h]);
      expect(m.skip[0]).toBeGreaterThanOrEqual(0);
      expect(m.skip[2]).toBeLessThanOrEqual(w);
      expect(m.skip[3]).toBeLessThanOrEqual(h);
      expect(m.skip[3] - m.skip[1]).toBeGreaterThanOrEqual(44);
      expect(m.scroll[0]).toBeLessThanOrEqual(w);
      expect(m.scroll[1]).toBeLessThanOrEqual(h);
      expect(problems).toEqual([]);
    });
  });
}
