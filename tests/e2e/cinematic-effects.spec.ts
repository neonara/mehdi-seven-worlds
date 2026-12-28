/**
 * The revised opening's silent effects and its one action (added 20 December 2026): the pool breathes and leans towards
 * the pointer, a ring spreads from each light, a thread joins them, the door gives off a faint cold wash, and a tapped
 * light answers with a ring. None of it makes a sound or adds a word; none of it is drawn with reduced motion.
 */
import { expect, test, type Page } from '@playwright/test';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const frozen = async (page: Page, at: number, extra = '') => {
  await page.goto(`/?cinematic&at=${at}${extra}&version=nour`);
  await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
};

test.describe('effects, frozen at chosen seconds (1280x720)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('the pool breathes: resting at the start, swollen at its peak, never more than 2%', async ({ page }) => {
    const problems = watch(page);
    await frozen(page, 3);
    const scale = async () =>
      page.locator('.cin-pool').first().evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
    expect(await scale()).toBeCloseTo(1, 5);
    await frozen(page, 7); // 4 + 3 s = half a 6 s breath
    const peak = await scale();
    expect(peak).toBeGreaterThan(1.005);
    expect(peak).toBeLessThanOrEqual(1.0201);
    expect(problems).toEqual([]);
  });

  test('a faint cold wash as the door opens, and nowhere else', async ({ page }) => {
    await frozen(page, 55.6);
    const flash = page.locator('.cin-flash');
    await expect(flash).toHaveCount(1);
    expect(Number(await flash.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThanOrEqual(0.08);
    for (const at of [50, 54.9, 57, 80]) {
      await frozen(page, at);
      await expect(page.locator('.cin-flash')).toHaveCount(0);
    }
  });

  test('rings spread from the lights as they appear; the thread joins them and is gone before the lamp', async ({ page }) => {
    await frozen(page, 89.4);
    expect(await page.locator('.cin-ring').count()).toBeGreaterThan(0);
    await expect(page.locator('.cin-thread')).toHaveCount(1);
    await frozen(page, 99);
    const thread = await page.locator('.cin-thread').boundingBox();
    expect(thread!.width).toBeGreaterThan(1280 * 0.6); // light 1 at 18% to light 7 at 90%: 72% of the width
    await frozen(page, 111);
    await expect(page.locator('.cin-thread')).toHaveCount(0);
    await expect(page.locator('.cin-ring')).toHaveCount(0);
    await frozen(page, 30);
    await expect(page.locator('.cin-thread, .cin-ring, .cin-tap')).toHaveCount(0);
  });

  test('a light answers a tap with one ring, silently, and is not a control', async ({ page }) => {
    const problems = watch(page);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    await frozen(page, 99);
    const taps = page.locator('.cin-tap');
    await expect(taps).toHaveCount(7);
    const box = (await taps.nth(3).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await expect(taps.nth(3)).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.cin-pulse')).toHaveCount(0);
    const before = requests.length;
    await taps.nth(3).click();
    await expect(page.locator('.cin-pulse')).toHaveCount(1);
    await expect(taps.nth(3)).toHaveAttribute('data-taps', '1');
    await taps.nth(3).click();
    await expect(taps.nth(3)).toHaveAttribute('data-taps', '2');
    await expect(page.locator('.cin-pulse')).toHaveCount(1); // the ring restarts, it does not pile up
    // Not focusable and not in the reading order: Space, Tab and the skip are untouched.
    expect(await taps.nth(3).evaluate((el) => el.tabIndex)).toBe(-1);
    expect(await page.evaluate(() => document.activeElement?.closest('.cin-tap') ?? null)).toBeNull();
    // No new request: no sound, no picture.
    expect(requests.slice(before).filter((p) => /\.(mp3|ogg|wav|webp|png)$/.test(p))).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('before the lights appear, and once the first leaves for the lamp, nothing can be tapped', async ({ page }) => {
    for (const at of [60, 86, 112.5, 116]) {
      await frozen(page, at);
      await expect(page.locator('.cin-tap')).toHaveCount(0);
    }
  });

  test('the classic opening has none of it', async ({ page }) => {
    for (const at of [7, 55.6, 89.4, 99]) {
      await frozen(page, at, '&version=classic');
      await expect(page.locator('.cin-flash, .cin-thread, .cin-ring, .cin-tap')).toHaveCount(0);
      expect(
        await page.locator('.cin-pool').first().evaluate((el) => getComputedStyle(el).transform),
      ).toBe('none');
    }
  });
});

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });

  // The playing opening follows the preference; the frozen review frame (`&at=`) is a review aid and does not.
  test('draws no effect at all and offers no tap while it plays', async ({ page }) => {
    const problems = watch(page);
    const none = '.cin-flash, .cin-thread, .cin-ring, .cin-tap';
    for (const from of [5, 55.2, 88, 96]) {
      await page.goto(`/?cinematic&from=${from}&version=nour`);
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
      for (let i = 0; i < 5; i++) {
        await expect(page.locator(none)).toHaveCount(0);
        expect(await page.locator('.cin-pool').first().evaluate((el) => getComputedStyle(el).transform)).toBe('none');
        await page.waitForTimeout(250);
      }
    }
    expect(problems).toEqual([]);
  });

  test('the pool does not lean towards the pointer', async ({ page }) => {
    await page.goto('/?cinematic&from=20&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.mouse.move(1270, 710);
    await page.waitForTimeout(1500);
    const v = await page.locator('.cin-pool').first().evaluate((el) => getComputedStyle(el).translate);
    expect(v === 'none' || v === '0px' || v === '0px 0px').toBe(true);
  });
});

test.describe('while it plays', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('the pool and her portrait lean towards the pointer, and settle back to rest', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&from=20&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    const shift = (sel: string) =>
      page.locator(sel).first().evaluate((el) => {
        const v = getComputedStyle(el).translate;
        if (v === 'none') return [0, 0];
        const [x, y = '0px'] = v.split(' ');
        return [parseFloat(x), parseFloat(y)];
      });
    expect(await shift('.cin-pool')).toEqual([0, 0]);
    await page.mouse.move(1270, 710);
    await page.waitForTimeout(1600);
    const [px, py] = await shift('.cin-pool');
    expect(px).toBeGreaterThan(5);
    expect(py).toBeGreaterThan(5);
    expect(px).toBeLessThanOrEqual(720 * 0.02 + 0.5); // at most 2% of the shorter side
    const [nx] = await shift('.cin-nour');
    expect(nx).toBeGreaterThan(0);
    expect(nx).toBeLessThan(px);
    expect(problems).toEqual([]);
  });

  test('tapping a light while it plays does not pause, skip or stop the opening', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&from=96&version=nour');
    await expect(page.locator('.cin-tap')).toHaveCount(7, { timeout: 10_000 });
    await page.locator('.cin-tap').nth(2).click();
    await expect(page.locator('.cin-pulse')).toHaveCount(1);
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    const t0 = Number(await page.locator('.cin').getAttribute('data-time'));
    await page.waitForTimeout(1200);
    expect(Number(await page.locator('.cin').getAttribute('data-time'))).toBeGreaterThan(t0 + 0.5);
    expect(problems).toEqual([]);
  });
});

test.describe('on a phone (844x390, touch)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('the lights can be tapped with a thumb', async ({ page }) => {
    await frozen(page, 99);
    const taps = page.locator('.cin-tap');
    await expect(taps).toHaveCount(7);
    const first = (await taps.nth(0).boundingBox())!;
    const second = (await taps.nth(1).boundingBox())!;
    expect(first.width).toBeGreaterThanOrEqual(44);
    expect(second.x - first.x).toBeGreaterThan(30); // neighbours do not overlap into one target
    await taps.nth(5).tap();
    await expect(page.locator('.cin-pulse')).toHaveCount(1);
  });
});
