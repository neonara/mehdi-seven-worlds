/**
 * The combat expansion in the production build: guns found in the village, fired, reloaded and kept; bugs that
 * die and score once; glass that breaks; the touch Fire and Reload buttons. Automated, on emulated screens: nothing
 * here is a human playtest or a real phone, and no sound is heard.
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { FIREARMS } from '../../src/core/combat/config';
import { POINTS } from '../../src/core/combat/score';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__held, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  // Under pointer lock a mouse move turns the view: put the pointer where clicks will be, once, now.
  if (!touch) await page.mouse.move(640, 360);
}

const arsenal = (page: Page) => page.evaluate(() => window.__arsenal!.getState().a);
const give = (page: Page, ...ids: ('handgun' | 'rifle')[]) =>
  page.evaluate((ids) => ids.forEach((id) => window.__arsenal!.getState().collect(id)), ids);
const choose = async (page: Page, slot: number) => {
  await page.evaluate((slot) => window.__loadout!.getState().choose(slot), slot);
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l), { timeout: 5000 }).toMatchObject({ active: slot, to: null, left: 0 });
};
const click = async (page: Page, hold = 0) => {
  await page.mouse.move(640, 360);
  await page.mouse.down();
  if (hold) await page.waitForTimeout(hold);
  await page.mouse.up();
};
/** Open ground, facing +X, with the bugs left asleep (they wake only once the pipe is in hand). */
const openGround = (page: Page) => page.evaluate(() => window.__game!.setPose(-20, 4, -Math.PI / 2, 0));

/** Stands where the game offers a find, looking at it. */
async function standAtFind(page: Page, id: string, text: RegExp) {
  await expect(async () => {
    const ok = await page.evaluate(async (id) => {
      const f = window.__finds!.find((f) => f.id === id)!;
      for (const d of [0.9, 1.3]) {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const x = f.x + Math.sin(a) * d;
          const z = f.z + Math.cos(a) * d;
          window.__game!.setPose(x, z, Math.atan2(x - f.x, z - f.z), Math.atan2(f.y - 1.6, d));
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const p = window.__game!.getState();
          if (Math.hypot(p.x - x, p.z - z) < 0.05 && /Take/.test(document.querySelector('.prompt')?.textContent ?? '')) return true;
        }
      }
      return false;
    }, id);
    expect(ok).toBe(true);
    await expect(page.locator('.prompt')).toContainText(text, { timeout: 1500 });
  }).toPass();
}

test('the handgun and its ammunition are found, taken once, kept by Continue, and gone on a new game', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  expect((await arsenal(page)).handgun.owned).toBe(false);
  await standAtFind(page, 'handgun', /Take the handgun/);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await arsenal(page)).handgun).toEqual({ owned: true, mag: FIREARMS.handgun.magazine, reserve: FIREARMS.handgun.spare });
  expect((await arsenal(page)).taken).toEqual(['handgun']);
  // It is gone from where it lay: nothing to take there now, and pressing E again gives nothing more.
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  expect((await arsenal(page)).handgun).toEqual({ owned: true, mag: 12, reserve: 12 });

  // The ammunition is taken only up to what can be carried.
  await standAtFind(page, 'handgun-ammo', /ammunition/);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await arsenal(page)).handgun.reserve).toBe(FIREARMS.handgun.spare + FIREARMS.handgun.ammoFind);
  expect((await arsenal(page)).taken).toEqual(['handgun', 'handgun-ammo']);

  // Continue brings back the same, and what was taken stays taken.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  expect(await arsenal(page)).toMatchObject({ handgun: { owned: true, mag: 12, reserve: 24 }, taken: ['handgun', 'handgun-ammo'] });

  // A new game starts with nothing.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Restart level' }).click();
  await page.getByRole('button', { name: 'Lose progress?' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  expect(await arsenal(page)).toMatchObject({ handgun: { owned: false }, rifle: { owned: false }, taken: [] });
  expect(problems).toEqual([]);
});

test('the handgun fires one round a pull, reloads from the reserve, and changing weapon drops a reload', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await give(page, 'handgun');
  await openGround(page);
  await choose(page, 1);
  await expect(page.locator('.ammo')).toContainText('12');

  await click(page);
  await expect.poll(async () => (await arsenal(page)).handgun.mag).toBe(11);
  await page.waitForTimeout(500);
  // Holding the trigger does not repeat a semi-automatic.
  await click(page, 900);
  await expect.poll(async () => (await arsenal(page)).handgun.mag).toBe(10);
  expect((await arsenal(page)).handgun.reserve).toBe(12);

  // Reload: the magazine fills from the reserve, and only after the reload time.
  await page.keyboard.press('KeyR');
  await expect(page.locator('.ammo')).toContainText('Reloading');
  expect((await arsenal(page)).handgun.mag).toBe(10);
  await expect.poll(async () => (await arsenal(page)).handgun, { timeout: 8000 }).toEqual({ owned: true, mag: 12, reserve: 10 });

  // A reload dropped by changing weapon takes nothing from the reserve.
  await page.evaluate(() => window.__arsenal!.getState().setKit('handgun', { owned: true, mag: 4, reserve: 12 }));
  await page.keyboard.press('KeyR');
  await expect(page.locator('.ammo')).toContainText('Reloading');
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(1200);
  expect((await arsenal(page)).handgun).toEqual({ owned: true, mag: 4, reserve: 12 });

  // Empty with nothing to load: a click, and nothing is spent.
  await choose(page, 1);
  await page.evaluate(() => window.__arsenal!.getState().setKit('handgun', { owned: true, mag: 0, reserve: 0 }));
  await click(page);
  await page.waitForTimeout(300);
  expect((await arsenal(page)).handgun).toEqual({ owned: true, mag: 0, reserve: 0 });
  await expect(page.locator('.ammo')).toContainText('Out of ammunition');
  expect(problems).toEqual([]);
});

test('the rifle keeps firing while the trigger is held, and stops when the magazine is empty', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await give(page, 'rifle');
  await openGround(page);
  await choose(page, 2);
  await page.evaluate(() => window.__arsenal!.getState().setKit('rifle', { owned: true, mag: 6, reserve: 0 }));
  await click(page, 1500);
  await expect.poll(async () => (await arsenal(page)).rifle.mag).toBe(0);
  expect((await arsenal(page)).rifle.reserve).toBe(0);
  expect(problems).toEqual([]);
});

test('a crawler dies to the handgun, scores once, and a shellback takes far more', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await give(page, 'handgun', 'rifle');
  await openGround(page);
  await choose(page, 1);
  const score = () => page.evaluate(() => window.__score!.getState().score.total);
  const base = await score();
  // The bug stands 4 m ahead; aimed at its middle.
  const aimAt = (height: number) => page.evaluate((h) => window.__game!.setPose(-20, 4, -Math.PI / 2, Math.atan2(h - 1.6, 4)), height);
  await page.evaluate(() => window.__bugs!.place('crawler-1', -16, 4, Math.PI / 2));
  await aimAt(0.15);
  for (let i = 0; i < 6; i++) {
    const b = await page.evaluate(() => window.__bugs!.list().find((b) => b.id === 'crawler-1')!);
    if (b.state === 'dead') break;
    await click(page);
    await page.waitForTimeout(450);
  }
  await expect.poll(() => page.evaluate(() => window.__bugs!.list().find((b) => b.id === 'crawler-1')!.state)).toBe('dead');
  expect(await score()).toBe(base + POINTS.crawler);
  // More shots into a dead bug change nothing.
  await click(page);
  await page.waitForTimeout(500);
  expect(await score()).toBe(base + POINTS.crawler);

  // The hit marker flashes round the crosshair when a bullet lands on a bug, and is red for the kill.
  await page.evaluate(() => window.__bugs!.place('crawler-2', -16, 4, Math.PI / 2));
  await page.evaluate(() => window.__game!.setPose(-20, 4, -Math.PI / 2, Math.atan2(0.15 - 1.65, 4)));
  await page.waitForTimeout(500);
  await click(page);
  await expect(page.locator('.hitmarker')).toHaveCount(1);
  await page.waitForTimeout(500);
  await click(page);
  await expect(page.locator('.hitmarker.kill')).toHaveCount(1);
  await page.evaluate(() => window.__bugs!.place('crawler-2', 5, 5, 0));
  await aimAt(0.15);

  // The shellback: a few pistol shots do not kill it.
  await page.evaluate(() => window.__bugs!.place('shellback-1', -16, 4, Math.PI / 2));
  await aimAt(0.4);
  for (let i = 0; i < 3; i++) {
    await click(page);
    await page.waitForTimeout(450);
  }
  const big = await page.evaluate(() => window.__bugs!.list().find((b) => b.id === 'shellback-1')!);
  expect(big.state).not.toBe('dead');
  expect(big.health).toBeLessThan(150);
  expect(big.health).toBeGreaterThan(0);
  expect(await score()).toBe(base + 2 * POINTS.crawler);
  expect(problems).toEqual([]);
});

const WATCHER = 'game_media/trials/watcher/watcher.glb';

test('a bullet only makes the Watcher flinch: no Resolve is lost, and it is not driven off', async ({ page }) => {
  test.skip(!existsSync(WATCHER), 'the trial model is not on this machine');
  const problems = watch(page);
  await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
  await page.goto('/?debug&watcher');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__watcher, null, { timeout: 60_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await page.mouse.move(640, 360);
  await give(page, 'handgun');
  await choose(page, 1);
  await page.evaluate(() => {
    window.__story!.setState((s) => ({ story: { ...s.story, weapon: true, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true } }));
    window.__game!.setPose(6, 2, -Math.PI / 2, 0);
    window.__watcher!.place(12, 2, Math.PI / 2);
  });
  const before = await page.evaluate(() => window.__watcher!.get());
  for (let i = 0; i < 3; i++) {
    await click(page);
    await page.waitForTimeout(450);
  }
  await expect.poll(() => page.evaluate(() => window.__watcher!.get().blow.n), { timeout: 5000 }).toBeGreaterThan(0);
  const after = await page.evaluate(() => window.__watcher!.get());
  expect(after.resolve).toBe(before.resolve);
  expect(after.blow).toMatchObject({ kind: 'flinch', damage: 0, bullet: true });
  expect(after.stage).toBe('hunting');
  expect(after.state).not.toBe('stunned');
  expect(problems).toEqual([]);
});

test('glass breaks to one bullet, stays broken, and the barricade is in the village', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await give(page, 'handgun');
  await choose(page, 1);
  const list = () => page.evaluate(() => window.__breakables!.list());
  const all = await list();
  expect(all.filter((b) => b.kind === 'barricade').length).toBeGreaterThanOrEqual(3);
  expect(all.filter((b) => b.kind === 'glass').length).toBeGreaterThanOrEqual(5);
  const glass = all.find((b) => b.kind === 'glass' && b.top - b.y < 0.5)!;
  expect(glass.broken).toBe(false);
  // Three metres off, level with it, in the open if there is any line to it; otherwise try the other sides.
  await expect(async () => {
    const hit = await page.evaluate(async (g) => {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = g.x + Math.sin(a) * 3;
        const z = g.z + Math.cos(a) * 3;
        window.__game!.setPose(x, z, Math.atan2(x - g.x, z - g.z), Math.atan2(g.y + 0.15 - 1.6, 3));
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        const before = window.__breakables!.list().find((b) => b.key === g.key)!.broken;
        if (before) return true;
        document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
        document.querySelector('canvas')!.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
        await new Promise((r) => setTimeout(r, 450));
        if (window.__breakables!.list().find((b) => b.key === g.key)!.broken) return true;
      }
      return false;
    }, glass);
    expect(hit).toBe(true);
  }).toPass();
  expect((await list()).find((b) => b.key === glass.key)!.broken).toBe(true);
  expect(problems).toEqual([]);
});

test('a bullet breaks a barricade, a crate and a barrel: a solid prop is not its own cover', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await give(page, 'rifle');
  await choose(page, 2);
  const all = await page.evaluate(() => window.__breakables!.list());
  for (const kind of ['barricade', 'crate', 'barrel'] as const) {
    const target = all.find((b) => b.kind === kind)!;
    await expect(async () => {
      const broke = await page.evaluate(async (t) => {
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const x = t.x + Math.sin(a) * 2.4;
          const z = t.z + Math.cos(a) * 2.4;
          window.__game!.setPose(x, z, Math.atan2(x - t.x, z - t.z), Math.atan2(t.top * 0.6 - 1.65, 2.4));
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const p = window.__game!.getState();
          if (Math.hypot(p.x - x, p.z - z) > 0.05) continue;
          window.__arsenal!.setState((s) => ({ a: { ...s.a, rifle: { owned: true, mag: 30, reserve: 60 } } }));
          const canvas = document.querySelector('canvas')!;
          canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
          await new Promise((r) => setTimeout(r, 450));
          canvas.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
          await new Promise((r) => setTimeout(r, 250));
          if (window.__breakables!.list().find((b) => b.key === t.key)!.broken) return true;
        }
        return false;
      }, target);
      expect(broke).toBe(true);
    }).toPass();
  }
  expect(problems).toEqual([]);
});

test.describe('touch: Fire and Reload appear with a gun in hand and clear of the other buttons', () => {
  for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: true });
      test('layout and a tap on Reload', async ({ page }) => {
        const problems = watch(page);
        await enter(page, true);
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        await expect(button('Fire')).toHaveCount(0);
        await give(page, 'handgun');
        await page.evaluate(() => window.__loadout!.getState().choose(1));
        await expect(button('Fire')).toBeVisible();
        await expect(button('Reload')).toBeVisible();
        // Nothing overlaps, nothing is off screen, and the ammunition readout does not sit on a button.
        const boxes = await page.evaluate(() =>
          [...document.querySelectorAll('.touch-button, .ammo, .slots, [data-testid=slots]')].filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => {
            const r = e.getBoundingClientRect();
            return { name: (e.textContent ?? '').trim().slice(0, 16) || e.className, x: r.x, y: r.y, w: r.width, h: r.height };
          }),
        );
        for (const b of boxes) {
          expect(b.x, b.name).toBeGreaterThanOrEqual(0);
          expect(b.y, b.name).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w, b.name).toBeLessThanOrEqual(viewport.width + 0.5);
          expect(b.y + b.h, b.name).toBeLessThanOrEqual(viewport.height + 0.5);
        }
        const touching = boxes.flatMap((a, i) =>
          boxes.slice(i + 1).filter((b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1).map((b) => `${a.name} / ${b.name}`),
        );
        expect(touching).toEqual([]);
        // Fire shoots; Reload reloads.
        await page.evaluate(() => window.__game!.setPose(-20, 4, -Math.PI / 2, 0));
        await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l), { timeout: 5000 }).toMatchObject({ active: 1, to: null, left: 0 });
        await button('Fire').tap();
        await expect.poll(async () => (await arsenal(page)).handgun.mag).toBeLessThan(12);
        await button('Reload').tap();
        await expect.poll(async () => (await arsenal(page)).handgun.mag, { timeout: 8000 }).toBe(12);
        expect(problems).toEqual([]);
      });
    });
  }
});
