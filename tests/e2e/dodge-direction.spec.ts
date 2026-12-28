/**
 * Dodge direction against the Watcher, in the production build: a dodge with no steering goes straight back, except that it
 * goes away from a Watcher it would otherwise run into. A steered dodge goes where it is steered. Keyboard, and emulated
 * touch at both phone sizes (a real phone has not been tried). The strike is the real one: it starts a warning of 0.8 s
 * and the test dodges inside it.
 */
import { expect, test, type Page } from '@playwright/test';
import { COMBAT } from '../../src/core/combat/config';
import { targetVelocity } from '../../src/player/movement';

const EAST = -Math.PI / 2;
/** Open ground (the same spot the survival tests use), the player facing east: straight back is west. */
const START = { x: -20, z: 4 };
const GAP = 1.2;

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const vitals = (page: Page) => page.evaluate(() => window.__vitals!.getState().v);
const player = (page: Page) => page.evaluate(() => window.__game!.getState());
const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());

async function enter(page: Page, touch: boolean) {
  await page.goto('/?debug');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__watcher, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  // Two components found: it hunts.
  await page.evaluate(() =>
    window.__story!.setState((s) => ({ story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], radioHeard: true, flashlightOn: true } })),
  );
}

/**
 * The Watcher `GAP` metres from the player, `side` radians round from straight back (0 behind, PI ahead, +-PI/2 beside),
 * waiting for its strike to begin. Returns the player where they stand then.
 */
async function strikeBegins(page: Page, side: number) {
  await page.evaluate(
    ([start, gap, side]) => {
      window.__vitals!.setState((s) => ({ v: { ...s.v, health: 100, stamina: 100, exhausted: false, rest: 0, evade: 0, cooldown: 0, safe: 0 } }));
      // Facing east (+X): straight back is -X. `side` turns from there.
      const wx = start.x - Math.cos(side) * gap;
      const wz = start.z + Math.sin(side) * gap;
      window.__game!.setPose(start.x, start.z, -Math.PI / 2, 0);
      window.__watcher!.place(wx, wz, Math.atan2(-(start.x - wx), -(start.z - wz)));
    },
    [START, GAP, side] as const,
  );
  await page.waitForFunction(() => window.__watcher!.get().state === 'attack', null, { polling: 'raf', timeout: 15_000 });
  const w = await watcher(page);
  const p = await player(page);
  expect(Math.hypot(w.x - p.x, w.z - p.z), 'it stands within strike range').toBeLessThanOrEqual(1.3 + 0.05);
  return { player: p, watcher: w, at: Date.now() };
}

/** Where the player went from `from` once the dodge had run, as a unit vector and a length. */
async function moved(page: Page, from: { x: number; z: number }) {
  await expect.poll(async () => (await vitals(page)).stamina, { timeout: 3000 }).toBeLessThan(COMBAT.maxStamina);
  await page.waitForTimeout(450);
  const to = await player(page);
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  return { length, x: dx / length, z: dz / length };
}

const away = (from: { x: number; z: number }, w: { x: number; z: number }) => {
  const dx = from.x - w.x;
  const dz = from.z - w.z;
  const length = Math.hypot(dx, dz);
  return { x: dx / length, z: dz / length };
};

/** A dodge with nothing held keeps cost, distance and the Watcher's reach as they were, and the blow misses. */
async function expectDodged(page: Page, begin: { player: { x: number; z: number }; at: number }, wantedDirection: { x: number; z: number }) {
  const before = begin.player;
  const m = await moved(page, before);
  expect(m.length).toBeGreaterThan(1.7);
  expect(m.length).toBeLessThan(2.2);
  expect(m.x * wantedDirection.x + m.z * wantedDirection.z, 'the way it went').toBeGreaterThan(0.98);
  // Cost: 25, with at most a moment of regeneration.
  const v = await vitals(page);
  expect(v.stamina).toBeLessThanOrEqual(COMBAT.maxStamina - COMBAT.dodgeCost + 3);
  expect(v.stamina).toBeGreaterThanOrEqual(COMBAT.maxStamina - COMBAT.dodgeCost);
  // Let the warning run out: the blow lands 0.8 s in, at where the player had been. The next one is 2.0 s after that.
  await page.waitForTimeout(Math.max(0, 1250 - (Date.now() - begin.at)));
  expect(Date.now() - begin.at, 'checked before its second strike').toBeLessThan(2500);
  expect((await vitals(page)).health, 'no damage').toBe(COMBAT.maxHealth);
}

test.describe('keyboard', () => {
  // The plain V press, no direction held, in the middle of the warning.
  const cases = [
    { name: 'in front', side: Math.PI },
    { name: 'behind', side: 0 },
    // Facing east, +Z is on the right.
    { name: 'beside, on the right', side: Math.PI / 2 },
    { name: 'beside, on the left', side: -Math.PI / 2 },
  ];
  for (const c of cases) {
    test(`plain V with the Watcher ${c.name}: out of its reach, no damage${c.name === 'behind' ? ', away from it' : ', straight back'}`, async ({ page }) => {
      const problems = watch(page);
      await enter(page, false);
      const begin = await strikeBegins(page, c.side);
      await page.waitForTimeout(250);
      await page.keyboard.press('KeyV');
      await expectDodged(page, begin, c.name === 'behind' ? away(begin.player, begin.watcher) : { x: -1, z: 0 });
      expect(problems).toEqual([]);
    });
  }

  test('plain V with the Watcher behind and off to one side goes straight away from it, and not straight back', async ({ page }) => {
    await enter(page, false);
    for (const side of [Math.PI / 6, -Math.PI / 6]) {
      const begin = await strikeBegins(page, side);
      await page.waitForTimeout(250);
      await page.keyboard.press('KeyV');
      const want = away(begin.player, begin.watcher);
      // Straight back (-X, towards it) would have left it within reach; away goes the other way, forwards.
      expect(want.x, 'away is forwards, not back').toBeGreaterThan(0.8);
      await expectDodged(page, begin, want);
    }
  });

  test('a steered dodge goes where it is steered, with the Watcher behind', async ({ page }) => {
    await enter(page, false);
    // Left and right with the Watcher directly behind: each goes the way held, not away from it (which is forwards).
    for (const [key, right, forward] of [['KeyA', -1, 0], ['KeyD', 1, 0]] as const) {
      const begin = await strikeBegins(page, 0);
      await page.keyboard.down(key);
      await page.waitForTimeout(150);
      const from = await player(page);
      await page.keyboard.press('KeyV');
      const held = targetVelocity(right, forward, EAST, 1);
      const m = await moved(page, from);
      await page.keyboard.up(key);
      // The held key walks too, a little: the dodge dominates, and it goes the way held.
      expect(m.x * held.x + m.z * held.z, key).toBeGreaterThan(0.97);
      expect(m.length, key).toBeGreaterThan(1.9);
      // Let the strike go by before the next case.
      await page.waitForTimeout(Math.max(0, 1250 - (Date.now() - begin.at)));
      expect((await vitals(page)).health, `${key}: no damage`).toBe(COMBAT.maxHealth);
    }
  });

  test('with no Watcher about, plain V is straight back exactly as before', async ({ page }) => {
    await enter(page, false);
    await page.evaluate(([x, z]) => window.__game!.setPose(x, z, -Math.PI / 2, 0), [START.x, START.z] as const);
    await page.waitForTimeout(300);
    const from = await player(page);
    await page.keyboard.press('KeyV');
    const m = await moved(page, from);
    expect(m.x).toBeLessThan(-0.99);
    expect(m.length).toBeGreaterThan(1.9);
    expect(m.length).toBeLessThan(2.1);
  });
});

for (const { label, viewport } of [
  { label: '844x390', viewport: { width: 844, height: 390 } },
  { label: '667x375', viewport: { width: 667, height: 375 } },
]) {
  test.describe(`touch ${label} (emulated)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the Dodge button with the Watcher behind goes away from it; in front it goes back', async ({ page }) => {
      const problems = watch(page);
      await enter(page, true);
      for (const [side, name] of [[0, 'behind'], [Math.PI, 'in front']] as const) {
        const begin = await strikeBegins(page, side);
        await page.waitForTimeout(250);
        await button(page, 'Dodge').tap();
        await expectDodged(page, begin, name === 'behind' ? away(begin.player, begin.watcher) : { x: -1, z: 0 });
      }
      expect(problems).toEqual([]);
    });
  });
}
