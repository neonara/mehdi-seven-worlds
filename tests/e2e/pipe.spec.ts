/**
 * The steel pipe in the production build: lying on the garage floor, taken with
 * E, then swung. The Watcher is not approved and so not in the build: the tests
 * that need it hand the page the trial copy.
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { MELEE } from '../../src/core/combat/config';
import { POINTS } from '../../src/core/combat/score';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';

const WATCHER = 'game_media/trials/watcher/watcher.glb';

test.skip(!existsSync(WATCHER), 'the trial model is not on this machine');

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

async function serve(page: Page) {
  await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
}

async function enter(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms, null, { timeout: 60_000 });
  await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
}

/** Stands a step short of the pipe in the garage, looking down at it. */
async function besideThePipe(page: Page) {
  await page.evaluate(([px, pz]) => {
    const [x, z] = [px + 1.3, pz];
    window.__game!.setPose(x, z, Math.atan2(x - px, z - pz), -0.8);
  }, [PIPE_SPOT.x, PIPE_SPOT.z]);
}

async function take(page: Page) {
  // Tried again because the game may still be putting you at the start as the opening ends.
  await expect(async () => {
    await besideThePipe(page);
    await expect(page.locator('.prompt')).toContainText('Take the steel pipe', { timeout: 1000 });
  }).toPass();
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await arms(page)).pipe).not.toBeNull();
  await expect.poll(async () => (await arms(page)).left).toBe('pipe_idle');
}

const arms = (page: Page) => page.evaluate(() => window.__arms!.state());
const stamina = (page: Page) => page.evaluate(() => window.__vitals!.getState().v.stamina);
const click = async (page: Page, button: 'left' | 'right' = 'left') => {
  await page.mouse.move(640, 360);
  await page.mouse.down({ button });
  await page.mouse.up({ button });
};

test('the normal game has the pipe: it lies there, and a click swings nothing until it is taken', async ({ page }) => {
  const problems = watch(page);
  const asked: string[] = [];
  page.on('request', (r) => /SteelPipe|arms-pipe/.test(r.url()) && asked.push(r.url().split('/').pop()!));
  await enter(page, '/?debug');
  await click(page);
  await page.waitForTimeout(600);
  expect((await arms(page)).pipe).toBeNull();
  expect(await stamina(page)).toBe(100);
  expect(asked.sort()).toEqual(['PROP_SteelPipe.glb', 'mehdi-arms-pipe.glb']);
  expect(problems).toEqual([]);
});

test('?nopipe leaves it out, and asks for neither model', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => /SteelPipe|arms-pipe/.test(r.url()) && asked.push(r.url()));
  await enter(page, '/?debug&nopipe');
  expect(await page.evaluate(() => window.__arms!.state().pipe)).toBeNull();
  expect(asked).toEqual([]);
});

test('a missing pipe model is reported', async ({ page }) => {
  await page.route('**/assets/characters/mehdi-arms-pipe.glb', (r) => r.fulfill({ status: 404 }));
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'New Game' }).click();
  await expect(page.getByRole('alert')).toContainText('mehdi-arms-pipe.glb');
});

test('it lies in the garage until you take it, and swings nothing before that', async ({ page }) => {
  const problems = watch(page);
  await serve(page);
  await enter(page, '/?debug');
  await click(page);
  await page.waitForTimeout(600);
  expect((await arms(page)).pipe).toBeNull();
  expect(await stamina(page)).toBe(100);
  await expect(page.locator('.prompt')).toBeHidden();
  await take(page);
  // Gone from the floor: nothing more to take.
  await besideThePipe(page);
  await page.waitForTimeout(500);
  await expect(page.locator('.prompt')).toBeHidden();
  expect(problems).toEqual([]);
});

test('having taken it is saved: continuing keeps it in the hand, and a new game puts it back', async ({ page }) => {
  const problems = watch(page);
  await enter(page, '/?debug');
  await take(page);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms, null, { timeout: 60_000 });
  await expect.poll(async () => (await arms(page)).pipe).not.toBeNull();
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Erase progress?' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms, null, { timeout: 60_000 });
  expect((await arms(page)).pipe).toBeNull();
  expect(problems).toEqual([]);
});

test('clicking swings it, left and right, and each costs strength', async ({ page }) => {
  const problems = watch(page);
  await serve(page);
  await enter(page, '/?debug');
  await take(page);
  for (const [button, kind] of [['left', 'light'], ['right', 'heavy']] as const) {
    await page.waitForTimeout(3000);
    const before = await stamina(page);
    await click(page, button);
    await expect.poll(async () => (await arms(page)).left).toBe(`pipe_${kind}`);
    expect(before - (await stamina(page))).toBeGreaterThan(MELEE[kind].stamina / 2);
    await expect.poll(async () => (await arms(page)).left).toBe('pipe_idle');
  }
  expect(problems).toEqual([]);
});

test('a heavy blow stuns the Watcher and scores', async ({ page }) => {
  const problems = watch(page);
  await serve(page);
  await enter(page, '/?debug&watcher');
  await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
  await take(page);
  await page.evaluate(() => {
    window.__game!.setPose(6, 2, -Math.PI / 2);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__watcher!.place(7.6, 2, Math.PI / 2);
  });
  await click(page, 'right');
  await expect.poll(async () => page.evaluate(() => window.__watcher!.get().state), { intervals: [50] }).toBe('stunned');
  await expect(page.locator('.vitals')).toContainText(String(POINTS.stun));
  expect(problems).toEqual([]);
});

test('after a heavy stun the Watcher pulls back instead of pressing on', async ({ page }) => {
  const problems = watch(page);
  await serve(page);
  await enter(page, '/?debug&watcher');
  await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
  await take(page);
  await page.evaluate(() => {
    window.__game!.setPose(6, 2, -Math.PI / 2);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__watcher!.place(7.6, 2, Math.PI / 2);
  });
  await click(page, 'right');
  const state = () => page.evaluate(() => window.__watcher!.get().state);
  const gap = () =>
    page.evaluate(() => {
      const w = window.__watcher!.get();
      const p = window.__game!.getState();
      return Math.hypot(w.x - p.x, w.z - p.z);
    });
  await expect.poll(state, { intervals: [50] }).toBe('stunned');
  const near = await gap();
  await expect.poll(state, { intervals: [100], timeout: 20_000 }).toBe('withdraw');
  // It walks away, and the player is not touched.
  await expect.poll(gap, { intervals: [200], timeout: 30_000 }).toBeGreaterThan(near + 4);
  expect(await state()).toBe('withdraw');
  expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);
  expect(problems).toEqual([]);
});

test('a light blow only staggers it; a second one close behind drives it off', async ({ page }) => {
  const problems = watch(page);
  await serve(page);
  await enter(page, '/?debug&watcher');
  await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
  await take(page);
  await page.evaluate(() => {
    window.__game!.setPose(6, 2, -Math.PI / 2);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__watcher!.place(7.6, 2, Math.PI / 2);
  });
  const state = () => page.evaluate(() => window.__watcher!.get().state);
  await click(page);
  await expect.poll(state, { intervals: [50] }).toBe('stunned');
  // Back on its feet without leaving, and nothing scored.
  await expect.poll(state, { intervals: [50], timeout: 10_000 }).not.toBe('stunned');
  expect(await state()).not.toBe('withdraw');
  await expect(page.locator('.vitals')).not.toContainText(String(POINTS.stun));
  // The second light blow, inside the follow-up window.
  await page.evaluate(() => {
    const w = window.__watcher!.get();
    window.__game!.setPose(w.x - 1.6, w.z, -Math.PI / 2);
  });
  await click(page);
  await expect.poll(state, { intervals: [100], timeout: 20_000 }).toBe('withdraw');
  await expect(page.locator('.vitals')).toContainText(String(POINTS.stun));
  expect(problems).toEqual([]);
});

test('a claw that lands first knocks the swing away: they cannot both land', async ({ page }) => {
  const problems = watch(page);
  await serve(page);
  await enter(page, '/?debug&watcher');
  await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
  await take(page);
  await page.evaluate(() => {
    window.__game!.setPose(6, 2, -Math.PI / 2);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__watcher!.place(7.6, 2, Math.PI / 2);
  });
  await click(page, 'right');
  await expect.poll(async () => (await arms(page)).left, { intervals: [20] }).toBe('pipe_heavy');
  await page.evaluate(() => window.__strike!(10, 'first'));
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__watcher!.get().state)).not.toBe('stunned');
  expect((await arms(page)).left).toBe('pipe_idle');
  await expect(page.locator('.vitals')).not.toContainText(String(POINTS.stun));
  expect(problems).toEqual([]);
});
