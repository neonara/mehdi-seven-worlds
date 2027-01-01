/** The village map and the objective list, in the production build, by keyboard and by emulated touch. */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { BOUNDS, mapBuildings } from '../../src/levels/level01/mapData';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';
import { handsFree } from './hands';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });
const left = (page: Page) => page.evaluate(() => window.__story!.getState().left);
const pins = (page: Page) => page.locator('.map-pin title').allTextContents();

async function enter(page: Page, { touch = false, url = '/?debug' } = {}) {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  // Skipping ends the opening at once, but the game puts the player back at the start on the NEXT frame. Let that frame
  // pass, or a pose set straight away is overwritten (and the test fails now and then).
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
}

/** Stands the player where the map says an enterable building is. */
const stand = (page: Page, id: string) => {
  const b = mapBuildings().find((b) => b.id === id)!;
  return page.evaluate(([x, z]) => window.__game!.setPose(x, z, 0), [b.x, b.z] as const);
};

test.describe('keyboard', () => {
  test('M opens and closes it; the village is drawn; time and play carry on underneath', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await expect(page.locator('.map')).toHaveCount(0);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map')).toBeVisible();
    // The real layout: every building, with the four that can be entered named.
    await expect(page.locator('.map-building')).toHaveCount(mapBuildings().length);
    for (const name of ['Garage', 'House A', 'House B', 'Church']) await expect(page.locator('.map-label', { hasText: name })).toBeVisible();
    // Only what is known: the flashlight.
    expect(await pins(page)).toEqual(['Flashlight']);
    await expect(page.locator('.map-legend')).toContainText('You');

    // Not paused: the clock runs, and the phase is still playing.
    const before = await left(page);
    await page.waitForTimeout(2500);
    expect(await left(page)).toBeLessThan(before);
    expect(await page.evaluate(() => window.__game!.getState().phase)).toBe('playing');
    await shot(page, info, 'map-start');

    await page.keyboard.press('KeyM');
    await expect(page.locator('.map')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('the player marker follows the player', async ({ page }) => {
    await enter(page);
    await page.keyboard.press('KeyM');
    for (const [x, z] of [[-20, 4], [10, -20], [25, 10]]) {
      await page.evaluate(([x, z]) => window.__game!.setPose(x, z, 0), [x, z]);
      await expect
        .poll(async () => (await page.locator('.map-me').getAttribute('transform')) ?? '', { timeout: 3000 })
        .toContain(`translate(${x - BOUNDS.minX + 2} ${z - BOUNDS.minZ + 2})`);
    }
  });

  test('objects appear as buildings are explored, turn done when taken, and the list follows', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page, { url: '/?debug' });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.keyboard.press('KeyM');
    expect(await pins(page)).toEqual(['Flashlight']);

    await stand(page, 'garage');
    await expect.poll(() => pins(page)).toEqual(expect.arrayContaining(['Fuel canister', 'Bandages', 'Steel pipe']));
    expect(await pins(page)).not.toContain('Fuse');
    expect(await pins(page)).not.toContain('Mechanical gear');

    await stand(page, 'house-a');
    await expect.poll(() => pins(page)).toContain('Fuse');
    expect(await pins(page)).not.toContain('Mechanical gear');

    // Take the flashlight: its pin turns to done, and the list ticks it.
    await page.evaluate(() => {
      const s = window.__spots!.find((s) => s.id === 'flashlight')!;
      window.__game!.setPose(s.x + 1.3, s.z, Math.PI / 2, 0);
    });
    await expect.poll(() => page.evaluate(() => window.__story!.getState().target)).toBe('flashlight');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.map-pin.done title')).toContainText(['Flashlight (done)']);
    await expect(page.locator('.objectives .done')).toContainText('Find a light');
    await expect(page.locator('.objectives .now')).toHaveCount(1);
    await shot(page, info, 'map-explored');
    expect(problems).toEqual([]);
  });

  test('what was explored comes back with Continue, and a new game forgets it', async ({ page }) => {
    await enter(page);
    await stand(page, 'garage');
    await expect.poll(() => page.evaluate(() => window.__story!.getState().story.explored)).toEqual(['garage']);
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await page.evaluate(() => window.__story!.getState().story.explored)).toEqual(['garage']);
    await page.keyboard.press('KeyM');
    expect(await pins(page)).toEqual(expect.arrayContaining(['Steel pipe']));

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart level' }).click();
    await page.getByRole('button', { name: 'Lose progress?' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await page.evaluate(() => window.__story!.getState().story.explored)).toEqual([]);
  });

  test('the journal lists what is done and what is next', async ({ page }) => {
    await enter(page);
    // The game may still be putting you back at the start as the opening ends, so place again until it holds.
    await expect(async () => {
      await page.evaluate(() => {
        const s = window.__spots!.find((s) => s.id === 'flashlight')!;
        window.__game!.setPose(s.x + 1.3, s.z, Math.PI / 2, 0);
      });
      await expect.poll(() => page.evaluate(() => window.__story!.getState().target), { timeout: 1500 }).toBe('flashlight');
    }).toPass();
    await page.keyboard.press('KeyE');
    await handsFree(page);
    await page.keyboard.press('KeyJ');
    await expect(page.locator('.journal .objectives .done')).toContainText('Find a light');
    await expect(page.locator('.journal .objectives .now')).toContainText('Search the houses');
    await expect(page.locator('.journal .objectives li')).toHaveCount(2);
  });
});

for (const { label, viewport } of [
  { label: '844x390', viewport: { width: 844, height: 390 } },
  { label: '667x375', viewport: { width: 667, height: 375 } },
]) {
  test.describe(`touch ${label} (emulated)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    for (const armed of [false, true]) {
      test(`the Map button opens it clear of the controls${armed ? ', with Strike and Heavy' : ''}`, async ({ page }, info) => {
        const problems = watch(page);
        await enter(page, { touch: true, url: armed ? '/?debug&touchattack' : '/?debug' });
        if (armed) {
          // The game may still be putting you at the start as the opening ends.
          await expect(async () => {
            await page.evaluate(([x, z]) => window.__game!.setPose(x + 1.3, z, Math.PI / 2, -0.8), [PIPE_SPOT.x, PIPE_SPOT.z]);
            await expect(page.getByRole('button', { name: 'Use', exact: true })).toBeVisible({ timeout: 1000 });
          }).toPass();
          await page.getByRole('button', { name: 'Use', exact: true }).tap();
          await expect(page.getByRole('button', { name: 'Strike', exact: true })).toBeVisible();
          // Taking the pipe scores +100, shown beside the score for two seconds; measure once it has gone.
          await expect(page.locator('.score b')).toHaveCSS('max-width', '0px', { timeout: 10_000 });
        }
        await stand(page, 'garage');
        const button = page.getByRole('button', { name: 'Map', exact: true });
        await expect(button).toBeVisible();
        const size = await button.boundingBox();
        // A menu button: narrower than the fighting ones on a small phone (phone-layout.spec.ts).
        expect(size!.width).toBeGreaterThanOrEqual(56);
        expect(size!.height).toBeGreaterThanOrEqual(44);
        await button.tap();
        await expect(page.locator('.map')).toBeVisible();
        // It does not take touches itself: the sticks and buttons beneath and around it still work.
        expect(await page.locator('.map').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');

        const rect = (e: Element) => e.getBoundingClientRect().toJSON();
        const solid = await page
          .locator('.touch-button, .vitals, .objective, .clock')
          .evaluateAll((all) => all.map((e) => ({ name: String(e.getAttribute('class')).split(' ').slice(0, 2).join('.'), ...e.getBoundingClientRect().toJSON() })));
        const frame = await page.locator('.map-svg').evaluate(rect);
        const drawn = await page
          .locator('.map-pin, .map-label, .map-me, .map-legend')
          .evaluateAll((all) => all.map((e) => ({ name: String(e.getAttribute('class')), ...e.getBoundingClientRect().toJSON() })));
        const clear = (a: { left: number; right: number; top: number; bottom: number }, b: typeof a) =>
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        const all = [...solid, { name: 'map', ...frame }];
        for (const a of all) expect(a.left >= 0 && a.top >= 0 && a.right <= viewport.width && a.bottom <= viewport.height, `${a.name} on screen`).toBe(true);
        for (const b of solid) {
          // The see-through attack buttons may lie over empty ground at the map's edge; nothing else may touch it.
          const attack = /strike|heavy/.test(b.name);
          if (!attack) expect(clear(frame, b), `map over ${b.name}`).toBe(true);
          // And nothing the map says lies under any button.
          for (const d of drawn) expect(clear(d, b), `${d.name} under ${b.name}`).toBe(true);
        }
        for (const [i, a] of solid.entries()) for (const b of solid.slice(i + 1)) expect(clear(a, b), `${a.name} over ${b.name}`).toBe(true);
        // The garage, and what is in it, is not under a button.
        await shot(page, info, `map-touch-${label}${armed ? '-armed' : ''}`);

        await button.tap();
        await expect(page.locator('.map')).toHaveCount(0);
        expect(problems).toEqual([]);
      });
    }
  });
}

/** Keyboards differ: the letter M is not where QWERTY has it on an AZERTY keyboard. */
test.describe('keyboard layouts and the Pause menu', () => {
  const press = (page: Page, key: string, code: string) =>
    page.evaluate(
      ([key, code]) => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true }));
      },
      [key, code],
    );

  test('QWERTY M, AZERTY M (reported as Semicolon) and the comma key all toggle it; a QWERTY semicolon does not', async ({ page }) => {
    const problems = watch(page);
    await enter(page);
    await page.keyboard.press('KeyM'); // a real QWERTY press
    await expect(page.locator('.map')).toBeVisible();
    await press(page, 'm', 'KeyM');
    await expect(page.locator('.map')).toHaveCount(0);
    await press(page, 'm', 'Semicolon'); // AZERTY: the letter M
    await expect(page.locator('.map')).toBeVisible();
    await press(page, 'M', 'Semicolon'); // with Shift
    await expect(page.locator('.map')).toHaveCount(0);
    await press(page, ';', 'Semicolon'); // QWERTY semicolon: nothing
    await page.waitForTimeout(300);
    await expect(page.locator('.map')).toHaveCount(0);
    await press(page, ',', 'KeyM'); // AZERTY comma key, the position the game always used
    await expect(page.locator('.map')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('the Pause menu has a Map button that closes Pause and opens the map', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
    await expect(page.locator('.map')).toHaveCount(0);
    await shot(page, info, 'pause-menu-with-map');
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Paused' })).toHaveCount(0);
    expect(await page.evaluate(() => window.__game!.getState().phase)).toBe('playing');
    await expect(page.locator('.map')).toBeVisible();
    // It is the same overlay: M closes it.
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('with the map already open, Pause then Map leaves it open (not toggled shut)', async ({ page }) => {
    await enter(page);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await expect(page.locator('.map')).toBeVisible();
  });

  test('the Journal stays separate: J shows objectives and parts, not the map', async ({ page }) => {
    await enter(page);
    await page.keyboard.press('KeyJ');
    await expect(page.getByRole('heading', { name: /journal/i }).first()).toBeVisible();
    await expect(page.locator('.map-svg')).toHaveCount(0);
  });
});

test.describe('the Pause menu on a touch screen (emulated)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('keeps its menu as it was: the floating Map button belongs to the touch controls, not to Pause', async ({ page }) => {
    await enter(page, { touch: true });
    await expect(page.getByRole('button', { name: 'Map', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveCount(0);
  });
});
