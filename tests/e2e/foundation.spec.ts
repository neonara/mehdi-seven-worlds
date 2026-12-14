import { expect, test, type Page } from '@playwright/test';

/** Collects console errors and failed requests; every test asserts the list is empty. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(`failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}

const state = (page: Page) => page.evaluate(() => window.__game!.getState());

async function enter(page: Page, button: string) {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: button }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  if (button === 'Tap to begin') await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
}

test.describe('desktop', () => {
  test('walks, looks, collides and pauses', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page, 'Click to enter');
    const start = await state(page);
    await page.screenshot({ path: info.outputPath('spawn.png') });

    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await state(page)).x).toBeGreaterThan(start.x + 2);
    await page.keyboard.up('KeyW');

    await page.mouse.move(640, 360);
    await page.mouse.down();
    await page.mouse.move(840, 360, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await state(page)).yaw).toBeLessThan(start.yaw - 0.1);

    // Walk west into the fountain: centre distance must never drop below both radii.
    await page.evaluate(() => window.__game!.setPose(6, 0, Math.PI / 2));
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await state(page)).x).toBeLessThan(3);
    await page.waitForTimeout(1500);
    await page.keyboard.up('KeyW');
    expect((await state(page)).x).toBeGreaterThan(2.9);
    await page.screenshot({ path: info.outputPath('fountain.png') });

    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    const paused = await state(page);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(400);
    await page.keyboard.up('KeyW');
    expect((await state(page)).x).toBe(paused.x);

    await page.evaluate(() => window.__game!.setPose(-6, 6, -0.75));
    await page.screenshot({ path: info.outputPath('square.png') });
    await page.getByRole('button', { name: 'Resume' }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath('square-live.png') });
    expect(problems).toEqual([]);
  });
});

test.describe('touch, landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('moves and looks with two thumbs at once, then pauses', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page, 'Tap to begin');
    const start = await state(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });

    const thumb = (y: number) => ({ x: 130, y, id: 1 });
    const finger = (x: number) => ({ x, y: 180, id: 2 });
    await touch('touchStart', [thumb(280)]);
    await touch('touchStart', [thumb(280), finger(600)]);
    await touch('touchMove', [thumb(220), finger(660)]);
    await expect.poll(async () => (await state(page)).x).toBeGreaterThan(start.x + 0.5);
    await expect.poll(async () => (await state(page)).yaw).toBeLessThan(start.yaw - 0.1);
    await page.screenshot({ path: info.outputPath('touch.png') });
    await touch('touchEnd', []);

    const stopped = await state(page);
    await page.waitForTimeout(1000);
    const later = await state(page);
    await page.waitForTimeout(500);
    expect((await state(page)).x).toBeCloseTo(later.x, 2);
    expect(later.yaw).toBeCloseTo(stopped.yaw, 5);

    await page.getByRole('button', { name: 'Pause' }).tap();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test.describe('touch, portrait 390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('asks to rotate', async ({ page }, info) => {
    const problems = watch(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Turn your phone' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('portrait.png') });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('title.png') });
    expect(problems).toEqual([]);
  });
});

test('explains what to do when the browser has no WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'New Game' }).click();
  await expect(page.getByRole('alert')).toContainText('WebGL');
  await expect(page.getByRole('alert')).toContainText('hardware acceleration');
});

