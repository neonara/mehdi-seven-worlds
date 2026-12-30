/**
 * World 2, the greybox (movement, tide and map checks; the Step A story chain is in harbour-step-a.spec.ts): the greybox can be entered from World select once World 1 is finished, walked down the cliff road,
 * read on the map, flooded by the tide and climbed to the lamp room; World 1's saves are never touched, and World 1
 * still starts afterwards. Screenshots are for the review.
 */
import { expect, test, type Page } from '@playwright/test';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(`failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}

const state = (page: Page) => page.evaluate(() => window.__game!.getState());

/** World 1 finished, and a World 1 clock to prove nothing in World 2 writes it. */
async function finishedWorld1(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('mehdi.worlds', '[1]');
    localStorage.setItem('mehdi.level01.clock', '123');
  });
}

async function enterHarbour(page: Page, button: string) {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  const world2 = page.locator('.worlds li').nth(1);
  await expect(world2).toContainText('The Drowned Lighthouse');
  await world2.getByRole('button').click();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('heading', { name: 'The Drowned Lighthouse' })).toBeVisible();
  await page.getByRole('button', { name: button }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
}

test.describe('World 2 greybox, desktop', () => {
  test('walk down from the gate, read the tide and the map, flood the causeway, climb to the lamp room', async ({ page }, info) => {
    test.setTimeout(240_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');

    // On the cliff top, eyes 1.65 m above 6 m of ground; the World 1 HUD is not there.
    const start = await state(page);
    expect(start.ground).toBe(6);
    expect(start.eye).toBeCloseTo(6 + 1.65, 1);
    await expect(page.locator('.objective')).toHaveText('Follow the cliff road to the harbour.');
    await expect(page.locator('.tide')).toContainText('Low tide');
    await expect(page.getByText(/step a|being built/i)).toHaveCount(0);
    await page.mouse.move(640, 360);
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath('01-gate.png') });

    // Down the cliff road: walking forward takes the ground down with it.
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await state(page)).z, { timeout: 60_000 }).toBeLessThan(24);
    await page.keyboard.up('KeyW');
    expect((await state(page)).ground).toBeCloseTo(1.2, 1);
    await page.screenshot({ path: info.outputPath('02-harbour-street.png') });

    await page.keyboard.press('KeyM');
    await expect(page.locator('.harbour-map')).toBeVisible();
    await expect(page.locator('.harbour-map')).toContainText('Low tide');
    await page.screenshot({ path: info.outputPath('03-map-low.png') });
    await page.keyboard.press('KeyM');

    // On the causeway at low tide: dry. At high tide: deep, the warning shows, and the current moves the player.
    await page.evaluate(() => window.__harbour!.place(-1, -30, 0, 0.5));
    await page.waitForTimeout(400);
    await expect(page.getByText("Mehdi can't swim. Let the current carry you.")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('04-causeway-low.png') });
    await page.evaluate(() => {
      window.__harbour!.clock.played = 100 + 50 + 30;
    });
    await expect(page.getByText("Mehdi can't swim. Let the current carry you.")).toBeVisible();
    await expect(page.locator('.tide')).toContainText('High tide');
    const swept = await state(page);
    await expect.poll(async () => Math.hypot((await state(page)).x - swept.x, (await state(page)).z - swept.z)).toBeGreaterThan(0.5);
    await page.screenshot({ path: info.outputPath('05-causeway-high.png') });
    await page.keyboard.press('KeyM');
    await expect(page.locator('.harbour-map')).toContainText('High tide');
    await page.screenshot({ path: info.outputPath('06-map-high.png') });
    await page.keyboard.press('KeyM');

    // The tower: the foot of the stair, then the lamp room twelve metres up.
    await page.evaluate(() => {
      window.__harbour!.clock.played = 10;
      window.__harbour!.place(0, -80, 0, 1.6);
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath('07-island-tower.png') });
    await page.evaluate(() => window.__harbour!.place(1.2, -94.4, 2.2, 1.6));
    await page.waitForTimeout(500);
    expect((await state(page)).ground).toBeCloseTo(1.5, 1);
    await page.screenshot({ path: info.outputPath('08-stair-foot.png') });
    await page.evaluate(() => window.__harbour!.place(1.6, -95.2, 2.6, 13));
    await page.waitForTimeout(500);
    const top = await state(page);
    expect(top.ground).toBeCloseTo(12, 1);
    // Standing in the lamp room, it stays there: nothing gives way under the feet.
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyW');
    expect((await state(page)).ground).toBeCloseTo(12, 1);
    await page.screenshot({ path: info.outputPath('09-lamp-room.png') });

    // Pausing in World 2 writes nothing of World 1's.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await expect(page.getByText('M map')).toBeVisible();
    expect(await page.evaluate(() => [localStorage.getItem('mehdi.level01'), localStorage.getItem('mehdi.level01.clock')])).toEqual([null, '123']);

    // Restart puts the player back at the gate.
    await page.getByRole('button', { name: 'Restart level' }).click();
    await page.getByRole('button', { name: 'Lose progress?' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect((await state(page)).ground).toBe(6);

    // And World 1 still starts as before, with its own HUD on flat ground.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.getByRole('heading', { name: 'Forgotten Village' })).toBeVisible();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !window.__harbour);
    await page.keyboard.press('Space');
    await expect(page.locator('.objective')).toBeVisible();
    expect((await state(page)).ground).toBe(0);
    await expect(page.locator('.tide')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 greybox, dodge', () => {
  test('a dodge covers its full distance on dry ground and only a stroke of it in deep water', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await page.mouse.move(640, 360);
    const at = () => page.evaluate(() => { const b = window.__game!.getState(); return { x: b.x, z: b.z }; });
    /** Places the player, waits, optionally dodges, and returns how far they moved in half a second. */
    const moved = async (x: number, z: number, played: number, dodge: boolean) => {
      await page.evaluate(([px, pz, t]) => { window.__harbour!.clock.played = t; window.__harbour!.place(px, pz, 0); }, [x, z, played]);
      await page.waitForTimeout(400);
      const before = await at();
      if (dodge) await page.keyboard.press('KeyV');
      await page.waitForTimeout(500);
      const after = await at();
      return { x: after.x - before.x, z: after.z - before.z };
    };
    // Dry: the street at low tide, straight back from where they face.
    const dry = await moved(0, 12, 10, true);
    const full = Math.hypot(dry.x, dry.z);
    expect(full).toBeGreaterThan(1.2);
    // Deep: open sea at high tide. The current moves them either way, so compare with standing still there.
    const still = await moved(25, -40, 160, false);
    const dodged = await moved(25, -40, 160, true);
    const extra = Math.hypot(dodged.x - still.x, dodged.z - still.z);
    // About a third of it (the deep-water pace), certainly not the whole.
    expect(extra).toBeGreaterThan(0.1);
    expect(extra).toBeLessThan(full * 0.6);
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 greybox, touch 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('shows only the controls World 2 has: move, look, run, jump, dodge, crouch, map, pause', async ({ page }, info) => {
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Tap to begin');
    for (const name of ['Run', 'Jump', 'Dodge', 'Crouch', 'Map', 'Pause']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    }
    for (const name of ['Use', 'Light', 'Journal', 'Strike', 'Heavy']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await page.screenshot({ path: info.outputPath('touch-gate.png') });
    await page.getByRole('button', { name: 'Map', exact: true }).tap();
    await expect(page.locator('.harbour-map')).toBeVisible();
    await page.screenshot({ path: info.outputPath('touch-map.png') });
    expect(problems).toEqual([]);
  });
});

/** Records every one-shot sound the game asks for, in window.__played. */
async function record(page: Page) {
  await page.evaluate(() => {
    const engine = window.__audio!;
    const log: string[] = [];
    (window as unknown as { __played: string[] }).__played = log;
    const play = engine.play.bind(engine);
    engine.play = ((id: string, o?: unknown) => (log.push(id), play(id, o as never))) as typeof engine.play;
  });
}

const played = (page: Page) => page.evaluate(() => (window as unknown as { __played: string[] }).__played);

test.describe('World 2 movement sounds', () => {
  test('walking down the road asks for the approved step sounds, and only those', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await record(page);
    await page.mouse.move(640, 360);
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await state(page)).z, { timeout: 60_000 }).toBeLessThan(20);
    await page.keyboard.up('KeyW');
    const played = await page.evaluate(() => (window as unknown as { __played: string[] }).__played);
    expect(played.length).toBeGreaterThan(5);
    expect(new Set(played)).toEqual(new Set(['step.cobble']));
    // Movement (20 files) and the reused World 1 recordings (wind, 4 creaks, drip, 2 pickups, 2 journal, 3 hurt, 2 death) the Choir's 3 notes, the Undertow's 13 the harbour's own 19 and the pipe's 6 loaded, nothing else.
    const stats = await page.evaluate(() => window.__audio!.stats());
    expect(stats.failed).toEqual([]);
    expect(stats.loaded).toBe(76);
    expect(Object.values(stats.loops)).toContain('amb.wind');
    // Standing still adds nothing.
    const n = played.length;
    await page.waitForTimeout(1200);
    expect((await page.evaluate(() => (window as unknown as { __played: string[] }).__played)).length).toBe(n);
    expect(problems).toEqual([]);
  });

  test('jumping, landing, crouching and dodging are heard; a long sprint brings breathing; a splash is not a thud', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await record(page);
    await page.mouse.move(640, 360);
    await page.waitForTimeout(300);

    await page.keyboard.press('Space');
    await expect.poll(() => played(page)).toEqual(['player.cloth', 'player.land']);
    await page.keyboard.down('KeyC');
    await expect.poll(async () => (await state(page)).crouch).toBeGreaterThan(0.99);
    await page.keyboard.up('KeyC');
    await expect.poll(async () => (await state(page)).crouch).toBeLessThan(0.01);
    expect(await played(page)).toEqual(['player.cloth', 'player.land', 'player.cloth', 'player.cloth']);
    await page.keyboard.press('KeyV');
    await expect.poll(async () => (await played(page)).filter((id) => id === 'player.cloth').length).toBe(4);

    // Out of breath after a few seconds' sprint, and it settles at rest.
    const breathing = () => page.evaluate(() => window.__audio!.stats().loops.breath ?? null);
    expect(await breathing()).toBeNull();
    await page.evaluate(() => window.__harbour!.place(0, 40, 0, 6.3));
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await expect.poll(breathing, { timeout: 15_000 }).toBe('player.breath');
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await expect.poll(breathing, { timeout: 15_000 }).toBeNull();

    // Deep water: the jump rustles, coming down does not thud, and no foot falls.
    await page.evaluate(() => window.__harbour!.place(25, -40, 0, 0.5));
    await page.waitForTimeout(500);
    const before = (await played(page)).length;
    await page.keyboard.press('Space');
    await page.waitForTimeout(1500);
    // The timbers creak when they like: only what Mehdi does is asked about here.
    expect((await played(page)).slice(before).filter((id) => id !== 'amb.creak')).toEqual(['player.cloth']);
    expect(problems).toEqual([]);
  });

  test('taking, reading, going under and drowning are heard; drips in the cannery', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await record(page);
    const not = (ids: string[], ...skip: string[]) => ids.filter((id) => !skip.some((s) => id.startsWith(s)));
    // A message: the paper opens; closing it takes it.
    // Walked to from the gate, as a player does, not placed: it must be on the road and in reach.
    await page.mouse.move(640, 360);
    await page.keyboard.down('KeyW');
    await expect(page.locator('.prompt')).toContainText('Read the message');
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toHaveCount(0);
    expect(not(await played(page), 'step', 'player').sort()).toEqual(['item.pickup', 'journal.close', 'journal.open']);
    await page.evaluate(() => window.__harbour!.place(-16, 1, 0, 1.5));
    await expect.poll(() => page.evaluate(() => Object.values(window.__audio!.stats().loops))).toContain('amb.drip');
    // High tide, open sea: hurt, then the end.
    await page.evaluate(() => {
      window.__harbour!.clock.played = 160;
      window.__vitals!.getState().reset(12);
      window.__harbour!.place(25, -40, 0, 0.5);
    });
    await expect(page.getByRole('heading', { name: 'YOU DROWNED' })).toBeVisible({ timeout: 40_000 });
    const end = await played(page);
    expect(end).toContain('player.hurt');
    expect(end.at(-1)).toBe('player.death');
    expect(problems).toEqual([]);
  });

  test('the sea, the puzzles and the lights are heard: steps in the wet, the bell, the wheel, the pool and each light', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await record(page);
    const loops = () => page.evaluate(() => Object.keys(window.__audio!.stats().loops));
    const own = async () => (await played(page)).filter((id) => id.startsWith('harbour.')).map((id) => id.slice(8));
    const clear = () => page.evaluate(() => void (window as unknown as { __played: string[] }).__played.splice(0));
    const put = (clock: number, x: number, z: number, yaw: number, feet: number) =>
      page.evaluate(([clock, x, z, yaw, feet]) => {
        window.__harbour!.clock.played = clock;
        window.__harbour!.place(x, z, yaw, feet);
      }, [clock, x, z, yaw, feet]);
    const walk = async (ms: number) => {
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(ms);
      await page.keyboard.up('KeyW');
    };
    await page.mouse.move(640, 360);
    await expect.poll(loops).toContain('surf');

    // The causeway at low tide, and with the water over it.
    await put(10, -1, -40, 0, 0.5);
    await walk(2500);
    expect(new Set(await own())).toEqual(new Set(['wet']));
    await put(124, -1, -40, 0, 0.5);
    await page.waitForTimeout(300);
    await clear();
    await walk(3000);
    expect(new Set(await own())).toEqual(new Set(['wade']));
    await clear();

    // The bell, as the tide starts to go out.
    await put(219, 20, 6, 0, 1.5);
    await expect.poll(own).toEqual(['buoy']);
    await clear();

    // Out of his depth, and out again.
    await put(160, 25, -40, 0, 0.5);
    await expect.poll(loops).toContain('current');
    expect(await own()).toEqual([]);
    await expect.poll(own, { timeout: 10_000 }).toEqual(['sink']);
    expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);
    await put(160, 20, 6, 0, 1.5);
    await expect.poll(loops).not.toContain('current');
    await clear();

    // The wheel: let go, then held at high tide, then opened and shut again at low tide.
    const hold = async () => {
      await page.keyboard.down('KeyE');
      const was = await page.evaluate(() => window.__harbour!.quest.getState().sluiceShut);
      await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().sluiceShut), { timeout: 12_000 }).toBe(!was);
      await page.keyboard.up('KeyE');
      await page.waitForTimeout(200);
    };
    await put(160, -25, -12.4, 0, 1.5);
    await expect(page.locator('.prompt')).toContainText('Turn the wheel');
    await page.keyboard.down('KeyE');
    await expect.poll(() => page.evaluate(() => window.__audio!.stats().playing)).toContain('harbour.wheel');
    await page.keyboard.up('KeyE');
    await expect.poll(() => page.evaluate(() => window.__audio!.stats().playing)).not.toContain('harbour.wheel');
    await hold();
    expect(await own()).toEqual(['wheel', 'wheel', 'flood']);
    expect(await loops()).not.toContain('drain');
    await page.evaluate(() => void (window.__harbour!.clock.played = 20));
    await clear();
    await hold();
    await hold();
    expect(await own()).toEqual(['wheel', 'wheel']);
    await expect.poll(loops).toContain('drain');
    await clear();

    // The lights, and the fire that stays.
    await put(20, 6, -29, 0, 1.5);
    expect(await loops()).not.toContain('burn');
    for (const light of ['lantern', 'beacon', 'lamp']) {
      await page.evaluate((light) => {
        const { quest } = window.__harbour!;
        quest.setState({ q: { ...quest.getState().q, [light]: true } });
      }, light);
      await page.waitForTimeout(150);
    }
    expect(await own()).toEqual(['lantern', 'beacon', 'lamp']);
    await expect.poll(loops).toContain('burn');
    expect(await page.evaluate(() => window.__audio!.stats().failed)).toEqual([]);
    expect(problems).toEqual([]);
  });
});
