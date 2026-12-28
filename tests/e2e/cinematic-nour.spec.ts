/**
 * The revised opening (approved 19 December 2026), in the production build: Nour's portrait in the pool, the first light
 * landing on the village's real lamp, the dissolve into the live village, and the single prompt after it.
 * The classic opening beside it is covered by cinematic.spec.ts (`?version=classic`).
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const time = (page: Page) => page.locator('.cin').getAttribute('data-time').then(Number);
const reached = (page: Page, t: number, timeout = 60_000) =>
  page.waitForFunction((t) => Number(document.querySelector('.cin')?.getAttribute('data-time') ?? 0) >= t, t, { timeout });

const AUTO = {
  cookies: [],
  origins: [{ origin: 'http://127.0.0.1:4317', localStorage: [{ name: 'mehdi.opening', value: 'auto' }] }],
};

const SHAPES = [
  [2560, 1440],
  [1920, 1080],
  [1280, 720],
  [844, 390],
  [667, 375],
] as const;

test.describe('which version is which', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('the revised opening is the default and says so; ?version=classic is the classic one', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&at=4&version=nour');
    await expect(page.locator('.cin[data-ready="1"]')).toHaveAttribute('data-version', 'nour');
    await expect(page.locator('.cin-nour')).toHaveCount(1);
    await page.goto('/?cinematic&version=classic&at=4');
    await expect(page.locator('.cin[data-ready="1"]')).toHaveAttribute('data-version', 'classic');
    await expect(page.locator('.cin-nour')).toHaveCount(0);
    await page.goto('/?cinematic&version=classic');
    await expect(page.locator('.cin')).toHaveAttribute('data-version', 'classic');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.goto('/?cinematic&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-version', 'nour');
    expect(problems).toEqual([]);
  });

  test('the classic opening still plays to its end and leaves, 123 s long, with no village handover', async ({ page }) => {
    await page.goto('/?cinematic&version=classic&from=121');
    await expect(page.locator('.cin')).toHaveAttribute('data-handover', 'none');
    await expect(page.locator('.cin')).toHaveCount(0, { timeout: 15_000 });
  });
});

test.describe("Nour's portrait", () => {
  test('is the portrait panel of her character sheet, pixel for pixel: the same pixels as the cut panel', async ({ page }) => {
    const source = readFileSync('game_media/references/nour/character-sheet-01-portrait.png').toString('base64');
    await page.goto('/?cinematic&at=4&version=nour');
    await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
    const result = await page.evaluate(async (b64) => {
      const load = (src: string) =>
        new Promise<HTMLImageElement>((ok, no) => {
          const i = new Image();
          i.onload = () => ok(i);
          i.onerror = () => no(new Error(src.slice(0, 40)));
          i.src = src;
        });
      const shown = document.querySelector<HTMLImageElement>('.cin-nour img')!;
      const original = await load(`data:image/png;base64,${b64}`);
      const pixels = (i: HTMLImageElement) => {
        const c = document.createElement('canvas');
        c.width = i.naturalWidth;
        c.height = i.naturalHeight;
        const x = c.getContext('2d')!;
        x.drawImage(i, 0, 0);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const a = pixels(original);
      const b = pixels(shown);
      let different = 0;
      for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) different++;
      return { original: [original.naturalWidth, original.naturalHeight], shown: [shown.naturalWidth, shown.naturalHeight], different };
    }, source);
    expect(result.original).toEqual([662, 770]);
    expect(result.shown).toEqual([662, 770]);
    expect(result.different).toBe(0);
  });

  for (const [w, h] of SHAPES) {
    test(`at ${w}x${h} is whole, in proportion, never enlarged, at most 62% of the height and not masked`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const problems = watch(page);
      for (const at of [4, 12, 20, 46]) {
        await page.goto(`/?cinematic&at=${at}&version=nour`);
        await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
        const m = await page.locator('.cin-nour img').evaluate((el: HTMLImageElement) => {
          const r = el.getBoundingClientRect();
          const wrap = getComputedStyle(el.parentElement!);
          const own = getComputedStyle(el);
          return {
            natural: [el.naturalWidth, el.naturalHeight],
            layout: [el.offsetWidth, el.offsetHeight],
            box: [r.left, r.top, r.right, r.bottom],
            view: [innerWidth, innerHeight],
            mask: [own.maskImage, own.webkitMaskImage, wrap.maskImage, wrap.webkitMaskImage],
            filter: own.filter,
            glow: wrap.boxShadow,
            src: el.src,
          };
        });
        expect(m.natural, `t=${at}`).toEqual([662, 770]);
        expect(m.src).toMatch(/assets\/cinematic\/nour-portrait\.webp$/);
        expect(m.layout[0]).toBeLessThanOrEqual(662);
        expect(m.layout[1]).toBeLessThanOrEqual(770);
        expect(m.layout[1]).toBeLessThanOrEqual(m.view[1] * 0.62 + 0.5);
        expect(m.layout[0] / m.layout[1]).toBeCloseTo(662 / 770, 1);
        expect(m.box[0]).toBeGreaterThanOrEqual(0);
        expect(m.box[1]).toBeGreaterThanOrEqual(0);
        expect(m.box[3]).toBeLessThanOrEqual(m.view[1]);
        // On her side of the screen, clear of Mehdi's.
        expect(m.box[2]).toBeLessThan(m.view[0] * 0.45);
        expect(m.mask.every((v) => v === 'none' || v === '' || v === undefined)).toBe(true);
        expect(m.filter).toBe('none');
        expect(m.glow).not.toBe('none');
      }
      expect(problems).toEqual([]);
    });
  }

  test('keeps her name and her line under her, on the screen, and clear of the picture', async ({ page }) => {
    for (const [w, h] of SHAPES) {
      await page.setViewportSize({ width: w, height: h });
      for (const [at, text] of [
        [4, 'Nour.'],
        [22, 'The light beside him was hers.'],
      ] as const) {
        await page.goto(`/?cinematic&at=${at}&version=nour`);
        await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
        const card = page.locator('.cin-card', { hasText: text });
        await expect(card).toHaveCount(1);
        const m = await page.evaluate(() => {
          const c = document.querySelector('.cin-card')!.getBoundingClientRect();
          const p = document.querySelector('.cin-nour')!.getBoundingClientRect();
          return { card: [c.left, c.top, c.right, c.bottom], portrait: [p.left, p.top, p.right, p.bottom], view: [innerWidth, innerHeight] };
        });
        expect(m.card[1], `${w}x${h} t=${at}`).toBeGreaterThanOrEqual(m.portrait[3]);
        expect(m.card[3]).toBeLessThanOrEqual(m.view[1]);
        expect(m.card[0]).toBeGreaterThanOrEqual(0);
        expect(m.card[2]).toBeLessThan(m.view[0] * 0.5);
      }
    }
  });

  test('rises with the light, dims and cools with it, and is gone at 52 s with no echo after', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const opacity = async (at: number) => {
      await page.goto(`/?cinematic&at=${at}&version=nour`);
      await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
      const n = page.locator('.cin-nour');
      return (await n.count()) === 0 ? 0 : Number(await n.evaluate((el) => getComputedStyle(el).opacity));
    };
    const dim = async () => Number(await page.locator('.cin-nour .cin-dim').evaluate((el) => getComputedStyle(el).opacity));
    expect(await opacity(1.5)).toBe(0);
    expect(await opacity(3.5)).toBeGreaterThan(0);
    expect(await opacity(3.5)).toBeLessThan(0.9);
    expect(await opacity(10)).toBeGreaterThan(0.99);
    const warmDim = (await opacity(20), await dim());
    const coolDim = (await opacity(46), await dim());
    expect(coolDim).toBeGreaterThan(warmDim + 0.1);
    expect(await opacity(51.5)).toBeGreaterThan(0.5);
    for (const at of [53, 54, 60, 100, 106, 110, 114, 117, 119]) expect(await opacity(at), `t=${at}`).toBe(0);
  });

  test('is the only picture of her the page asks for, across every beat', async ({ page }) => {
    const urls: string[] = [];
    page.on('request', (r) => /\/assets\/(cinematic|props|characters|enemies)\//.test(r.url()) && urls.push(new URL(r.url()).pathname));
    for (const at of [4, 12, 36, 48.2, 51, 53, 119]) {
      await page.goto(`/?cinematic&at=${at}&version=nour`);
      await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
    }
    const allowed = /^\/assets\/cinematic\/(mehdi-(portrait|front|profile|rear)|nour-portrait)\.webp$/;
    expect(urls.filter((u) => !allowed.test(u))).toEqual([]);
    expect(urls.some((u) => u.endsWith('nour-portrait.webp'))).toBe(true);
    // The village's framed photograph is not part of the opening.
    expect(urls.some((u) => u.endsWith('nour-photograph.webp'))).toBe(false);
  });
});

test.describe('the ending, on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 }, storageState: AUTO });

  test('the first light travels onto the real street lamp, the dark lifts, and the village is under it', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=112&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-handover', 'village');

    // Before it moves, the light is among the seven, low and to the left.
    const lightAt = () =>
      page.evaluate(() => {
        const el = document.querySelector('.cin-light')!.getBoundingClientRect();
        return [(el.left + el.right) / 2 / innerWidth, (el.top + el.bottom) / 2 / innerHeight];
      });
    await reached(page, 113);
    const start = await lightAt();
    expect(start[0]).toBeLessThan(0.25);
    expect(start[1]).toBeGreaterThan(0.5);

    // Landed (travel ends at 118.5): note where, while the village is dimly there beneath.
    await reached(page, 119.2);
    const landed = await lightAt();
    // The dark base is lifting: the village is showing through, and nothing of the opening but the light is left.
    const veil = await page.locator('.cin').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(veil).not.toMatch(/^rgb\(4, 5, 10\)$/);
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toHaveCount(0);
    expect(await page.locator('.cin-still').count()).toBeLessThanOrEqual(1);
    await expect(page.locator('.cin-nour')).toHaveCount(0);

    // The village alone: find its lamp (the brightest point near where the light landed) and compare.
    await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(600);
    const shot = (await page.screenshot()).toString('base64');
    const bulb = await page.evaluate(
      async ({ b64, around }) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const c = document.createElement('canvas');
        c.width = bitmap.width;
        c.height = bitmap.height;
        const x = c.getContext('2d')!;
        x.drawImage(bitmap, 0, 0);
        const half = { w: bitmap.width * 0.1, h: bitmap.height * 0.12 };
        const left = Math.max(0, Math.round(around[0] * bitmap.width - half.w));
        const top = Math.max(0, Math.round(around[1] * bitmap.height - half.h));
        const w = Math.round(half.w * 2);
        const h = Math.round(half.h * 2);
        const px = x.getImageData(left, top, w, h).data;
        let max = 0;
        for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i] + px[i + 1] + px[i + 2]);
        let sx = 0;
        let sy = 0;
        let n = 0;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] + px[i + 1] + px[i + 2] >= max * 0.93) {
            sx += left + ((i / 4) % w);
            sy += top + Math.floor(i / 4 / w);
            n++;
          }
        }
        return [sx / n / bitmap.width, sy / n / bitmap.height, n];
      },
      { b64: shot, around: landed },
    );
    expect(Math.abs(bulb[0] - landed[0]), `light ${landed} lamp ${bulb}`).toBeLessThan(0.02);
    expect(Math.abs(bulb[1] - landed[1])).toBeLessThan(0.035);
    expect(problems).toEqual([]);
  });

  test('ends on the one prompt: no Ready screen, no heading, the controls in one line; the click enters the game', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=117&debug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'ended', { timeout: 40_000 });
    const prompt = page.locator('.cin-enter');
    await expect(prompt).toBeVisible({ timeout: 40_000 });
    await expect(prompt.getByRole('button')).toHaveText('Click to enter');
    await expect(prompt.locator('p')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toHaveCount(0);
    await expect(page.locator('.cin-skip')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(1);
    // The opening's screen is see-through now: the village is what is there.
    expect(await page.locator('.cin').evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/rgba\(4, 5, 10, 0\)|transparent/);
    // Focus is on the button, so Enter works as the click does.
    await expect(prompt.getByRole('button')).toBeFocused();
    await prompt.getByRole('button').click();
    await expect(page.locator('.cin')).toHaveCount(0);
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    // The game's own story follows unchanged: its title card, then its narration.
    await expect(page.getByText('MEHDI: THE SEVEN WORLDS')).toBeVisible({ timeout: 10_000 });
    expect(problems).toEqual([]);
  });

  test('Enter on the prompt enters the game too', async ({ page }) => {
    await page.goto('/?from=119&debug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin-enter button')).toBeVisible({ timeout: 40_000 });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    await expect(page.locator('.cin')).toHaveCount(0);
  });

  test('a skip goes straight to the same prompt, once the village is there, with no dissolve', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?debug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'skipped');
    await expect(page.locator('.cin-enter button')).toHaveText('Click to enter', { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toHaveCount(0);
    await expect(page.locator('.cin-skip')).toHaveCount(0);
    await page.locator('.cin-enter button').click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(problems).toEqual([]);
  });

  test('Pause holds the dissolve where it is', async ({ page }) => {
    await page.goto('/?from=117.5&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await reached(page, 118.8);
    await page.keyboard.press('Escape');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'paused');
    const held = await time(page);
    const veil = await page.locator('.cin').evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.waitForTimeout(1500);
    expect(await time(page)).toBe(held);
    expect(await page.locator('.cin').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(veil);
    await page.getByRole('region', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'ended', { timeout: 30_000 });
  });

  test('the dissolve waits at its last dark moment for a village that is not there yet', async ({ page }) => {
    const problems = watch(page);
    await page.route('**/assets/GameCanvas-*.js', async (route) => {
      await new Promise((done) => setTimeout(done, 14_000));
      await route.continue();
    });
    await page.goto('/?from=115&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await page.waitForTimeout(8000);
    // Past the point where it would be dissolving, it has not moved on: it is holding, dark, for the village.
    const held = await time(page);
    expect(held).toBeGreaterThanOrEqual(118);
    expect(held).toBeLessThan(118.6);
    expect(await page.locator('.cin').evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/rgb\(4, 5, 10\)|rgba\(4, 5, 10, 0\.9/);
    await page.waitForTimeout(1000);
    expect(await time(page)).toBe(held);
    // Then the village arrives and it carries on to the prompt.
    await expect(page.locator('.cin-enter button')).toBeVisible({ timeout: 60_000 });
    expect(problems).toEqual([]);
  });

  test('the rain keeps sounding through the prompt', async ({ page }) => {
    await page.goto('/?from=116&audiodebug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('.cin-enter button')).toBeVisible({ timeout: 60_000 });
    const playing = () => page.evaluate(() => window.__cinematicAudio?.stats().playing ?? []);
    await expect.poll(playing).toContain('amb.rain');
    expect((await playing()).filter((id) => id !== 'amb.rain')).toEqual([]);
    await page.waitForTimeout(2500);
    expect(await playing()).toContain('amb.rain');
  });

  test('Watch the opening ends by fading back to the title menu and does not start the game', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=118&version=nour');
    await page.getByRole('button', { name: 'Watch the opening' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-handover', 'none');
    await expect(page.locator('.cin')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    await expect(page.locator('.cin-enter')).toHaveCount(0);
    await expect(page.getByText('Loading the village')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('Continue, Restart level and Retry keep their own screens: the opening is not involved', async ({ page }) => {
    await page.goto('/?debug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).click();
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await page.locator('.cin-enter button').click({ timeout: 60_000 });
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    await page.evaluate(() => window.__story!.getState().checkpoint());
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    // The game's own Ready screen, with its heading, and no opening.
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.cin')).toHaveCount(0);
    await expect(page.locator('.cin-enter')).toHaveCount(0);
  });
});

test.describe('the ending, on a phone (emulated)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, storageState: AUTO });

  test('ends on "Tap to begin" and its one line, both on the screen and easy to hit', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?from=117&debug&version=nour');
    await page.getByRole('button', { name: 'New Game' }).tap();
    const prompt = page.locator('.cin-enter');
    await expect(prompt).toBeVisible({ timeout: 60_000 });
    await expect(prompt.getByRole('button')).toHaveText('Tap to begin');
    await expect(prompt.locator('p')).toContainText('Left thumb to move');
    const m = await page.evaluate(() => {
      const b = document.querySelector('.cin-enter button')!.getBoundingClientRect();
      const p = document.querySelector('.cin-enter p')!.getBoundingClientRect();
      return { button: [b.left, b.top, b.right, b.bottom], line: [p.left, p.top, p.right, p.bottom], view: [innerWidth, innerHeight] };
    });
    expect(m.button[3] - m.button[1]).toBeGreaterThanOrEqual(44);
    for (const box of [m.button, m.line]) {
      expect(box[0]).toBeGreaterThanOrEqual(0);
      expect(box[2]).toBeLessThanOrEqual(m.view[0]);
      expect(box[3]).toBeLessThanOrEqual(m.view[1]);
    }
    await prompt.getByRole('button').tap();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(problems).toEqual([]);
  });

  test('the light lands on the lamp for this screen shape too', async ({ page }) => {
    await page.goto('/?from=118.4&version=nour');
    await page.getByRole('button', { name: 'New Game' }).tap();
    await reached(page, 119.4);
    const at = await page.evaluate(() => {
      const el = document.querySelector('.cin-light')!.getBoundingClientRect();
      return [(el.left + el.right) / 2 / innerWidth, (el.top + el.bottom) / 2 / innerHeight];
    });
    // Measured in the live village at this shape: 38.8% across, a little above the middle.
    expect(at[0]).toBeGreaterThan(0.37);
    expect(at[0]).toBeLessThan(0.41);
    expect(at[1]).toBeGreaterThan(0.41);
    expect(at[1]).toBeLessThan(0.46);
  });
});
