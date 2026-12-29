/** The opening film: what New Game plays for a player with nothing saved. (The drawn openings it replaced: cinematic*.spec.ts.) */
import { expect, test, type Page } from '@playwright/test';

// Nothing saved: what a new player gets.
const FRESH = { cookies: [], origins: [] };

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const cin = (page: Page) => page.locator('.cin');
const film = (page: Page) =>
  page.locator('video.cin-film').evaluate((v: HTMLVideoElement) => ({
    time: v.currentTime,
    paused: v.paused,
    muted: v.muted,
    volume: v.volume,
    src: v.currentSrc.split('/').pop(),
    size: [v.videoWidth, v.videoHeight],
  }));
const playing = (page: Page) => page.waitForFunction(() => window.__game?.getState().phase === 'playing');

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1600, height: 900 }, storageState: FRESH });

  test('New Game plays the film with its sound', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(cin(page)).toHaveAttribute('data-version', 'film');
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(1);
    expect(await film(page)).toMatchObject({ paused: false, muted: false, volume: 0.8, src: 'opening-film-1080.mp4', size: [1920, 1080] });
    expect(problems).toEqual([]);
  });

  test('Escape pauses it, the sound settings reach it, and a double Space skips to the village prompt', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?debug');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(0.5);
    await page.keyboard.press('Escape');
    await expect(cin(page)).toHaveAttribute('data-status', 'paused');
    const panel = page.getByRole('region', { name: 'Paused' });
    await expect.poll(async () => (await film(page)).paused).toBe(true);
    const held = (await film(page)).time;
    await page.waitForTimeout(800);
    expect((await film(page)).time).toBe(held);
    await panel.getByRole('button', { name: 'Sound on' }).click();
    expect((await film(page)).muted).toBe(true);
    await panel.getByRole('button', { name: 'Resume' }).click();
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(held + 0.3);

    await page.keyboard.press('Space');
    await expect(page.getByText('Press Space again to skip')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(cin(page)).toHaveAttribute('data-status', 'skipped');
    await expect.poll(async () => (await film(page)).paused).toBe(true);
    await page.locator('.cin-enter button').click({ timeout: 60_000 });
    await playing(page);
    // Skipped, the film's title was not seen: the game's own title card stays.
    await expect(page.getByText('MEHDI: THE SEVEN WORLDS')).toBeVisible();
    await expect(cin(page)).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('builds the village only in the film\'s black, not before', async ({ page }) => {
    await page.goto('/?from=64');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(66);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 30_000 });
    expect((await film(page)).time).toBeGreaterThanOrEqual(68.6);
  });

  test('holds its last frame, whose painted prompt is a real button into the game', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=157&debug');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(cin(page)).toHaveAttribute('data-status', 'ended', { timeout: 40_000 });
    const enter = page.getByRole('button', { name: 'Click to enter' });
    await expect(enter).toBeVisible({ timeout: 60_000 });
    await expect(enter).toBeFocused();
    // Hovered and focused, it must not paint over the film's last frame.
    await enter.hover();
    await page.waitForTimeout(400);
    expect(await enter.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await expect(page.locator('.cin-skip')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toHaveCount(0);
    expect((await film(page)).time).toBeGreaterThan(161);
    await enter.click();
    await playing(page);
    await expect(cin(page)).toHaveCount(0);
    // The film has just shown the game's title, so the village's own cards start with the world's.
    await expect(page.getByText('WORLD 1 — FORGOTTEN VILLAGE')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('MEHDI: THE SEVEN WORLDS')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('Watch the opening plays it and comes back to the title without starting the game', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=158');
    await page.getByRole('button', { name: 'Watch the opening' }).click();
    await expect(cin(page)).toHaveAttribute('data-handover', 'none');
    await expect(cin(page)).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('a film that cannot be loaded says so and lets the player go on', async ({ page }) => {
    await page.route('**/opening-film-*.mp4', (route) => route.abort());
    await page.goto('/');
    await page.getByRole('button', { name: 'New Game' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('could not be loaded');
    await alert.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
  });

  test('a video driver that crashes once does not end it: it opens again where it was', async ({ page }) => {
    await page.goto('/?from=30');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(31);
    await page.locator('video.cin-film').evaluate((v: HTMLVideoElement) => {
      Object.defineProperty(v, 'error', { value: { code: 3, message: 'test' }, configurable: true });
      v.dispatchEvent(new Event('error'));
      delete (v as { error?: unknown }).error;
    });
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(33);
    expect((await film(page)).time).toBeLessThan(60);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a browser that refuses sound without a press gets a button to play it', async ({ page }) => {
    await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      let refused = false;
      HTMLMediaElement.prototype.play = function () {
        if (refused) return play.call(this);
        refused = true;
        return Promise.reject(new DOMException('no gesture', 'NotAllowedError'));
      };
    });
    await page.goto('/?cinematic');
    await page.getByRole('button', { name: 'Play the opening' }).click();
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(0.5);
  });
});

test.describe('on a phone (emulated)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, storageState: FRESH });

  test('gets the light copy, whole on the screen, and a tap at the end begins the game', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=157&debug');
    await page.getByRole('button', { name: 'New Game' }).tap();
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(157);
    expect(await film(page)).toMatchObject({ src: 'opening-film-720.mp4', size: [1280, 720] });
    expect(await page.locator('video.cin-film').evaluate((v) => getComputedStyle(v).objectFit)).toBe('contain');
    await page.getByRole('button', { name: 'Tap to begin' }).tap({ timeout: 60_000 });
    await playing(page);
    await expect(cin(page)).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('stands still while the phone is upright', async ({ page }) => {
    await page.goto('/');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Watch the opening' }).dispatchEvent('click');
    await page.waitForTimeout(1500);
    expect((await film(page)).time).toBeLessThan(0.3);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => (await film(page)).time).toBeGreaterThan(0.5);
  });
});
