/**
 * The opening's own sound (approved by the owner on 20 December 2026 after listening to the preview mix), in the production
 * build: three parts from the cinematic-only list, kept to the opening's clock, with the game's own rain over them.
 *
 * What this can show: that the right part is playing at the right second, that there is true silence where the mix has
 * it, that it is really in the output (a level meter at the end of the chain), and how it behaves under pause, skip, mute
 * and the classic version. What it cannot show: how it sounds. That was judged by the owner, on the preview.
 */
import { expect, test, type Page } from '@playwright/test';

function watch(page: Page) {
  const problems: string[] = [];
  // three.js's own deprecation notice about THREE.Clock comes from the game's scene, not from the opening or its sound.
  page.on(
    'console',
    (m) => (m.type() === 'error' || m.type() === 'warning') && !/THREE\.Clock/.test(m.text()) && problems.push(m.text()),
  );
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const time = (page: Page) => page.locator('.cin').getAttribute('data-time').then(Number);
const reached = (page: Page, t: number, timeout = 30_000) =>
  page.waitForFunction((t) => Number(document.querySelector('.cin')?.getAttribute('data-time') ?? 0) >= t, t, { timeout });
const beds = (page: Page) => page.evaluate(() => window.__cinematicBeds?.active() ?? null);
const level = (page: Page) => page.evaluate(() => window.__cinematicBeds?.level() ?? null);
/** Starts the opening at `from` with the audio debug handle, and unlocks audio with a click, as a player's first touch does. */
async function open(page: Page, from: number, extra = '') {
  await page.goto(`/?cinematic&from=${from}&audiodebug${extra}&version=nour`);
  await page.mouse.click(5, 300);
  await expect.poll(() => page.evaluate(() => window.__cinematicBeds?.status().state), { timeout: 15_000 }).toBe('running');
  await expect.poll(() => page.evaluate(() => window.__cinematicBeds?.status().loaded), { timeout: 15_000 }).toBe(3);
}

test.describe('the opening sound parts', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('load, all three, and play part A from the right second when joined at 30 s; it is really in the output', async ({ page }) => {
    const problems = watch(page);
    const asked: string[] = [];
    page.on('request', (r) => /\/assets\/cinematic-audio\//.test(r.url()) && asked.push(r.url().split('/').pop()!));
    await open(page, 30);
    expect(asked.sort()).toEqual(['opening-a.mp3', 'opening-b.mp3', 'opening-c.mp3']);
    await expect.poll(async () => (await beds(page))?.map((b) => b.id)).toEqual(['bed.a']);
    // Joined at 30 s, the file is at about the same second, and stays within a quarter second of the clock.
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(1000);
      const [t, active] = [await time(page), (await beds(page))!];
      expect(active.map((b) => b.id)).toEqual(['bed.a']);
      expect(Math.abs(active[0].offset - t), `clock ${t} file ${active[0].offset}`).toBeLessThan(0.3);
    }
    // The hum and the air are in the output, not just scheduled.
    const peak = await page.evaluate(async () => {
      let max = 0;
      for (let i = 0; i < 20; i++) {
        max = Math.max(max, window.__cinematicBeds!.level());
        await new Promise((r) => setTimeout(r, 50));
      }
      return max;
    });
    expect(peak).toBeGreaterThan(0.0003);
    expect(problems).toEqual([]);
  });

  test('stay silent for the whole gap after Nour goes (52.3 to 55.3 s), then the door starts part B at its first second', async ({ page }) => {
    const problems = watch(page);
    await open(page, 51);
    // The click and its tail are in A, which ends at 52.3.
    await reached(page, 52.45);
    const quiet: number[] = [];
    while ((await time(page)) < 55.1) {
      expect(await beds(page), `t=${await time(page)}`).toEqual([]);
      quiet.push((await level(page))!);
      await page.waitForTimeout(150);
    }
    expect(Math.max(...quiet)).toBeLessThan(0.00002);
    expect(quiet.length).toBeGreaterThan(10);
    await expect.poll(async () => (await beds(page))?.map((b) => b.id), { timeout: 5000 }).toEqual(['bed.b']);
    const [t, b] = [await time(page), (await beds(page))![0]];
    expect(Math.abs(b.offset - (t - 55.3))).toBeLessThan(0.35);
    expect(problems).toEqual([]);
  });

  test('stay silent between the story bed and the faint wind (106 to 109.5 s), then part C opens the wind', async ({ page }) => {
    const problems = watch(page);
    await open(page, 104.5);
    await reached(page, 106.2);
    const quiet: number[] = [];
    while ((await time(page)) < 109.3) {
      expect(await beds(page), `t=${await time(page)}`).toEqual([]);
      quiet.push((await level(page))!);
      await page.waitForTimeout(150);
    }
    expect(Math.max(...quiet)).toBeLessThan(0.00002);
    await expect.poll(async () => (await beds(page))?.map((b) => b.id), { timeout: 5000 }).toEqual(['bed.c']);
    expect(problems).toEqual([]);
  });

  test('go quiet when paused, carry on at the right second, and fade out when skipped', async ({ page }) => {
    const problems = watch(page);
    await open(page, 80);
    await expect.poll(async () => (await beds(page))?.map((b) => b.id)).toEqual(['bed.b']);
    await page.keyboard.press('Escape');
    await expect.poll(() => beds(page)).toEqual([]);
    await page.waitForTimeout(2500);
    expect(await beds(page)).toEqual([]);
    await page.getByRole('region', { name: 'Paused' }).getByRole('button', { name: 'Resume' }).click();
    await expect.poll(async () => (await beds(page))?.length).toBe(1);
    await page.waitForTimeout(600);
    const [t, b] = [await time(page), (await beds(page))![0]];
    expect(Math.abs(b.offset - (t - 55.3)), `clock ${t} file ${b.offset}`).toBeLessThan(0.35);

    await page.getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(page.locator('.cin')).toHaveCount(0);
    expect(await beds(page)).toEqual([]);
    // Freed after the fades.
    await expect.poll(() => page.evaluate(() => window.__cinematicBeds === undefined), { timeout: 15_000 }).toBe(true);
    expect(problems).toEqual([]);
  });

  test("follow the player's mute: playing, but nothing reaches the output", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('mehdi.audio', JSON.stringify({ master: 0.8, music: 0.7, effects: 0.9, ambience: 0.8, muted: true })));
    await open(page, 80);
    await expect.poll(async () => (await beds(page))?.length).toBe(1);
    await page.waitForTimeout(800);
    expect(await level(page)).toBeLessThan(0.00001);
  });

  test('are not in the classic opening, and not in the game when the opening is off', async ({ page }) => {
    const problems = watch(page);
    const asked: string[] = [];
    page.on('request', (r) => /cinematic-audio/.test(r.url()) && asked.push(r.url()));
    await page.goto('/?cinematic&version=classic&from=30&audiodebug');
    await page.mouse.click(5, 300);
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => window.__cinematicBeds ?? null)).toBeNull();
    // The game's own start (the opening is off by default) never asks for them either.
    await page.goto('/?audiodebug&version=nour');
    await page.getByRole('button', { name: /new game/i }).click();
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => window.__cinematicBeds ?? null)).toBeNull();
    expect(asked).toEqual([]);
    expect(problems).toEqual([]);
  });
});
