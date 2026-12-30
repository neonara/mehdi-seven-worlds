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

/**
 * The pipe in hand, the player at (6, 2) facing the Watcher, which stands `gap` m off and has not noticed yet.
 * Close (under 2 m) it notices at once and is winding up before a swing can land; at 2.3 m a light swing
 * reaches it first.
 */
async function arena(page: Page, gap = 1.6, query = '') {
  await serve(page);
  await enter(page, `/?debug&watcher${query}`);
  await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
  await take(page);
  await page.evaluate((g) => {
    window.__game!.setPose(6, 2, -Math.PI / 2);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__watcher!.place(6 + g, 2, Math.PI / 2);
  }, gap);
}
const wstate = (page: Page) => page.evaluate(() => window.__watcher!.get().state);
const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());
const gapTo = (page: Page) =>
  page.evaluate(() => {
    const w = window.__watcher!.get();
    const p = window.__game!.getState();
    return Math.hypot(w.x - p.x, w.z - p.z);
  });

test('a heavy blow breaks a segment of its Resolve, shows it, and scores', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  await page.evaluate(() => window.__watcher!.setResolve(80));
  await click(page, 'right');
  await expect.poll(() => wstate(page), { intervals: [50] }).toBe('stunned');
  await expect(page.locator('.vitals')).toContainText(String(POINTS.stun));
  const w = await watcher(page);
  expect(w.blow).toMatchObject({ n: 1, kind: 'break', heavy: true });
  expect(w.resolve).toBe(64);
  // It says so, and keeps saying so while it lasts, with its Resolve.
  await expect(page.locator('.threat.staggered p')).toHaveText('Staggered');
  await expect(page.locator('.resolve')).toHaveAttribute('aria-valuenow', '64');
  // A break is not a drive-off: afterwards it carries on at you.
  await expect.poll(() => wstate(page), { intervals: [100], timeout: 10_000 }).not.toBe('stunned');
  expect(await wstate(page)).not.toBe('withdraw');
  expect(problems).toEqual([]);
});

test('every blow has a visible result: it is bent back, lit, and knocked away, and your view kicks', async ({ page }) => {
  const problems = watch(page);
  await page.clock.install();
  await arena(page, 9);
  // From here the game's time moves only when the test says, a sixtieth of a second a frame. The flash lasts an
  // eighth of a second: on a busy computer one slow frame would hide it, or let the Watcher walk in unseen.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10_000);
  await page.evaluate(() => window.__watcher!.place(8.3, 2, Math.PI / 2));
  await click(page);
  const look = () =>
    page.evaluate(() => {
      const { blow, react, resolve, x, z } = window.__watcher!.get();
      const p = window.__game!.getState();
      // The view dips below where the player is looking.
      const dip = window.__three!().camera.rotation.x - p.pitch;
      return { n: blow.n, gap: Math.hypot(x - p.x, z - p.z), lean: Math.abs(react.lean), flash: react.flash, dip, resolve };
    });
  // To the frame the blow lands. It notices you and steps in before that, so the push is counted from there.
  let met = await look();
  let now = met;
  for (let frame = 0; now.n === 0 && frame < 60; frame++) {
    met = now;
    await page.clock.runFor(1000 / 60);
    now = await look();
  }
  expect(now.n).toBe(1);
  const seen = [now];
  for (let frame = 0; frame < 24; frame++) {
    await page.clock.runFor(1000 / 60);
    seen.push(await look());
  }
  expect(Math.max(...seen.map((s) => s.lean))).toBeGreaterThan(0.1);
  expect(Math.max(...seen.map((s) => s.flash))).toBeGreaterThan(0.3);
  expect(Math.min(...seen.map((s) => s.dip))).toBeLessThan(-0.003);
  // Pushed back by its blow.
  expect(Math.max(...seen.map((s) => s.gap))).toBeGreaterThan(met.gap + 0.2);
  expect(now.resolve).toBe(90);
  await expect(page.locator('.threat.staggered p')).toHaveText('Staggered');
  expect(problems).toEqual([]);
});

test('one slow frame does not carry a swing through it: the blow still lands', async ({ page }) => {
  const problems = watch(page);
  await page.clock.install();
  await arena(page, 9);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10_000);
  await page.evaluate(() => window.__watcher!.place(8.3, 2, Math.PI / 2));
  await click(page);
  // Into the swing, short of its mark; then a single frame of a fifth of a second, past the end of its window.
  for (let frame = 0; frame < 13; frame++) await page.clock.runFor(1000 / 60);
  expect((await watcher(page)).blow.n).toBe(0);
  await page.clock.fastForward(200);
  for (let frame = 0; frame < 6; frame++) await page.clock.runFor(1000 / 60);
  expect((await watcher(page)).blow.n).toBe(1);
  expect(problems).toEqual([]);
});

test('a light blow staggers it and costs it Resolve; it carries on, and nothing is scored until a segment breaks', async ({ page }) => {
  const problems = watch(page);
  await arena(page, 2.3);
  await click(page);
  await expect.poll(() => wstate(page), { intervals: [50] }).toBe('stunned');
  await expect.poll(() => wstate(page), { intervals: [50], timeout: 10_000 }).not.toBe('stunned');
  expect(await wstate(page)).not.toBe('withdraw');
  await expect(page.locator('.vitals')).not.toContainText(String(POINTS.stun));
  expect((await watcher(page)).resolve).toBe(90);
  expect(problems).toEqual([]);
});

test('running its Resolve out drives it off: it says so, scores, pulls away and does not strike', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  await page.evaluate(() => window.__watcher!.setResolve(10));
  await click(page, 'right');
  await expect.poll(() => wstate(page), { intervals: [50] }).toBe('stunned');
  await expect(page.locator('.vitals')).toContainText(String(POINTS.driven));
  const near = await gapTo(page);
  await expect.poll(() => wstate(page), { intervals: [100], timeout: 20_000 }).toBe('withdraw');
  await expect(page.locator('.threat.driven p')).toHaveText('Driven off');
  // It walks away, and the player is not touched.
  await expect.poll(() => gapTo(page), { intervals: [200], timeout: 30_000 }).toBeGreaterThan(near + 4);
  expect(await wstate(page)).toBe('withdraw');
  expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);
  expect(problems).toEqual([]);
});

test('a strike you dodge leaves it open: the label says so, and a counter in it does more', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  // Wait for it to wind up, then dodge (straight back) out of the strike.
  await expect.poll(() => wstate(page), { intervals: [20], timeout: 10_000 }).toBe('attack');
  await page.keyboard.press('KeyV');
  await expect.poll(async () => (await watcher(page)).open, { intervals: [20], timeout: 5000 }).toBeGreaterThan(0);
  await expect(page.locator('.threat.recovering p')).toHaveText('Recovering');
  // Step back in while it is open, and strike.
  await page.keyboard.down('KeyW');
  await expect.poll(() => gapTo(page), { intervals: [20] }).toBeLessThan(2.1);
  await page.keyboard.up('KeyW');
  expect((await watcher(page)).open).toBeGreaterThan(0);
  await click(page);
  await expect.poll(async () => (await watcher(page)).blow.n, { intervals: [10], timeout: 3000 }).toBe(1);
  expect((await watcher(page)).blow).toMatchObject({ counter: true, damage: 20 });
  expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);
  expect(problems).toEqual([]);
});

test('a light blow on raised claws does not stop the strike; it lands on you, and throws your arms up', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  await expect.poll(() => wstate(page), { intervals: [20], timeout: 10_000 }).toBe('attack');
  await click(page);
  await expect.poll(async () => (await watcher(page)).blow.n, { intervals: [10], timeout: 3000 }).toBe(1);
  expect((await watcher(page)).blow.kind).toBe('flinch');
  expect(await wstate(page)).toBe('attack');
  // The claws come down: it hits you for 35, and the arms play the damage clip.
  await expect.poll(() => page.evaluate(() => window.__vitals!.getState().v.health), { intervals: [50], timeout: 3000 }).toBe(65);
  await expect.poll(async () => (await arms(page)).left, { intervals: [20] }).toMatch(/damage/);
  expect(problems).toEqual([]);
});

test('a heavy blow on raised claws stops the strike: you take nothing', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  await expect.poll(() => wstate(page), { intervals: [20], timeout: 10_000 }).toBe('attack');
  await click(page, 'right');
  await expect.poll(() => wstate(page), { intervals: [20], timeout: 3000 }).toBe('stunned');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);
  expect(problems).toEqual([]);
});

test('low health pulses the screen, and the pulse stays still for people who ask for less motion', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  await expect(page.getByTestId('low-health')).toHaveCount(0);
  await page.evaluate(() => window.__strike!(35, 'a'));
  await page.waitForTimeout(900);
  await page.evaluate(() => window.__strike!(35, 'b'));
  await expect(page.getByTestId('low-health')).toBeVisible();
  const moving = await page.getByTestId('low-health').evaluate((el) => getComputedStyle(el).animationName);
  expect(moving).toBe('low-pulse');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await page.getByTestId('low-health').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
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

test('a heavy blow throws sparks, punches the view in and shakes it; a break slows what is drawn, not the rules', async ({ page }) => {
  const problems = watch(page);
  await arena(page);
  await page.evaluate(() => window.__watcher!.setResolve(80));
  await click(page, 'right');
  const seen = await page.evaluate(async () => {
    let fov = 70;
    let live = 0;
    let slow = 1;
    let kicks = 0;
    const until = performance.now() + 1200;
    while (performance.now() < until) {
      fov = Math.min(fov, window.__game!.getState().fov);
      live = Math.max(live, window.__sparks!.live());
      slow = Math.min(slow, window.__watcher!.get().react.scale);
      kicks = window.__sparks!.bursts;
      await new Promise(requestAnimationFrame);
    }
    return { fov, live, slow, kicks, end: window.__game!.getState().fov };
  });
  expect(seen.kicks).toBe(1);
  expect(seen.live).toBeGreaterThanOrEqual(20);
  expect(seen.fov).toBeLessThan(70 - 1.5);
  expect(seen.slow).toBeLessThan(0.5);
  // It is over: the view is back to its width and the sparks are gone.
  expect(seen.end).toBeCloseTo(70, 0);
  expect(await page.evaluate(() => window.__sparks!.live()), JSON.stringify(seen)).toBe(0);
  expect((await watcher(page)).react.scale).toBe(1);
  expect(problems).toEqual([]);
});

test('with reduced motion there is no shake, no view punch and no slow beat, and fewer sparks', async ({ page }) => {
  const problems = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await arena(page);
  await page.evaluate(() => window.__watcher!.setResolve(80));
  await click(page, 'right');
  const seen = await page.evaluate(async () => {
    let fov = 70;
    let live = 0;
    let slow = 1;
    const until = performance.now() + 1200;
    while (performance.now() < until) {
      fov = Math.min(fov, window.__game!.getState().fov);
      live = Math.max(live, window.__sparks!.live());
      slow = Math.min(slow, window.__watcher!.get().react.scale);
      await new Promise(requestAnimationFrame);
    }
    return { fov, live, slow, bursts: window.__sparks!.bursts };
  });
  expect(seen.bursts).toBe(1);
  expect(seen.live).toBeGreaterThan(0);
  expect(seen.live).toBeLessThan(15);
  expect(seen.fov).toBeCloseTo(70, 1);
  expect(seen.slow).toBe(1);
  expect(problems).toEqual([]);
});

// The weapon slots. Nothing in play grants a firearm yet (no approved model), so these tests find one through the
// ?debug hook, which gives ownership only: the slot can then be chosen, and the hands stay empty.
const slotsRow = (page: Page) => page.getByTestId('slots');
const found = (page: Page, id: 'handgun' | 'rifle') => page.evaluate((id) => window.__arsenal!.getState().collect(id), id);

test('three weapon slots: the pipe is in 1, 2 and 3 are empty and refuse, and the pipe stays in hand and swings', async ({ page }) => {
  const problems = watch(page);
  await arena(page, 2.3);
  const slots = slotsRow(page);
  await expect(slots.locator('.slot')).toHaveCount(3);
  await expect(slots.locator('.slot[data-slot="1"]')).toHaveClass(/on/);
  await expect(slots.locator('.slot[data-slot="1"]')).toContainText('Steel pipe');
  for (const n of [2, 3]) await expect(slots.locator(`.slot[data-slot="${n}"]`)).toHaveClass(/empty/);
  await page.keyboard.press('Digit2');
  await expect(slots.locator('.slot[data-slot="2"]')).toHaveAttribute('data-refused', '1');
  await expect(slots.locator('.slot[data-slot="3"]')).not.toHaveAttribute('data-refused', /.+/);
  await page.keyboard.press('Digit3');
  await expect(slots.locator('.slot[data-slot="3"]')).toHaveAttribute('data-refused', '2');
  await expect(slots.locator('.slot[data-slot="1"]')).toHaveClass(/on/);
  expect((await arms(page)).pipe).not.toBeNull();
  await click(page);
  await expect.poll(async () => (await watcher(page)).blow.n, { intervals: [20] }).toBe(1);
  expect(problems).toEqual([]);
});

test('a found firearm can be chosen with its key; the pipe is put away, cannot be swung, and comes back with 1', async ({ page }) => {
  const problems = watch(page);
  await arena(page, 30);
  const slots = slotsRow(page);
  expect(await found(page, 'handgun')).toBe(true);
  // Found twice is found once: nothing doubles.
  expect(await found(page, 'handgun')).toBe(false);
  expect(await page.evaluate(() => window.__arsenal!.getState().a.handgun)).toEqual({ owned: true, mag: 12, reserve: 12 });
  await expect(slots.locator('.slot[data-slot="2"]')).toContainText('Handgun');
  await expect(slots.locator('.slot[data-slot="3"]')).toHaveClass(/empty/);
  const before = await stamina(page);
  await page.keyboard.press('Digit2');
  await expect(slots.locator('.slot[data-slot="2"]')).toHaveClass(/on/);
  // The pipe is away and, with no firearm model yet, the hands stay empty; a click is no swing.
  await expect.poll(async () => (await arms(page)).pipe, { intervals: [10], timeout: 2000 }).toBeNull();
  await page.waitForTimeout(900);
  expect((await arms(page)).pipe).toBeNull();
  await click(page);
  await click(page, 'right');
  expect((await watcher(page)).blow.n).toBe(0);
  expect(await stamina(page)).toBeGreaterThanOrEqual(before - 1);
  expect(await page.evaluate(() => window.__arsenal!.getState().a.equipped)).toBe('handgun');
  // Back to the pipe: it is drawn again and swings.
  await page.keyboard.press('Digit1');
  await expect(slots.locator('.slot[data-slot="1"]')).toHaveClass(/on/);
  await expect.poll(async () => (await arms(page)).pipe, { intervals: [20], timeout: 3000 }).not.toBeNull();
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__watcher!.place(window.__game!.getState().x + 2.3, window.__game!.getState().z, Math.PI / 2));
  await click(page);
  await expect.poll(async () => (await watcher(page)).blow.n, { intervals: [20] }).toBe(1);
  expect(await page.evaluate(() => window.__arsenal!.getState().a.equipped)).toBe('pipe');
  expect(problems).toEqual([]);
});

test('switching works while walking, and a change asked for during a swing is made when the swing ends', async ({ page }) => {
  const problems = watch(page);
  await page.clock.install();
  await arena(page, 30);
  const slots = slotsRow(page);
  await found(page, 'handgun');
  await found(page, 'rifle');
  const at = () => page.evaluate(() => { const g = window.__game!.getState(); return g.x; });
  // Walking: hold W, ask for slot 3, keep walking.
  await page.keyboard.down('KeyW');
  const x0 = await at();
  await page.keyboard.press('Digit3');
  await expect(slots.locator('.slot[data-slot="3"]')).toHaveClass(/on/);
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyW');
  expect(Math.abs((await at()) - x0)).toBeGreaterThan(0.5);
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l.active), { timeout: 3000 }).toBe(2);
  // A swing needs the pipe, so go back to it; then ask for slot 2 in the middle of a swing.
  await page.keyboard.press('Digit1');
  await expect.poll(() => page.evaluate(() => window.__loadout!.getState().l), { timeout: 3000 }).toMatchObject({ active: 0, to: null, left: 0 });
  // The game's time is stopped so that the key comes as the swing starts: the change is kept to the end of it.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 10_000);
  await click(page);
  for (let frame = 0; frame < 10 && (await arms(page)).left !== 'pipe_light'; frame++) await page.clock.runFor(1000 / 60);
  expect((await arms(page)).left).toBe('pipe_light');
  await page.keyboard.press('Digit2');
  // The swing is not interrupted: slot 1 is still the one in hand at once; then the change is made.
  expect(await page.evaluate(() => window.__loadout!.getState().l.active)).toBe(0);
  // A click near the end of the swing would start the next one: with a change waiting it does not put it off.
  for (let frame = 0; frame < 26; frame++) await page.clock.runFor(1000 / 60);
  expect(await page.evaluate(() => window.__loadout!.getState().l)).toMatchObject({ active: 0, to: null, queued: 1 });
  await click(page);
  for (let frame = 0; frame < 10; frame++) await page.clock.runFor(1000 / 60);
  expect(await page.evaluate(() => window.__loadout!.getState().l.to)).toBe(1);
  await page.clock.resume();
  await expect(slots.locator('.slot[data-slot="2"]')).toHaveClass(/on/, { timeout: 3000 });
  expect(problems).toEqual([]);
});

test('what was found, its ammunition and the weapon in hand come back with Continue', async ({ page }) => {
  const problems = watch(page);
  await arena(page, 30);
  await found(page, 'rifle');
  await page.keyboard.press('Digit3');
  await expect.poll(() => page.evaluate(() => window.__arsenal!.getState().a.equipped), { timeout: 3000 }).toBe('rifle');
  await page.evaluate(() => window.__story!.getState().checkpoint());
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  const a = await page.evaluate(() => window.__arsenal!.getState().a);
  expect(a.rifle).toEqual({ owned: true, mag: 30, reserve: 30 });
  expect(a.handgun.owned).toBe(false);
  expect(a.equipped).toBe('rifle');
  await expect(slotsRow(page).locator('.slot[data-slot="3"]')).toHaveClass(/on/);
  await expect(slotsRow(page).locator('.slot[data-slot="2"]')).toHaveClass(/empty/);
  expect(problems).toEqual([]);
});

test('a new game forgets what was found', async ({ page }) => {
  await arena(page, 30);
  await found(page, 'handgun');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Restart level' }).click();
  await page.getByRole('button', { name: 'Lose progress?' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  expect(await page.evaluate(() => window.__arsenal!.getState().a)).toMatchObject({ handgun: { owned: false }, rifle: { owned: false }, equipped: 'pipe' });
});
