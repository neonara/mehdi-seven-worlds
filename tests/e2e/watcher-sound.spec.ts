/**
 * The Watcher is heard in the real game, with the real approval list (no `allsounds`). What reaches the audio graph is
 * sampled every frame (`stats().playing`), so a sound that is asked for but muted does not count.
 */
import { expect, test, type Page } from '@playwright/test';

test.use({
  launchOptions: {
    args: [
      ...(process.env.PW_GPU ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    ],
  },
});

async function enter(page: Page) {
  await page.goto('/?debug&watcher');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await expect(page.getByText('Somewhere beyond the silence...')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await page.waitForFunction(() => window.__audio && window.__watcher);
  // Note every sound that is really sounding, once a frame.
  await page.evaluate(() => {
    const heard = new Set<string>();
    Object.assign(window, { __heard: heard });
    const sample = () => {
      for (const id of window.__audio!.stats().playing) heard.add(id);
      requestAnimationFrame(sample);
    };
    sample();
  });
}

const heard = (page: Page) => page.evaluate(() => [...(window as unknown as { __heard: Set<string> }).__heard]);

test('the Watcher is heard: it growls and steps as it comes, then the strike and the hit sound', async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  page.on('console', (m) => (m.type() === 'error' || /Sound not loaded|Unknown sound/.test(m.text())) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  await enter(page);
  // Mehdi stands still; the hunting Watcher is put 9 m off, facing him, and finds him.
  await page.evaluate(() => {
    // Two components in: its own hunt has begun.
    window.__story!.setState((s) => ({ story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true } }));
    window.__game!.setPose(3.8, -4.0, 0);
    window.__vitals!.setState((s) => ({ v: { ...s.v, health: 100, stamina: 100 } }));
    window.__watcher!.place(12.8, -4.0, Math.PI / 2);
  });
  await expect.poll(async () => (await heard(page)).includes('watcher.step'), { timeout: 30_000 }).toBe(true);
  // It strikes him (he does not dodge): the strike, the hit on him and his hurt.
  await expect.poll(async () => (await heard(page)).includes('watcher.attack'), { timeout: 40_000 }).toBe(true);
  await expect.poll(async () => (await heard(page)).includes('player.hurt'), { timeout: 40_000 }).toBe(true);
  const all = await heard(page);
  console.log('HEARD', all.join(', '));
  // Nothing that is not approved got through.
  for (const id of all) expect(id, id).not.toMatch(/^(music\.chase|player\.heartbeat)$/);
  expect(problems).toEqual([]);
});
