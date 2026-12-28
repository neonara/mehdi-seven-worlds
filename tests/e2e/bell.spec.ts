/**
 * Stage M, the bell: it is rung by holding the use button, a blow knocks the
 * player off the rope but keeps what is pulled, and the fragment follows. The
 * whole story from the first light to the ending is in story.spec.ts.
 */
import { expect, test, type CDPSession, type Page, type TestInfo } from '@playwright/test';
import { BELL } from '../../src/levels/level01/bell';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });
const bell = (page: Page) => page.evaluate(() => window.__bell!.getState());
const story = (page: Page) => page.evaluate(() => window.__story!.getState().story);

async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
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
}

/** The church is open and the power is on, which is when the bell can be rung. */
const readyForBell = (page: Page) =>
  page.evaluate(() => {
    window.__story!.setState((s) => ({
      story: {
        ...s.story,
        items: ['flashlight', 'fuse', 'canister', 'gear', 'key'],
        installed: ['fuse', 'canister', 'gear'],
        generatorOn: true,
        churchOpen: true,
        radioHeard: true,
        flashlightOn: true,
      },
    }));
  });

/** Stands where the game itself offers the target, facing it. */
async function standAt(page: Page, id: string) {
  for (const distance of [1.3, 1.7, 2.1, 1.0]) {
    for (let step = 0; step < 16; step++) {
      const found = await page.evaluate(
        async ({ id, distance, angle }) => {
          const s = window.__spots!.find((s) => s.id === id)!;
          const x = s.x + Math.sin(angle) * distance;
          const z = s.z + Math.cos(angle) * distance;
          window.__game!.setPose(x, z, Math.atan2(x - s.x, z - s.z), Math.atan2(s.y - 1.65, distance));
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const p = window.__game!.getState();
          return Math.hypot(p.x - x, p.z - z) < 0.01 && window.__story!.getState().target === id;
        },
        { id, distance, angle: (step / 16) * Math.PI * 2 },
      );
      if (found) return;
    }
  }
  throw new Error(`Nowhere to stand for ${id}`);
}

test.describe('keyboard', () => {
  test('holding E fills the bar; letting go keeps it; holding again finishes; a tap does nothing', async ({ page }, info) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await enter(page);
    await readyForBell(page);
    await standAt(page, 'bell');
    await expect(page.locator('.prompt')).toContainText('Ring the bell (hold)');

    await page.keyboard.press('KeyE');
    await page.waitForTimeout(400);
    expect((await bell(page)).progress).toBe(0);

    await page.keyboard.down('KeyE');
    await expect(page.locator('.bell-bar')).toContainText('Ringing');
    await page.waitForTimeout(2500);
    // Let go before anything slow (a screenshot can take seconds on a busy machine, and the bar keeps filling).
    await page.keyboard.up('KeyE');
    const kept = (await bell(page)).progress;
    await shot(page, info, 'bell-half-pulled');
    // About 2.5 of 8 seconds: well started, nowhere near done.
    expect(kept).toBeGreaterThan(0.15);
    expect(kept).toBeLessThan(0.6);
    await page.waitForTimeout(1500);
    expect((await bell(page)).progress).toBeCloseTo(kept, 2);
    expect((await bell(page)).pulling).toBe(false);
    await expect(page.locator('.bell-bar')).toContainText('Hold to keep ringing');
    await expect.poll(async () => (await story(page)).bellProgress).toBeGreaterThan(0.1);
    expect((await story(page)).bellRung).toBe(false);

    await page.keyboard.down('KeyE');
    await expect.poll(async () => (await story(page)).bellRung, { timeout: BELL.seconds * 1000 }).toBe(true);
    await page.keyboard.up('KeyE');
    await expect(page.locator('.notice')).toContainText('The bell tolls');
    await expect(page.locator('.bell-bar')).toHaveCount(0);
    await expect(page.locator('.objective')).toContainText('Take the key fragment');
    expect(problems).toEqual([]);
  });

  test('looking away from the rope stops the pull', async ({ page }) => {
    await enter(page);
    await readyForBell(page);
    await standAt(page, 'bell');
    await page.keyboard.down('KeyE');
    await expect.poll(async () => (await bell(page)).progress).toBeGreaterThan(0.05);
    // Turn right round, away from the rope.
    await page.evaluate(() => {
      const p = window.__game!.getState();
      window.__game!.setPose(p.x, p.z, p.yaw + Math.PI, 0);
    });
    await page.waitForTimeout(400);
    expect((await bell(page)).pulling).toBe(false);
    const away = (await bell(page)).progress;
    await page.waitForTimeout(1200);
    expect((await bell(page)).progress).toBeCloseTo(away, 2);
    await page.keyboard.up('KeyE');
  });

  test('a blow knocks the player off the rope for a moment and keeps what was pulled', async ({ page }, info) => {
    await enter(page);
    await readyForBell(page);
    await standAt(page, 'bell');
    await page.keyboard.down('KeyE');
    await expect.poll(async () => (await bell(page)).progress).toBeGreaterThan(0.1);
    // Struck, and watched from inside the page, so that nothing slow (a screenshot, a busy machine) comes between
    // the blow and what is measured: no progress while knocked off, though E is still held.
    const knocked = await page.evaluate(async () => {
      window.__vitals!.getState().strike(10);
      for (let i = 0; i < 600 && !window.__bell!.getState().staggered; i++) await new Promise(requestAnimationFrame);
      const first = window.__bell!.getState();
      await new Promise((r) => setTimeout(r, 300));
      return { first, later: window.__bell!.getState() };
    });
    expect(knocked.first.staggered).toBe(true);
    expect(knocked.first.pulling).toBe(false);
    expect(knocked.later.progress).toBeLessThan(knocked.first.progress + 0.05);
    await expect(page.locator('.bell-bar')).toContainText('Knocked off the rope');
    await shot(page, info, 'bell-knocked-off');
    // Then it carries on from where it was.
    await expect.poll(async () => (await bell(page)).pulling, { timeout: 4000 }).toBe(true);
    await expect.poll(async () => (await bell(page)).progress, { timeout: 4000 }).toBeGreaterThan(knocked.first.progress + 0.02);
    await page.keyboard.up('KeyE');
  });

  test('the rope is not offered before the church is open', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => window.__story!.setState((s) => ({ story: { ...s.story, generatorOn: false, churchOpen: false } })));
    await page.evaluate(() => window.__game!.setPose(0, 0, 0));
    expect(await page.evaluate(() => window.__story!.getState().target)).not.toBe('bell');
    await expect(page.locator('.bell-bar')).toHaveCount(0);
  });

  test('half a pull survives leaving the page and Continue', async ({ page }) => {
    test.setTimeout(120_000);
    await enter(page);
    await readyForBell(page);
    await standAt(page, 'bell');
    await page.keyboard.down('KeyE');
    await expect.poll(async () => (await story(page)).bellProgress).toBeGreaterThan(0.1);
    await page.keyboard.up('KeyE');
    await page.waitForTimeout(300);
    const saved = (await story(page)).bellProgress;
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect((await story(page)).bellProgress).toBeCloseTo(saved, 2);
    expect((await bell(page)).progress).toBeCloseTo(saved, 2);
    expect((await story(page)).bellRung).toBe(false);
  });

  test('the fragment cannot be taken before the bell and ends the level after it', async ({ page }) => {
    test.setTimeout(120_000);
    await enter(page);
    await readyForBell(page);
    await page.evaluate(() => {
      const s = window.__spots!.find((s) => s.id === 'fragment')!;
      window.__game!.setPose(s.x, s.z + 1.3, 0, Math.atan2(s.y - 1.65, 1.3));
    });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__story!.getState().target)).not.toBe('fragment');
    await page.evaluate(() => window.__story!.getState().setBell(1));
    await standAt(page, 'fragment');
    await expect(page.locator('.prompt')).toContainText('Take the key fragment');
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await story(page)).complete).toBe(true);
    await expect(page.locator('.cinematic.ending')).toContainText('She is still alive.', { timeout: 10_000 });
    await expect(page.locator('.crosshair, .vitals, .clock')).toHaveCount(0);
  });
});

/** Presses the Use button with a finger and keeps it there. */
async function touchHold(page: Page, cdp: CDPSession) {
  const box = (await page.getByRole('button', { name: 'Use', exact: true }).boundingBox())!;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }],
  });
}

for (const [label, viewport] of [
  ['844x390', { width: 844, height: 390 }],
  ['667x375', { width: 667, height: 375 }],
] as const) {
  test.describe(`touch ${label}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the Use button, held, rings the bell; the bar and the prompt do not sit under a button', async ({ page }, info) => {
      test.setTimeout(120_000);
      const cdp = await page.context().newCDPSession(page);
      await enter(page, true);
      await readyForBell(page);
      await standAt(page, 'bell');
      await page.getByRole('button', { name: 'Use', exact: true }).tap();
      await page.waitForTimeout(300);
      expect((await bell(page)).progress, 'a tap must not ring it').toBe(0);

      await touchHold(page, cdp);
      await expect(page.locator('.bell-bar')).toContainText('Ringing');
      await page.waitForTimeout(2000);
      await shot(page, info, `bell-touch-${label}`);
      const clear = await page.evaluate(() => {
        const rect = (e: Element) => e.getBoundingClientRect();
        const bar = rect(document.querySelector('.bell-bar')!);
        return [...document.querySelectorAll('.touch-button, .touch-stick, .prompt, .objective, .vitals')].every((e) => {
          const b = rect(e);
          return !(b.left < bar.right && bar.left < b.right && b.top < bar.bottom && bar.top < b.bottom);
        });
      });
      expect(clear, 'the bar overlaps something').toBe(true);
      await expect.poll(async () => (await story(page)).bellRung, { timeout: BELL.seconds * 1000 }).toBe(true);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(page.locator('.notice')).toContainText('The bell tolls');
    });
  });
}
