/**
 * Health, stamina, dodging, healing, falling and score in the production build,
 * by keyboard and by emulated touch. Also that the only sounds are Mehdi moving.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { COMBAT } from '../../src/core/combat/config';
import { POINTS } from '../../src/core/combat/score';
import type { Target } from '../../src/levels/level01/story/story';
import { handsFree } from './hands';

const EAST = -Math.PI / 2;

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const player = (page: Page) => page.evaluate(() => window.__game!.getState());
const vitals = (page: Page) => page.evaluate(() => window.__vitals!.getState().v);
const story = (page: Page) => page.evaluate(() => window.__story!.getState().story);
const pose = (page: Page, x: number, z: number, yaw: number) =>
  page.evaluate(([x, z, yaw]) => window.__game!.setPose(x, z, yaw), [x, z, yaw] as const);
const strike = (page: Page, damage: number) =>
  page.evaluate((damage) => window.__strike!(damage, `test-${Math.random()}`), damage);
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });

async function enter(page: Page, { touch = false, url = '/?debug' } = {}) {
  await page.goto(url);
  // A second visit in one test finds a saved game, and New Game then asks twice.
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

async function standAt(page: Page, id: Target) {
  const found = await page.evaluate(async (id) => {
    const s = window.__spots!.find((s) => s.id === id)!;
    for (const distance of [1.3, 1.7, 2.1, 1.0])
      for (let step = 0; step < 16; step++) {
        const angle = (step / 16) * Math.PI * 2;
        const x = s.x + Math.sin(angle) * distance;
        const z = s.z + Math.cos(angle) * distance;
        window.__game!.setPose(x, z, Math.atan2(x - s.x, z - s.z), Math.atan2(s.y - 1.65, distance));
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        const p = window.__game!.getState();
        if (Math.hypot(p.x - x, p.z - z) < 0.01 && window.__story!.getState().target === id) return true;
      }
    return false;
  }, id);
  expect(found, `somewhere to stand for ${id}`).toBe(true);
}

/** How far one dodge carries from open ground, and in which direction. */
async function dodged(page: Page, press: () => Promise<void>) {
  await page.evaluate((stamina) => window.__vitals!.setState((s) => ({ v: { ...s.v, stamina, exhausted: false, cooldown: 0 } })), COMBAT.maxStamina);
  // The end of the opening puts the player back at the gate, which on a busy machine can come after this pose.
  for (let tries = 0; tries < 6; tries++) {
    await pose(page, 6, 0, EAST);
    await page.waitForTimeout(500);
    if (Math.abs((await player(page)).x - 6) < 0.1) break;
  }
  await press();
  await expect.poll(async () => (await vitals(page)).stamina).toBeLessThan(COMBAT.maxStamina);
  await expect.poll(async () => (await vitals(page)).cooldown, { timeout: 30_000 }).toBe(0);
  const at = await player(page);
  return { dx: at.x - 6, dz: at.z };
}

test('the normal game sounds Mehdi moving, and nothing else', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  const audio: string[] = [];
  page.on('request', (r) => /assets\/audio\//.test(r.url()) && audio.push(r.url().split('/').pop()!));
  await enter(page);
  await page.waitForFunction(() => window.__audio);
  await page.evaluate(() => {
    const engine = window.__audio!;
    const play = engine.play;
    const played: string[] = [];
    Object.assign(window, { __played: played });
    engine.play = (id, options) => {
      played.push(id);
      return play(id, options);
    };
  });
  const played = () => page.evaluate(() => (window as unknown as { __played: string[] }).__played);
  const heard = async (id: RegExp) => expect.poll(async () => (await played()).some((p) => id.test(p)), { message: String(id) }).toBe(true);
  const forget = () => page.evaluate(() => void ((window as unknown as { __played: string[] }).__played.length = 0));

  // Open ground.
  await pose(page, -20, 4, EAST);
  await page.keyboard.down('KeyW');
  await heard(/^step\./);
  // Long enough at a run to be out of breath.
  await page.keyboard.down('ShiftLeft');
  for (let leg = 0; leg < 3; leg++) {
    await pose(page, -20, 4, EAST);
    await page.waitForTimeout(1800);
  }
  await expect.poll(() => page.evaluate(() => window.__audio!.stats().playing)).toContain('player.breath');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');

  await pose(page, -20, 4, EAST);
  await page.waitForTimeout(500);
  await forget();
  await page.keyboard.press('Space');
  await heard(/^player\.cloth$/);
  await heard(/^player\.land$/);

  await forget();
  await page.keyboard.down('KeyC');
  await heard(/^player\.cloth$/);
  await forget();
  await page.keyboard.up('KeyC');
  await heard(/^player\.cloth$/);

  await forget();
  await page.keyboard.press('KeyV');
  await heard(/^player\.cloth$/);

  // Everything else is still muted: it is never even downloaded. The one exception is the rain (the owner turned it
  // on on 17 December); wind, music and the other ambience stay silent.
  await standAt(page, 'flashlight');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(1000);
  expect(audio.length).toBeGreaterThan(0);
  expect(audio.filter((file) => !/^(step-(cobble|stone|wood|mud)|player-(land|cloth|breath)|amb-rain)\b/.test(file))).toEqual([]);
  // The rain is heard in the normal game, with no test switch.
  await expect.poll(() => page.evaluate(() => window.__audio!.stats().playing), { timeout: 30_000 }).toContain('amb.rain');
  const stats = await page.evaluate(() => window.__audio!.stats());
  expect(stats.failed).toEqual([]);
  expect(stats.playing.filter((id) => !/^(step|player)\./.test(id) && id !== 'amb.rain')).toEqual([]);
  expect(problems).toEqual([]);
});

test.describe('keyboard', () => {
  test('running tires, running dry stops the run, and rest brings it back', async ({ page }) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    await enter(page);
    await pose(page, -20, 4, EAST);
    await page.keyboard.down('ShiftLeft');
    // Standing with Shift held costs nothing.
    await page.waitForTimeout(800);
    expect((await vitals(page)).stamina).toBe(COMBAT.maxStamina);
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await vitals(page)).stamina).toBeLessThan(70);
    // Nearly spent, then spent.
    await page.evaluate(() => window.__vitals!.setState((s) => ({ v: { ...s.v, stamina: 2 } })));
    await expect.poll(async () => (await vitals(page)).exhausted).toBe(true);
    await expect(page.locator('.bar.stamina.spent')).toBeVisible();
    await pose(page, -20, 4, EAST);
    await page.waitForTimeout(400);
    const speed = await page.evaluate(async () => {
      const from = window.__game!.getState();
      const began = performance.now();
      await new Promise((r) => setTimeout(r, 600));
      await new Promise(requestAnimationFrame);
      const to = window.__game!.getState();
      return Math.hypot(to.x - from.x, to.z - from.z) / ((performance.now() - began) / 1000);
    });
    expect(speed, 'walking pace').toBeLessThan(4);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await expect.poll(async () => (await vitals(page)).stamina, { timeout: 60_000 }).toBe(COMBAT.maxStamina);
    expect(problems).toEqual([]);
  });

  test('V dodges two metres the way you steer, and not through walls, in the air or crouched', async ({ page }) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    await enter(page);
    const press = () => page.keyboard.press('KeyV');

    // Standing still: straight back, which is west when facing east.
    const back = await dodged(page, press);
    expect(back.dx).toBeCloseTo(-2, 0);
    expect(Math.abs(back.dz)).toBeLessThan(0.1);

    // Steering right, which is south when facing east.
    await page.keyboard.down('KeyD');
    await page.evaluate(() => window.__vitals!.getState().reset());
    // A quarter of a second on: walking alone would have covered less than a metre.
    const z = await page.evaluate(async (yaw) => {
      window.__game!.setPose(6, 0, yaw);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
      await new Promise((r) => setTimeout(r, 250));
      await new Promise(requestAnimationFrame);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' }));
      return window.__game!.getState().z;
    }, EAST);
    expect(z).toBeGreaterThan(1.8);
    await page.keyboard.up('KeyD');

    // Repeatedly into the back of a closed house: stopped by it.
    await page.evaluate(() => window.__vitals!.getState().reset());
    await pose(page, 1, 15, Math.PI);
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('KeyV');
      await page.waitForTimeout(700);
    }
    await page.keyboard.up('KeyW');
    const after = await player(page);
    expect(after.overlap).toBeLessThan(0.12);
    // The house stands from z = 18 to z = 26.
    expect(after.z).toBeLessThan(18);
    expect(after.z).toBeGreaterThan(16);

    // No dodge in the air or crouched: no stamina is taken.
    for (const [key, hold] of [['Space', 'down'], ['KeyC', 'down']] as const) {
      await page.evaluate(() => window.__vitals!.getState().reset());
      await pose(page, 6, 0, EAST);
      await page.waitForTimeout(600);
      await page.keyboard[hold](key);
      await page.waitForTimeout(120);
      await press();
      await page.waitForTimeout(150);
      expect((await vitals(page)).stamina, key).toBe(COMBAT.maxStamina);
      await page.keyboard.up(key);
      await expect.poll(async () => (await player(page)).y).toBe(0);
    }
    expect(problems).toEqual([]);
  });

  test('blows hurt, a dodge avoids one and scores, and a bandage from a shelf heals', async ({ page }, info) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    await enter(page);
    await expect(page.getByRole('meter', { name: 'Health' })).toHaveAttribute('aria-valuenow', '100');

    await standAt(page, 'supplies-house-a');
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await story(page)).supplies).toEqual(['supplies-house-a']);
    await expect(page.locator('.kits')).toContainText('Bandages 1');
    await expect(page.locator('.score')).toContainText(`Score ${POINTS.supply}`);
    await page.keyboard.press('KeyH');
    expect((await story(page)).healsUsed, 'not used at full health').toBe(0);

    expect(await strike(page, 60)).toBe('hit');
    await expect(page.getByRole('meter', { name: 'Health' })).toHaveAttribute('aria-valuenow', '40');
    await expect(page.locator('.hit-flash')).toBeAttached();
    await shot(page, info, 'hurt');
    await page.keyboard.press('KeyH');
    await expect(page.getByRole('meter', { name: 'Health' })).toHaveAttribute('aria-valuenow', String(40 + COMBAT.healAmount));
    await expect(page.locator('.kits')).toContainText('Bandages 0');

    // The blow lands a couple of frames into the dodge.
    await page.waitForTimeout(1500);
    await pose(page, 6, 0, EAST);
    const blow = await page.evaluate(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const result = window.__strike!(50, 'timed');
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' }));
      return result;
    });
    expect(blow).toBe('dodged');
    expect((await vitals(page)).health).toBe(40 + COMBAT.healAmount);
    await expect(page.locator('.score')).toContainText(`Score ${POINTS.supply + POINTS.dodge}`);
    expect(problems).toEqual([]);
  });

  test('losing all health ends the run, and Retry starts World 1 again', async ({ page }, info) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    await enter(page);
    await standAt(page, 'flashlight');
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await story(page)).items).toEqual(['flashlight']);

    await pose(page, 6, 0, EAST);
    expect(await strike(page, COMBAT.maxHealth)).toBe('killed');
    await expect(page.getByRole('heading', { name: 'YOU FELL' })).toBeVisible();
    const summary = page.locator('.summary');
    for (const label of ['Score', 'Survived', 'Watcher driven off', 'Objectives completed', 'Best score']) {
      await expect(summary).toContainText(label);
    }
    await page.waitForTimeout(1800);
    await shot(page, info, 'fallen');
    // Nothing moves or gets hurt behind the screen.
    expect(await strike(page, 10)).toBe('ignored');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyW');
    // The run is over: it cannot be continued.
    expect(await page.evaluate(() => localStorage.getItem('mehdi.level01'))).toBeNull();

    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    await expect.poll(async () => (await story(page)).items).toEqual([]);
    expect((await vitals(page)).health).toBe(COMBAT.maxHealth);
    await expect(page.locator('.score')).toContainText('Score 0');
    expect(await page.evaluate(() => window.__story!.getState().left)).toBe(600);

    // Leaving after a Game Over offers no Continue.
    await strike(page, COMBAT.maxHealth);
    await expect(page.getByRole('heading', { name: 'YOU FELL' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('?practice throws warned blows; the normal game never does', async ({ page }, info) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    await enter(page, { url: '/?debug&practice' });
    await expect(page.locator('.practice')).toContainText('Incoming', { timeout: 60_000 });
    await shot(page, info, 'practice');
    await expect.poll(async () => (await vitals(page)).health, { timeout: 60_000 }).toBeLessThan(COMBAT.maxHealth);
    expect(problems).toEqual([]);

    await enter(page);
    await expect(page.locator('.practice')).toHaveCount(0);
    await page.waitForTimeout(7000);
    expect((await vitals(page)).health).toBe(COMBAT.maxHealth);
  });
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  const label = `${viewport.width}x${viewport.height}`;
  test.describe(`touch ${label} (emulated)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('Dodge and Heal work and nothing on screen overlaps', async ({ page }, info) => {
      test.setTimeout(300_000);
      const problems = watch(page);
      await enter(page, { touch: true });
      const button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

      for (const id of ['supplies-garage', 'fuse', 'flashlight'] as const) {
        await standAt(page, id);
        await button('Use').tap();
        await handsFree(page);
      }
      await expect.poll(async () => (await story(page)).items).toContain('flashlight');
      await expect(button(/^Heal/)).toHaveCount(0);
      await strike(page, 60);
      await expect(button('Heal 1')).toBeVisible();

      // Every button and every block of text on screen, with all of them showing.
      await standAt(page, 'radio');
      await expect(button('Use')).toBeVisible();
      const boxes = await page
        .locator('.touch-button, .vitals, .objective, .prompt, .notice, .subtitle')
        .evaluateAll((all) => all.map((e) => ({ name: e.className || e.textContent!, ...e.getBoundingClientRect().toJSON() })));
      for (const [i, a] of boxes.entries()) {
        expect(a.left >= 0 && a.top >= 0 && a.right <= viewport.width && a.bottom <= viewport.height, `${a.name} on screen`).toBe(true);
        for (const b of boxes.slice(i + 1)) {
          const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
          expect(apart, `${a.name} over ${b.name}`).toBe(true);
        }
      }
      await shot(page, info, `touch-hurt-${label}`);

      const back = await dodged(page, () => button('Dodge').tap());
      expect(back.dx).toBeCloseTo(-2, 0);
      await button('Heal 1').tap();
      await expect.poll(async () => (await vitals(page)).health).toBe(40 + COMBAT.healAmount);
      await expect(button(/^Heal/)).toHaveCount(0);

      await strike(page, 100);
      await expect(page.getByRole('heading', { name: 'YOU FELL' })).toBeVisible();
      await shot(page, info, `touch-fallen-${label}`);
      await button('Retry').tap();
      await button('Tap to begin').tap();
      await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
      await button('Skip').tap();
      await expect(button('Dodge')).toBeVisible();
      expect((await vitals(page)).health).toBe(COMBAT.maxHealth);
      expect(problems).toEqual([]);
    });
  });
}
