/**
 * The event director and the seven atmosphere events built on it. The rules
 * that choose events are tested in Node (tests/unit/director.test.ts); here each
 * event is started by the debug hook and its effect is read in the real scene.
 * The shots are for a person to judge the atmosphere. Nothing here is a manual playtest.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
// Not imported from the game: its modules read JSON the test runner cannot load.
/** The middle of House C's street-side wall, and a point a step and a half outside the church door. */
const HOUSE_C_FRONT = { x: -15, z: 7.5 };
const CHURCH_DOOR_OUTSIDE = { x: 9.31, z: -7.57 };

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });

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

/**
 * Stands the player at `from` looking at `at`, and checks it stuck: the game puts the player back at
 * the spawn once, on the first frame after the opening, which can come after a slow first call.
 */
async function look(page: Page, from: [number, number], at: [number, number], pitch = 0) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const held = await page.evaluate(
      async ({ from, at, pitch }) => {
        window.__game!.setPose(from[0], from[1], Math.atan2(-(at[0] - from[0]), -(at[1] - from[1])), pitch);
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
        const p = window.__game!.getState();
        return Math.hypot(p.x - from[0], p.z - from[1]) < 0.3;
      },
      { from, at, pitch },
    );
    if (held) return;
  }
  throw new Error(`Could not stand at ${from}`);
}

const director = (page: Page) => page.evaluate(() => window.__director!.state());
const effects = (page: Page) => page.evaluate(() => window.__director!.effects());
const force = (page: Page, id: string) => page.evaluate((id) => window.__director!.force(id as never), id);
const frames = (page: Page, n: number) => page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);

/** Reads `pick(effects)` for a while and returns the smallest and largest value seen. */
async function range(page: Page, pick: (e: ReturnType<NonNullable<Window['__director']>['effects']>) => number, ms: number) {
  return page.evaluate(
    async ({ src, ms }) => {
      const read = new Function('e', `return (${src})(e)`) as (e: unknown) => number;
      const end = performance.now() + ms;
      let [lo, hi] = [Infinity, -Infinity];
      while (performance.now() < end) {
        const v = read(window.__director!.effects());
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
        await new Promise(requestAnimationFrame);
      }
      return { lo, hi };
    },
    { src: pick.toString(), ms },
  );
}

test.describe('the director', () => {
  test('starts with nothing happening, a seed, and every approved event listed', async ({ page }) => {
    const problems = watch(page);
    await enter(page);
    const s = await director(page);
    expect(s.active).toEqual([]);
    expect(s.counts).toEqual({});
    expect(s.seed).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__director!.ids)).toHaveLength(7);
    expect(problems).toEqual([]);
  });

  test('A1: a lamp stutters, then steadies, and the same lamp does not do it twice', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await look(page, [-21, -1.5], [-25, -1.5]);
    await frames(page, 4);
    expect(await force(page, 'lamp-stutter')).toBe(true);
    const seen = await range(page, (e) => e.lamps['0'] ?? 1, 2200);
    expect(seen.lo).toBeLessThan(0.1);
    expect(seen.hi).toBe(1);
    await expect.poll(async () => (await director(page)).active, { timeout: 6000 }).toEqual([]);
    expect(Object.keys(await effects(page).then((e) => e.lamps))).toEqual([]);
    expect((await director(page)).lampsUsed).toEqual([0]);
    await shot(page, info, 'a1-lamp-steady');
    expect(problems).toEqual([]);
  });

  test('A1: a lamp in a dip is drawn darker than the same lamp steady', async ({ page }, info) => {
    await enter(page);
    await look(page, [-21, -1.5], [-25, -1.5]);
    await frames(page, 6);
    await shot(page, info, 'a1-before');
    await force(page, 'lamp-stutter');
    // The out phase of the pattern is 1.1 to 1.9 s in.
    await page.waitForTimeout(1300);
    expect((await effects(page)).lamps['0']).toBeLessThan(0.1);
    await shot(page, info, 'a1-lamp-out');
  });

  test('A2: the church door shudders three times, silently, and is still again', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    const at: [number, number] = [CHURCH_DOOR_OUTSIDE.x, CHURCH_DOOR_OUTSIDE.z];
    await look(page, [at[0] - 1.2, at[1] + 1.6], [10.3, -8.7]);
    await frames(page, 4);
    await force(page, 'church-knock');
    const seen = await range(page, (e) => Math.abs(e.door), 4800);
    expect(seen.hi).toBeGreaterThan(0.01);
    expect(seen.hi).toBeLessThanOrEqual(0.06);
    expect((await effects(page)).door).toBeCloseTo(0, 3);
    await shot(page, info, 'a2-church-door');
    expect(problems).toEqual([]);
  });

  test('A3: a chair is drawn back and the radio turned; the changes are kept in the save', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    // In House A, looking at the table, before anything has changed.
    await look(page, [-9.6, -13.2], [-12.2, -15.6], -0.2);
    await frames(page, 6);
    await shot(page, info, 'a3-house-a-before');
    await force(page, 'room-remembers');
    await expect.poll(async () => (await director(page)).changes).toEqual([{ house: 'house-a', kind: 'chair' }]);
    await frames(page, 6);
    await shot(page, info, 'a3-house-a-chair');
    await expect.poll(async () => (await director(page)).active, { timeout: 4000 }).toEqual([]);
    await page.evaluate(() => window.__director!.quiet());
    await force(page, 'room-remembers');
    await expect.poll(async () => (await director(page)).changes.length).toBe(2);
    // Forcing skips "not the same house twice running", so the second change is House A's radio.
    expect((await director(page)).changes[1]).toEqual({ house: 'house-a', kind: 'radio' });
    await look(page, [-9.6, -13.2], [-12.4, -13.8], -0.3);
    await frames(page, 8);
    await shot(page, info, 'a3-house-a-radio-turned');
    expect(problems).toEqual([]);
  });

  test('B1: false footsteps are placed behind the player, on the approved step recordings, and stop when he turns', async ({ page }) => {
    const problems = watch(page);
    await enter(page);
    await page.evaluate(() => {
      const w = window as unknown as { __plays: { id: string; x: number; z: number }[] };
      w.__plays = [];
      const engine = window.__audio!;
      const play = engine.play.bind(engine);
      engine.play = (id, options) => {
        if (id.startsWith('behind.')) w.__plays.push({ id, x: options?.position?.x ?? NaN, z: options?.position?.z ?? NaN });
        return play(id, options);
      };
    });
    // Walk west along the main street, from the gate side to the fountain.
    await look(page, [-6, 6], [-26, 6]);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(2500);
    expect(await force(page, 'footsteps-behind')).toBe(true);
    await page.waitForTimeout(6000);
    await page.keyboard.up('KeyW');
    const plays = await page.evaluate(() => (window as unknown as { __plays: { id: string; x: number; z: number }[] }).__plays);
    expect(plays.length).toBeGreaterThanOrEqual(2);
    expect(plays.every((p) => /^behind\.(cobble|stone|wood|mud)$/.test(p.id))).toBe(true);
    const me = await page.evaluate(() => window.__game!.getState());
    // Walking west, so behind is further east than where he is now.
    expect(plays.every((p) => p.x > me.x)).toBe(true);
    // Turning round to face it ends it.
    await look(page, [me.x, me.z], [me.x + 20, me.z]);
    await expect.poll(async () => (await director(page)).active, { timeout: 4000 }).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('B4: a window of House C glows warm for a few seconds, then is dark again', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    const from: [number, number] = [HOUSE_C_FRONT.x + 2, HOUSE_C_FRONT.z - 16];
    await look(page, from, [HOUSE_C_FRONT.x, HOUSE_C_FRONT.z], 0.03);
    await frames(page, 6);
    await shot(page, info, 'b4-dark');
    await force(page, 'lit-window');
    await page.waitForTimeout(2200);
    expect((await effects(page)).window).toBeGreaterThan(0.5);
    await shot(page, info, 'b4-lit');
    await expect.poll(async () => (await effects(page)).window, { timeout: 6000 }).toBe(0);
    await shot(page, info, 'b4-dark-again');
    expect(problems).toEqual([]);
  });

  test('E1: the torch flickers, goes dark although switched on, then comes back', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await page.evaluate(() => window.__story!.setState((s) => ({ story: { ...s.story, items: ['flashlight'], flashlightOn: true } })));
    await look(page, [-3, -9], [8, -9]);
    await frames(page, 6);
    await shot(page, info, 'e1-torch-on');
    await force(page, 'torch-stutter');
    await page.waitForTimeout(3500);
    expect((await effects(page)).torch).toBe(0);
    expect(await page.evaluate(() => window.__story!.getState().story.flashlightOn)).toBe(true);
    await shot(page, info, 'e1-torch-dead');
    await expect.poll(async () => (await effects(page)).torch, { timeout: 9000 }).toBe(1);
    expect(problems).toEqual([]);
  });

  test('E4: the mist thickens round the fountain and thins again', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await look(page, [5, 5], [0, 0]);
    await frames(page, 4);
    const density = () => page.evaluate(() => (window.__three!().scene.fog as unknown as { density: number }).density);
    const normal = await density();
    await shot(page, info, 'e4-clear');
    await force(page, 'mist-comes-in');
    await page.waitForTimeout(6500);
    expect(await density()).toBeGreaterThan(normal * 1.8);
    await shot(page, info, 'e4-mist');
    await expect.poll(density, { timeout: 40_000 }).toBeCloseTo(normal, 3);
    expect(problems).toEqual([]);
  });

  test('what has happened survives Continue, and the same lamp does not stutter again', async ({ page }) => {
    await enter(page);
    await look(page, [-21, -1.5], [-25, -1.5]);
    await frames(page, 4);
    await force(page, 'lamp-stutter');
    await expect.poll(async () => (await director(page)).active, { timeout: 6000 }).toEqual([]);
    await force(page, 'room-remembers');
    await expect.poll(async () => (await director(page)).changes.length).toBe(1);
    await page.evaluate(() => window.__story!.getState().checkpoint());
    const before = await director(page);
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    const after = await director(page);
    expect(after.seed).toBe(before.seed);
    expect(after.counts).toEqual(before.counts);
    expect(after.lampsUsed).toEqual([0]);
    expect(after.changes).toEqual(before.changes);
  });

  test('a new game starts a new village: nothing remembered', async ({ page }) => {
    await enter(page);
    await force(page, 'room-remembers');
    await expect.poll(async () => (await director(page)).changes.length).toBe(1);
    const first = (await director(page)).seed;
    await page.evaluate(() => window.__story!.getState().newGame());
    const s = await director(page);
    expect(s.changes).toEqual([]);
    expect(s.counts).toEqual({});
    expect(s.seed).not.toBe(first);
  });

  test('a damaged director in the save is refused, and the game still opens', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => window.__story!.getState().checkpoint());
    // Leaving the game pauses it, which saves again: so edit the save on the title screen.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    const hadDirector = await page.evaluate(() => {
      const save = JSON.parse(localStorage.getItem('mehdi.level01')!);
      const had = !!save.director;
      save.director.counts = { 'lamp-stutter': 40 };
      localStorage.setItem('mehdi.level01', JSON.stringify(save));
      return had;
    });
    expect(hadDirector).toBe(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'New Game' })).toBeVisible();
  });
});

for (const [label, viewport] of [
  ['phone landscape 844x390', { width: 844, height: 390 }],
  ['small phone 667x375', { width: 667, height: 375 }],
] as const) {
  test.describe(`touch, ${label} (emulated, not a real phone)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test('every event can run with the touch interface up, and nothing breaks', async ({ page }, info) => {
      test.setTimeout(150_000);
      const problems = watch(page);
      await enter(page, true);
      await page.evaluate(() => window.__story!.setState((s) => ({ story: { ...s.story, items: ['flashlight'], flashlightOn: true } })));
      await look(page, [-21, -1.5], [-25, -1.5]);
      await frames(page, 4);
      for (const id of ['lamp-stutter', 'church-knock', 'lit-window', 'torch-stutter', 'room-remembers']) {
        await page.evaluate(() => window.__director!.quiet());
        await force(page, id);
        await page.waitForTimeout(1500);
        await expect(page.locator('.vitals, .hud').first()).toBeVisible();
      }
      await shot(page, info, `touch-${viewport.width}`);
      await expect(page.locator('.prompt, .objective').first()).toBeVisible();
      expect(problems).toEqual([]);
    });
  });
}
