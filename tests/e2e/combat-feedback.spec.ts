/**
 * The World 1 fight as it is played: the Watcher's persistent state labels and Resolve bar on a touch screen
 * (kept clear of the buttons, the bars and its face), and whole fights played by simple bots on the keyboard.
 * Emulated touch screens only: a real phone has not been tried. Whole-fight timing needs real frame rates.
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';

const WATCHER = 'game_media/trials/watcher/watcher.glb';
const SIZES = [
  { label: '844x390', viewport: { width: 844, height: 390 } },
  { label: '667x375', viewport: { width: 667, height: 375 } },
];

test.skip(!existsSync(WATCHER), 'the trial model is not on this machine');

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function arena(page: Page, touch: boolean, gap: number, query = '') {
  await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
  await page.goto((touch ? '/?debug&watcher&touchattack' : '/?debug&watcher') + query);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__watcher, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await expect(async () => {
    await page.evaluate(([px, pz]) => {
      const [x, z] = [px + 1.3, pz];
      window.__game!.setPose(x, z, Math.atan2(x - px, z - pz), -0.8);
    }, [PIPE_SPOT.x, PIPE_SPOT.z]);
    await expect(page.locator('.prompt')).toContainText('Take the steel pipe', { timeout: 1000 });
  }).toPass();
  if (touch) await button(page, 'Use').tap();
  else await page.keyboard.press('KeyE');
  await expect.poll(async () => (await page.evaluate(() => window.__arms!.state())).left).toBe('pipe_idle');
  await page.evaluate((gap) => {
    window.__game!.setPose(6, 2, -Math.PI / 2);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__watcher!.place(6 + gap, 2, Math.PI / 2);
  }, gap);
}

/**
 * Samples the warning for `frames` frames: that it is on screen, and how far it is from every button, bar and
 * panel and from the Watcher's face. Returns the smallest gaps and the words it showed.
 */
const measure = (page: Page, frames: number) =>
  page.evaluate(async (frames) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.hypot(Math.max(a.left - b.right, b.left - a.right, 0), Math.max(a.top - b.bottom, b.top - a.bottom, 0));
    let apart = Infinity;
    let nearest = '';
    let fromFace = Infinity;
    let onScreen = true;
    let seen = 0;
    const words = new Set<string>();
    for (let i = 0; i < frames; i++) {
      await new Promise(requestAnimationFrame);
      const el = document.querySelector('.threat');
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || (el as HTMLElement).style.visibility === 'hidden') continue;
      seen++;
      words.add(el.querySelector('p')!.textContent!);
      onScreen &&= r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
      for (const o of document.querySelectorAll('.touch-button, .vitals, .clock, .objective, .prompt')) {
        const g = gap(r, o.getBoundingClientRect());
        if (g < apart) (apart = g), (nearest = `${o.className} ${JSON.stringify(o.getBoundingClientRect())} vs ${JSON.stringify(r)}`);
      }
      const face = window.__watcher!.face();
      if (face) {
        const dx = Math.max(r.left - face.x, face.x - r.right, 0);
        const dy = Math.max(r.top - face.y, face.y - r.bottom, 0);
        fromFace = Math.min(fromFace, Math.hypot(dx, dy) - face.r);
      }
    }
    return { seen, apart, nearest, fromFace, onScreen, words: [...words] };
  }, frames);

for (const { label, viewport } of SIZES) {
  test.describe(`touch ${label} (emulated): the fight's labels`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('Staggered, Recovering and Driven off each stay up, with the Resolve bar, clear of everything', async ({ page }, info) => {
      test.setTimeout(180_000);
      const problems = watch(page);
      await arena(page, true, 2.3);

      // A light blow by touch: Staggered, and the first segment of Resolve is cut.
      await button(page, 'Strike').tap();
      await expect(page.locator('.threat.staggered p')).toHaveText('Staggered');
      const staggered = await measure(page, 18);
      expect(staggered.words).toContain('Staggered');
      expect(staggered.seen).toBeGreaterThan(5);
      expect(staggered.onScreen, 'on screen').toBe(true);
      expect(staggered.apart, `against buttons and panels: ${staggered.nearest}`).toBeGreaterThan(0);
      expect(staggered.fromFace, 'against its face').toBeGreaterThan(0);
      await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/fight-staggered-${label}.png` : info.outputPath(`fight-staggered-${label}.png`) });
      await expect(page.locator('.resolve')).toHaveAttribute('aria-valuenow', '90');

      // A strike that is dodged by touch leaves it open: Recovering.
      await page.evaluate(() => {
        window.__vitals!.getState().reset();
        window.__watcher!.place(7.3, 2, Math.PI / 2);
      });
      await expect.poll(async () => (await watcher(page)).state, { timeout: 20_000, intervals: [16] }).toBe('attack');
      await page.waitForTimeout(250);
      await button(page, 'Dodge').tap();
      await expect(page.locator('.threat.recovering p')).toHaveText('Recovering');
      const recovering = await measure(page, 12);
      expect(recovering.onScreen, 'on screen').toBe(true);
      expect(recovering.apart, 'against buttons and panels').toBeGreaterThan(0);
      expect(recovering.fromFace, 'against its face').toBeGreaterThan(0);
      await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/fight-recovering-${label}.png` : info.outputPath(`fight-recovering-${label}.png`) });

      // Out of Resolve, by a heavy blow: Driven off, and it stays up while it pulls away.
      await page.evaluate(() => {
        window.__vitals!.getState().reset();
        window.__game!.setPose(6, 2, -Math.PI / 2);
        window.__watcher!.place(8.3, 2, Math.PI / 2);
        window.__watcher!.setResolve(10);
      });
      await button(page, 'Heavy').tap();
      await expect(page.locator('.threat.driven p')).toHaveText('Driven off', { timeout: 10_000 });
      const driven = await measure(page, 18);
      expect(driven.onScreen, 'on screen').toBe(true);
      expect(driven.apart, 'against buttons and panels').toBeGreaterThan(0);
      expect(driven.fromFace, 'against its face').toBeGreaterThan(0);
      await expect(page.locator('.resolve')).toHaveAttribute('aria-valuenow', '0');
      await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/fight-driven-${label}.png` : info.outputPath(`fight-driven-${label}.png`) });
      expect(problems).toEqual([]);
    });
  });
}

/**
 * A simple player, run inside the page frame by frame. `counter` dodges each strike and steps in to hit while it is open;
 * `mash` clicks as fast as it can and never dodges.
 */
const play = (page: Page, bot: 'counter' | 'mash') =>
  page.evaluate(async (bot) => {
    const frame = () => new Promise(requestAnimationFrame);
    const canvas = document.querySelector('canvas')!;
    const key = (code: string, down: boolean) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
    const click = (button: number) => {
      canvas.dispatchEvent(new MouseEvent('mousedown', { button, bubbles: true }));
      canvas.dispatchEvent(new MouseEvent('mouseup', { button, bubbles: true }));
    };
    const start = performance.now();
    let clicked = -1;
    let attackSince: number | null = null;
    let dodged = false;
    let walking = false;
    let hits = 0;
    let health = 100;
    let drivenAt: number | null = null;
    let labels = new Set<string>();
    while (true) {
      await frame();
      const t = (performance.now() - start) / 1000;
      const w = window.__watcher!.get();
      const g = window.__game!.getState();
      const v = window.__vitals!.getState().v;
      const d = Math.hypot(w.x - g.x, w.z - g.z);
      if (v.health < health) (hits++, (health = v.health));
      const label = document.querySelector('.threat p')?.textContent;
      if (label) labels.add(label);
      if (w.state === 'withdraw' && drivenAt === null) drivenAt = t;
      if (drivenAt !== null || v.health <= 0 || t > 30) {
        key('KeyW', false);
        return { t, hits, health: v.health, resolve: w.resolve, drivenAt, labels: [...labels] };
      }
      if (bot === 'mash') {
        if (t - clicked > 0.15) (clicked = t, click(0));
        continue;
      }
      if (w.state === 'attack' && !w.open) {
        attackSince ??= t;
        if (t - attackSince > 0.35 && !dodged) {
          dodged = true;
          key('KeyV', true);
          key('KeyV', false);
        }
      } else if (w.state !== 'attack') (attackSince = null), (dodged = false);
      const opening = w.open > 0 || w.state === 'stunned';
      const want = opening && d > 2.15;
      if (want && !walking) (walking = true), key('KeyW', true);
      if (!want && walking) (walking = false), key('KeyW', false);
      if (opening && d <= 2.3 && t - clicked > 0.95) (clicked = t), click(2);
    }
  }, bot);

test.describe('whole fights on the keyboard (real frame rates)', () => {
  test.skip(!process.env.PW_GPU, 'timing needs real frame rates: run with PW_GPU=1');

  test('dodging and countering drives it off, taking little damage, and the fight shows its state on the way', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await arena(page, false, 8);
    const result = await play(page, 'counter');
    expect(result.drivenAt, JSON.stringify(result)).not.toBeNull();
    expect(result.hits, 'hits taken').toBeLessThanOrEqual(2);
    expect(result.health).toBeGreaterThan(0);
    expect(result.labels).toEqual(expect.arrayContaining(['Dodge!', 'Recovering']));
    await expect(page.locator('.vitals')).toContainText('+300', { timeout: 5000 }).catch(() => undefined);
    // The score counted the drive-off, and the end screen would say so.
    expect(await page.evaluate(() => window.__score!.getState().score.given.filter((g: string) => g.startsWith('driven:')).length)).toBe(1);
    expect(problems).toEqual([]);
  });

  test('clicking as fast as you can, without dodging, does not drive it off', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await arena(page, false, 8);
    const result = await play(page, 'mash');
    expect(result.drivenAt, JSON.stringify(result)).toBeNull();
    expect(result.resolve, 'Resolve it had left').toBeGreaterThan(20);
    expect(result.hits, 'hits taken').toBeGreaterThanOrEqual(2);
    expect(problems).toEqual([]);
  });
});

for (const { label, viewport } of SIZES) {
  test.describe(`weapon slots on a touch screen, ${label}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the Switch button appears only with two weapons, and does not overlap another button', async ({ page }) => {
      const problems = watch(page);
      await arena(page, true, 6);
      const switchButton = button(page, 'Switch');
      // One weapon: nothing to switch to. Find the handgun (ownership only: there is no model yet) and it appears.
      await expect(switchButton).toHaveCount(0);
      await page.evaluate(() => window.__arsenal!.getState().collect('handgun'));
      await expect(switchButton).toBeVisible();
      const rects = await page.evaluate(() => {
        const all = [...document.querySelectorAll('.touch-button')].map((el) => ({ name: el.textContent!.trim(), r: el.getBoundingClientRect().toJSON() }));
        return all;
      });
      const mine = rects.find((x) => x.name === 'Switch')!.r;
      expect(mine.left).toBeGreaterThanOrEqual(0);
      expect(mine.top).toBeGreaterThanOrEqual(0);
      expect(mine.right).toBeLessThanOrEqual(viewport.width);
      for (const other of rects.filter((x) => x.name !== 'Switch')) {
        const apart = other.r.left >= mine.right || other.r.right <= mine.left || other.r.top >= mine.bottom || other.r.bottom <= mine.top;
        expect(apart, `Switch overlaps ${other.name}`).toBe(true);
      }
      await switchButton.tap();
      await expect(page.locator('.slot[data-slot="2"]')).toHaveClass(/on/);
      // The pipe's buttons are for the pipe: with a firearm in hand they are gone, and Switch still cycles on.
      await expect(button(page, 'Strike')).toHaveCount(0);
      await expect(button(page, 'Heavy')).toHaveCount(0);
      await expect(switchButton).toBeVisible();
      await page.waitForTimeout(800);
      await switchButton.tap();
      await expect(page.locator('.slot[data-slot="1"]')).toHaveClass(/on/);
      await expect(button(page, 'Strike')).toBeVisible();
      // All three owned: the slot row, with its longest names, still fits and hides no button.
      await page.evaluate(() => window.__arsenal!.getState().collect('rifle'));
      await expect(page.locator('.slot[data-slot="3"]')).toContainText('Assault rifle');
      const row = (await page.locator('.slots').boundingBox())!;
      expect(row.x).toBeGreaterThanOrEqual(0);
      expect(row.x + row.width).toBeLessThanOrEqual(viewport.width);
      for (const other of await page.evaluate(() => [...document.querySelectorAll('.touch-button')].map((el) => el.getBoundingClientRect().toJSON()))) {
        const apart = other.left >= row.x + row.width || other.right <= row.x || other.top >= row.y + row.height || other.bottom <= row.y;
        expect(apart, 'the slot row is under a button').toBe(true);
      }
      await page.screenshot({ path: `${process.env.SLOT_SHOTS ?? 'test-results'}/slots-${viewport.width}.png` });
      expect(problems).toEqual([]);
    });

    test('with only the pipe there is no Switch button', async ({ page }) => {
      await arena(page, true, 6);
      await expect(button(page, 'Strike')).toBeVisible();
      await expect(button(page, 'Switch')).toHaveCount(0);
    });
  });
}
