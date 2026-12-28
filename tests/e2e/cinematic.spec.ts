/**
 * The opening cinematic, in the production build. It exists only behind `?cinematic`
 * (Stage 2: a review mount); without the flag nothing of it is on the page.
 * Sound is not wired yet, so none of this touches audio.
 */
import { expect, test, type Page } from '@playwright/test';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const time = (page: Page) => page.locator('.cin').getAttribute('data-time').then(Number);

test('without ?cinematic the game opens as before and no cinematic is on the page', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?version=nour');
  await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
  await expect(page.locator('.cin')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('plays, pauses and resumes, keeps the captions choice, and leaves on a double Space', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&version=nour');
    const cin = page.locator('.cin');
    await expect(cin).toHaveAttribute('data-status', 'playing');
    await expect.poll(() => time(page)).toBeGreaterThan(0.5);

    // Escape pauses: the clock stops, the pause panel shows.
    await page.keyboard.press('Escape');
    await expect(cin).toHaveAttribute('data-status', 'paused');
    await expect(page.getByRole('region', { name: 'Paused' })).toBeVisible();
    const frozen = await time(page);
    await page.waitForTimeout(1200);
    expect(await time(page)).toBe(frozen);

    // Captions toggle from the pause panel, and the choice survives a reload.
    await expect(cin).toHaveAttribute('data-captions', 'on');
    await page.getByRole('region', { name: 'Paused' }).getByRole('button', { name: /Captions/ }).click();
    await expect(cin).toHaveAttribute('data-captions', 'off');
    await page.reload();
    await expect(page.locator('.cin')).toHaveAttribute('data-captions', 'off');
    await page.keyboard.press('c');
    await expect(page.locator('.cin')).toHaveAttribute('data-captions', 'on');

    // Resume carries on from where it stopped.
    await page.keyboard.press('Escape');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'paused');
    await page.getByRole('region', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');

    // One Space only arms the skip; the second one leaves.
    await page.keyboard.press('Space');
    await expect(page.getByText('Press Space again to skip')).toBeVisible();
    await expect(page.locator('.cin')).toHaveCount(1);
    await page.keyboard.press('Space');
    await expect(page.locator('.cin')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('the Skip button leaves at once', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.locator('.cin')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  // A frozen frame per still: the picture is decoded, never drawn larger than its own pixels,
  // keeps its proportions and stays on screen.
  for (const [at, name] of [
    [12, 'portrait'],
    [36, 'front'],
    [48.2, 'profile'],
    [119, 'rear'],
  ] as const) {
    test(`the ${name} still at ${at} s is whole, undistorted and not enlarged`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(`/?cinematic&at=${at}&version=nour`);
      await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
      const img = page.locator('.cin-still img');
      await expect(img).toHaveCount(1);
      const m = await img.evaluate((el: HTMLImageElement) => {
        const r = el.getBoundingClientRect();
        return {
          natural: [el.naturalWidth, el.naturalHeight],
          layout: [el.offsetWidth, el.offsetHeight],
          box: [r.left, r.top, r.right, r.bottom],
          view: [innerWidth, innerHeight],
        };
      });
      expect(m.natural[0]).toBeGreaterThan(0);
      expect(m.layout[0]).toBeLessThanOrEqual(m.natural[0]);
      expect(m.layout[1]).toBeLessThanOrEqual(m.natural[1]);
      expect(m.layout[0] / m.layout[1]).toBeCloseTo(m.natural[0] / m.natural[1], 1);
      expect(m.box[0]).toBeGreaterThanOrEqual(-1);
      expect(m.box[2]).toBeLessThanOrEqual(m.view[0] + 1);
      expect(m.box[3]).toBeLessThanOrEqual(m.view[1] + 1);
      expect(problems).toEqual([]);
    });
  }

  // The classic opening (`?version=classic`) is kept as it was: Mehdi's four stills, and nothing of Nour's.
  test('the classic version shows no still in its dark opening and none shows Nour', async ({ page }) => {
    await page.goto('/?cinematic&version=classic&at=4');
    await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
    await expect(page.locator('.cin')).toHaveAttribute('data-version', 'classic');
    await expect(page.locator('.cin-still')).toHaveCount(0);
    await expect(page.locator('.cin-nour')).toHaveCount(0);
    // Every picture the page may load is one of the four approved Mehdi stills.
    const urls: string[] = [];
    page.on('request', (r) => /\/assets\/(cinematic|props|characters)\//.test(r.url()) && urls.push(r.url()));
    for (const at of [12, 36, 48.2, 119]) {
      await page.goto(`/?cinematic&version=classic&at=${at}`);
      await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
      await expect(page.locator('.cin-nour')).toHaveCount(0);
    }
    expect(urls.filter((u) => !/assets\/cinematic\/mehdi-(portrait|front|profile|rear)\.webp/.test(u))).toEqual([]);
  });
});

/** What is sounding in the opening (the `?audiodebug` handle), or null while there is no audio engine. */
const sounding = (page: Page) => page.evaluate(() => window.__audio?.stats() ?? null);

test.describe('sound', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('the game\'s own engine plays nothing through the opening (its sound is the cinematic-only beds, see cinematic-beds.spec.ts)', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&from=60&audiodebug&version=nour');
    await page.mouse.click(5, 300);
    await expect.poll(async () => (await sounding(page))?.state).toBe('running');
    await page.waitForTimeout(2500);
    expect(await time(page)).toBeLessThan(114);
    const s = (await sounding(page))!;
    expect(s.playing).toEqual([]);
    expect(s.failed).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('the rain comes in at the handover, is held while paused, and fades away when skipped', async ({ page }) => {
    const problems = watch(page);
    const asked: string[] = [];
    page.on('request', (r) => /\/assets\/audio\//.test(r.url()) && asked.push(r.url().split('/').pop()!));
    await page.goto('/?cinematic&from=112&audiodebug&version=nour');
    await page.mouse.click(5, 300);
    await expect.poll(async () => (await sounding(page))?.state).toBe('running');
    await expect.poll(async () => (await sounding(page))?.playing, { timeout: 20_000 }).toContain('amb.rain');
    // The revised opening's rain cue is at 113.5 s (the approved mix); the classic one's is at 115 s.
    expect(await time(page)).toBeGreaterThanOrEqual(113.5);
    expect((await sounding(page))!.playing.filter((id) => id !== 'amb.rain')).toEqual([]);
    expect((await sounding(page))!.paused).toBe(false);
    // It is really in the output, not just scheduled: measure the signal that reaches the speakers.
    const level = await page.evaluate(async () => {
      const engine = window.__audio!;
      const probe = engine.context.createAnalyser();
      engine.output.connect(probe);
      await new Promise((r) => setTimeout(r, 1500));
      const samples = new Float32Array(probe.fftSize);
      probe.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    });
    expect(level).toBeGreaterThan(0.0005);

    await page.keyboard.press('Escape');
    await expect.poll(async () => (await sounding(page))?.paused).toBe(true);
    await page.getByRole('region', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click();
    await expect.poll(async () => (await sounding(page))?.paused).toBe(false);

    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.locator('.cin')).toHaveCount(0);
    // The rain fades for a few seconds, then the audio is freed.
    await expect.poll(() => page.evaluate(() => window.__audio === undefined), { timeout: 15_000 }).toBe(true);
    // Of everything in the project's sound folder, only the rain was fetched.
    expect(asked.filter((f) => !/^amb-rain\b/.test(f))).toEqual([]);
    expect(asked.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  test('a frozen frame makes no sound', async ({ page }) => {
    await page.goto('/?cinematic&at=119&audiodebug&version=nour');
    await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await sounding(page)).toBeNull();
  });
});

// ---- The opening in the game's own flow ----------------------------------------------------------------------------
// These are about the drawn opening, `?version=nour` (the default is the film: opening-film.spec.ts). New Game
// goes straight into the game unless `mehdi.opening` is exactly `auto`; it is turned on where the opening is the point.
const AUTO = {
  cookies: [],
  origins: [{ origin: 'http://127.0.0.1:4317', localStorage: [{ name: 'mehdi.opening', value: 'auto' }] }],
};

test.describe('in the game flow, desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.describe('with the setting `auto`', () => {
    test.use({ storageState: AUTO });

    test('New Game plays the opening while the village loads; when it is skipped the game goes on as before', async ({ page }) => {
      const problems = watch(page);
      await page.goto('/?debug&version=nour');
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
      // The village is loading underneath, not after.
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      // Skipped: no dissolve, straight to the one prompt over the village. The opening's own screen stays to hold it.
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'skipped');
      await page.getByRole('button', { name: 'Click to enter' }).click({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
      await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
      // The story's own opening is where it always was: its cards and first objective come after Space.
      await page.keyboard.press('Space');
      await expect(page.locator('.objective')).toBeVisible();
      expect(problems).toEqual([]);
    });

    test('played out to its end (joined at 118 s), it hands over to the game', async ({ page }) => {
      const problems = watch(page);
      await page.goto('/?from=118&version=nour');
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
      // No skip: it ends by itself a few seconds later, on the real village, with the one prompt (not the Ready screen).
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'ended', { timeout: 30_000 });
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toHaveCount(0);
      expect(problems).toEqual([]);
    });

    test('Watch the opening plays it from the title and comes back to the title', async ({ page }) => {
      const problems = watch(page);
      await page.goto('/?version=nour');
      await page.getByRole('button', { name: 'Watch the opening' }).click();
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
      await page.keyboard.press('Space');
      await page.keyboard.press('Space');
      await expect(page.locator('.cin')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
      // Nothing was started: no loading screen, and the game was not entered.
      await expect(page.getByText('Loading the village')).toHaveCount(0);
      expect(problems).toEqual([]);
    });

    test('Continue and Restart level never play it', async ({ page }) => {
      await page.goto('/?debug&version=nour');
      await page.getByRole('button', { name: 'New Game' }).click();
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      await page.getByRole('button', { name: 'Click to enter' }).click({ timeout: 60_000 });
      await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
      await page.evaluate(() => window.__story!.getState().checkpoint());

      // Continue, from a fresh page that has a save.
      await page.reload();
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
      await page.getByRole('button', { name: 'Click to enter' }).click();
      await page.waitForFunction(() => window.__game?.getState().phase === 'playing');

      // Restart level, from the pause menu.
      await page.evaluate(() => document.exitPointerLock());
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Restart level' }).click();
      await page.getByRole('button', { name: 'Lose progress?' }).click();
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
    });
  });

  test.describe('Retry, with the setting `auto`', () => {
    test.use({ storageState: AUTO });

    test('Retry after Game Over never plays it', async ({ page }) => {
      await page.goto('/?debug&version=nour');
      await page.getByRole('button', { name: 'New Game' }).click();
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      await page.getByRole('button', { name: 'Click to enter' }).click({ timeout: 60_000 });
      await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
      await page.evaluate(() => window.__strike!(10_000, `test-${Math.random()}`));
      await expect(page.getByRole('heading', { name: 'YOU FELL' })).toBeVisible();
      await page.getByRole('button', { name: 'Retry' }).click();
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
    });
  });

  test.describe('by default, and with the setting `never`', () => {
    test('New Game goes straight to the game, as it did before the opening existed', async ({ page }) => {
      const problems = watch(page);
      await page.goto('/');
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
      expect(problems).toEqual([]);
    });

    test('clearing the page storage leaves it off (the default, not a saved value, keeps it off)', async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => localStorage.clear());
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
    });

    test('a value other than `auto` leaves it off', async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => localStorage.setItem('mehdi.opening', 'yes'));
      await page.getByRole('button', { name: 'New Game' }).click();
      await expect(page.getByRole('button', { name: 'Click to enter' })).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cin')).toHaveCount(0);
    });

    test('Watch the opening is on the title and plays it whatever the setting', async ({ page }) => {
      await page.goto('/?version=nour');
      await page.getByRole('button', { name: 'Watch the opening' }).click();
      await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    });
  });
});

test.describe('in the game flow, phone (emulated)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, storageState: AUTO });

  test('a tap on New Game plays it, a tap on Skip leaves, then Tap to begin', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?version=nour');
    await page.getByRole('button', { name: 'New Game' }).tap();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.getByRole('button', { name: 'Skip', exact: true }).tap();
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'skipped');
    await expect(page.getByRole('button', { name: 'Tap to begin' })).toBeVisible({ timeout: 60_000 });
    expect(problems).toEqual([]);
  });
});

test.describe('on a phone, emulated', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('a tap on Skip leaves, and a frozen frame fits the screen', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?cinematic&at=36&version=nour');
    await expect(page.locator('.cin[data-ready="1"]')).toBeVisible();
    const box = await page.locator('.cin-still img').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    });
    expect(box[0]).toBeGreaterThanOrEqual(-1);
    expect(box[2]).toBeLessThanOrEqual(845);
    expect(box[3]).toBeLessThanOrEqual(391);

    await page.goto('/?cinematic&version=nour');
    await expect(page.locator('.cin')).toHaveAttribute('data-status', 'playing');
    await page.getByRole('button', { name: 'Skip', exact: true }).tap();
    await expect(page.locator('.cin')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});
