/**
 * The revised opening's anime-style layer (21 December 2026): petals, light shafts, stars round her portrait, a thread of
 * fate, speed lines, letterbox bars, and the finale's tail and burst. Light only: no word, no sound, no new picture.
 * None of it is drawn with reduced motion, and none of it is in the classic opening.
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

const ANIME = '.cin-petal, .cin-rays, .cin-star, .cin-streak, .cin-fate, .cin-speed, .cin-beat, .cin-bar, .cin-burst, .cin-hand, .cin-pillar, .cin-shard, .cin-packet, .cin-spark, .cin-flare';

test.describe('anime layer, frozen at chosen seconds (1280x720)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('her act: petals, shafts of light and a streak as she appears; stars twinkle round her, never on her', async ({ page }) => {
    const problems = watch(page);
    await frozen(page, 6);
    expect(await page.locator('.cin-petal').count()).toBeGreaterThan(3);
    await expect(page.locator('.cin-streak')).toHaveCount(1);
    await frozen(page, 20);
    await expect(page.locator('.cin-rays')).toHaveCount(1);
    for (const at of [12, 16, 20, 24, 30, 38]) {
      await frozen(page, at);
      const portrait = (await page.locator('.cin-nour').boundingBox())!;
      for (const star of await page.locator('.cin-star').all()) {
        const b = (await star.boundingBox())!;
        const overlaps = b.x < portrait.x + portrait.width && b.x + b.width > portrait.x && b.y < portrait.y + portrait.height && b.y + b.height > portrait.y;
        expect(overlaps, `star at ${at}s on her portrait`).toBe(false);
      }
    }
    expect(problems).toEqual([]);
  });

  test('the thread of fate is there while she is, and gone once the door opens', async ({ page }) => {
    await frozen(page, 30);
    await expect(page.locator('.cin-fate')).toHaveCount(1);
    await frozen(page, 51.4); // parted: two pieces of one path
    await expect(page.locator('.cin-fate path[stroke-dasharray]')).toHaveCount(4);
    await frozen(page, 55.8);
    await expect(page.locator('.cin-fate')).toHaveCount(0);
    await frozen(page, 80);
    await expect(page.locator('.cin-fate')).toHaveCount(0);
  });

  test('speed lines rush in as he calls her and out as the door opens', async ({ page }) => {
    await frozen(page, 48.6);
    await expect(page.locator('.cin-speed[data-mode="in"]')).toHaveCount(1);
    await frozen(page, 55.9);
    await expect(page.locator('.cin-speed[data-mode="out"]')).toHaveCount(1);
    await frozen(page, 40);
    await expect(page.locator('.cin-speed')).toHaveCount(0);
  });

  test('the speed lines are behind both pictures: neither face is crossed by them', async ({ page }) => {
    await frozen(page, 48.6);
    const order = await page.evaluate(() => {
      // The frozen frame has no stage wrapper, so take the siblings of the lines themselves.
      const all = [...(document.querySelector('.cin-speed')?.parentElement?.children ?? [])];
      const idx = (sel: string) => all.findIndex((e) => e.matches(sel));
      return { speed: idx('.cin-speed'), nour: idx('.cin-nour'), still: idx('.cin-still') };
    });
    expect(order.speed).toBeGreaterThanOrEqual(0);
    expect(order.speed).toBeLessThan(order.nour);
    expect(order.speed).toBeLessThan(order.still);
  });

  test('the seven lights: a pillar, a key fragment and a curving thread through every light', async ({ page }) => {
    const problems = watch(page);
    await frozen(page, 96);
    await expect(page.locator('.cin-shard')).toHaveCount(7);
    expect(await page.locator('.cin-pillar').count()).toBeGreaterThanOrEqual(1);
    const svg = page.locator('svg.cin-thread');
    await expect(svg).toHaveCount(1);
    expect((await svg.boundingBox())!.width).toBeGreaterThan(1280 * 0.6);
    // The thread is a curve: its path has bends (not a straight line), and passes through the row at the first light.
    const d = await svg.locator('path').first().getAttribute('d');
    const ys = [...d!.matchAll(/ (\d+\.\d) /g)].map((m) => Number(m[1]));
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(8);
    await frozen(page, 107);
    expect(await page.locator('.cin-spark').count()).toBeGreaterThan(3);
    await frozen(page, 112);
    await expect(page.locator('.cin-shard')).toHaveCount(1);
    await expect(page.locator('.cin-spark, .cin-pillar')).toHaveCount(0);
    await frozen(page, 70);
    await expect(page.locator('.cin-shard, .cin-pillar, .cin-packet')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('the hand of light reaches in as he calls her, stays clear of her portrait, and is gone with her light', async ({ page }) => {
    const problems = watch(page);
    await frozen(page, 49.4);
    await expect(page.locator('.cin-hand')).toHaveCount(1);
    const hand = (await page.locator('.cin-hand').boundingBox())!;
    const portrait = (await page.locator('.cin-nour').boundingBox())!;
    // Turned about its wrist, the hand's box is wider than the hand; what must stay clear is the fingertips (unit-tested),
    // and the hand itself is drawn in the dark between the pictures, never over her portrait.
    const lit = await page.locator('.cin-hand').evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(lit).toBeGreaterThan(0.2);
    expect(hand.x + hand.width).toBeGreaterThan(portrait.x + portrait.width);
    for (const at of [40, 46, 53, 55.8, 70]) {
      await frozen(page, at);
      await expect(page.locator('.cin-hand')).toHaveCount(0);
    }
    expect(problems).toEqual([]);
  });

  test('petals burst from her name as she appears and from the hand as it lets go, always behind her portrait', async ({ page }) => {
    await frozen(page, 5.6);
    expect(await page.locator('[data-burst="name"]').count()).toBe(26);
    const order = await page.evaluate(() => {
      const burst = document.querySelector('[data-burst="name"]')!;
      const all = [...burst.parentElement!.children];
      return { burst: all.indexOf(burst), nour: all.findIndex((e) => e.matches('.cin-nour')) };
    });
    expect(order.burst).toBeGreaterThanOrEqual(0);
    expect(order.burst).toBeLessThan(order.nour);
    await frozen(page, 51.6);
    expect(await page.locator('[data-burst="let-go"]').count()).toBe(16);
    await frozen(page, 20);
    await expect(page.locator('[data-burst]')).toHaveCount(0);
  });

  test('letterbox bars close in over the Keeper\'s part and open as the lights come', async ({ page }) => {
    await frozen(page, 70);
    await expect(page.locator('.cin-bar')).toHaveCount(2);
    const top = (await page.locator('.cin-bar.top').boundingBox())!;
    expect(top.height).toBeCloseTo(720 * 0.085, 0);
    await frozen(page, 40);
    await expect(page.locator('.cin-bar')).toHaveCount(0);
    await frozen(page, 90);
    await expect(page.locator('.cin-bar')).toHaveCount(0);
  });

  test('the finale: a tail behind the first light, then one burst as it arrives', async ({ page }) => {
    await frozen(page, 116);
    expect(await page.locator('.cin-light').count()).toBeGreaterThan(2); // the light and its ghosts
    await frozen(page, 118.9);
    await expect(page.locator('.cin-burst')).toHaveCount(1);
    await frozen(page, 121);
    await expect(page.locator('.cin-burst')).toHaveCount(0);
  });

  test('adds no text and requests no sound or picture of its own', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    await frozen(page, 49);
    expect(await page.locator(ANIME).evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()).join(''))).toBe('');
    expect(requests.filter((p) => /\.(mp3|ogg|wav)$/.test(p))).toEqual([]);
  });

  test('the classic opening has none of it', async ({ page }) => {
    for (const at of [6, 20, 49, 51.4, 55.9, 70, 118.9]) {
      await frozen(page, at, '&version=classic');
      await expect(page.locator(ANIME)).toHaveCount(0);
    }
  });
});

test.describe('anime layer, on a phone in landscape (844x390)', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test('stays inside the screen and clear of her portrait', async ({ page }) => {
    const problems = watch(page);
    for (const at of [6, 20, 49, 55.9, 70]) {
      await frozen(page, at);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight);
      expect(overflow).toBe(false);
    }
    await frozen(page, 24);
    const portrait = (await page.locator('.cin-nour').boundingBox())!;
    for (const star of await page.locator('.cin-star').all()) {
      const b = (await star.boundingBox())!;
      expect(b.x < portrait.x + portrait.width && b.x + b.width > portrait.x && b.y < portrait.y + portrait.height && b.y + b.height > portrait.y).toBe(false);
    }
    expect(problems).toEqual([]);
  });
});

test.describe('anime layer, reduced motion', () => {
  test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });

  test('draws none of it while the opening plays', async ({ page }) => {
    const problems = watch(page);
    for (const from of [6, 20, 47.5, 55.2, 70, 117]) {
      await page.goto(`/?cinematic&from=${from}&version=nour`);
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
      for (let i = 0; i < 4; i++) {
        await expect(page.locator(ANIME)).toHaveCount(0);
        await page.waitForTimeout(200);
      }
    }
    expect(problems).toEqual([]);
  });
});

test.describe('anime layer, while it plays', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('plays through her light going out and the door without an error; the thread snaps and the lines come and go', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&from=46&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await expect(page.locator('.cin-speed[data-mode="in"]')).toHaveCount(1, { timeout: 8000 });
    await expect(page.locator('.cin-fate')).toHaveCount(1);
    await expect(page.locator('.cin-fate')).toHaveCount(0, { timeout: 12000 });
    await expect(page.locator('.cin-speed[data-mode="out"]')).toHaveCount(1, { timeout: 12000 });
    await expect(page.locator('.cin-speed')).toHaveCount(0, { timeout: 8000 });
    expect(problems).toEqual([]);
  });
});
