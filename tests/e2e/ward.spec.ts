/**
 * World 3 in the browser. The long walks are done by standing the player where they would have walked to (the unit bot in
 * ward-play.test.ts walks them all); keys, clicks, taps, cards, doors, fights, saves and screens here are the real ones.
 */
import { expect, test, type Page } from '@playwright/test';
import { CHECKPOINTS, spotOf } from '../../src/levels/level03/quest/quest';
import { CARDS, OBJECTIVES } from '../../src/levels/level03/quest/text';
import { LAMPS } from '../../src/levels/level03/ward.config';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}
async function seed(page: Page, worlds: number[], more: Record<string, string> = {}) {
  await page.addInitScript(([w, m]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('mehdi.worlds', JSON.stringify(w));
    for (const [k, v] of Object.entries(m as Record<string, string>)) localStorage.setItem(k, v);
  }, [worlds, more] as const);
}
const PIPE = { 'mehdi.campaign': JSON.stringify({ version: 1, carry: { 1: { pipe: true, handgun: { mag: 12, reserve: 12 }, rifle: null } } }) };
async function enter(page: Page, begin = 'Click to enter') {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(2).getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'The Night Ward' })).toBeVisible();
  await page.getByRole('button', { name: begin }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__ward);
}
/** Stands in front of a spot, facing it. */
async function standAt(page: Page, id: string, dx: number, dz: number) {
  const s = spotOf(id);
  await page.evaluate(([x, z, yaw]) => window.__ward!.place(x, z, yaw), [s.x + dx, s.z + dz, Math.atan2(dx, dz)]);
  await page.waitForFunction((want) => window.__ward!.store.getState().target === want, id);
  await expect(page.locator('.prompt')).toContainText(s.label);
}
const quest = (page: Page) => page.evaluate(() => window.__ward!.store.getState().q);
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
async function read(page: Page, id: 'register' | 'chart1' | 'chart2' | 'chart3' | 'room7', dx: number, dz: number) {
  await standAt(page, id, dx, dz);
  await page.keyboard.press('KeyE');
  await expect(page.locator('.bottle-card')).toContainText(CARDS[id].title);
  await page.keyboard.press('KeyE');
  await expect(page.locator('.bottle-card')).toHaveCount(0);
}
/** Keeps the player on their feet through the parts that are not about being hurt. */
const mend = (page: Page) => page.evaluate(() => { setInterval(() => window.__vitals!.getState().v.health < 100 && window.__vitals!.getState().v.health > 0 && window.__vitals!.getState().reset(100), 50); });

test('desktop: from the courtyard to World 4, with real keys and real blows', async ({ page }) => {
  test.setTimeout(420_000);
  const problems = watch(page);
  await seed(page, [1, 2], PIPE);
  await enter(page);
  await expect(page.locator('.bottle-card')).toContainText(CARDS.arrival.title);
  await page.keyboard.press('Space');
  await mend(page);
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[0]);
  await shot(page, '01-courtyard');

  // Really walked: W, from the gate to the door and through it.
  await page.evaluate(() => window.__ward!.place(3.2, 45, 0));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__game!.getState().z < 41);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__ward!.place(0, 33, 0));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__game!.getState().z < 28.5);
  await page.keyboard.up('KeyW');
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[1]);
  await shot(page, '02-lobby');
  await read(page, 'register', 0, 1.2);

  await standAt(page, 'keys', 0, 1.2);
  await shot(page, '03-lodge');
  expect(await page.evaluate(() => window.__ward!.doors())).toContain('ward');
  await page.keyboard.press('KeyE');
  await expect.poll(() => page.evaluate(() => window.__ward!.doors())).not.toContain('ward');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.level03')!).checkpoint.id)).toBe('C2');

  await page.evaluate(() => window.__ward!.place(0, 15, 0));
  await page.waitForTimeout(1500);
  await shot(page, '04-corridor-figure');
  await read(page, 'chart1', 0, -1.2);
  await shot(page, '05-ward-three');
  await read(page, 'chart2', 0, -1.2);
  await read(page, 'chart3', 0, 1.2);
  await expect.poll(() => page.evaluate(() => window.__ward!.live.matron?.boss)).toBe(false);

  await standAt(page, 'cabinet', -1.2, 0);
  await page.keyboard.press('KeyE');
  await expect(page.locator('.keypad')).toBeVisible();
  for (const d of [4, 1, 7]) await page.keyboard.press(`Digit${d}`);
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[5]);
  await standAt(page, 'generator', -1.2, 0);
  await shot(page, '06-plant');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[6]);
  await page.evaluate(() => window.__ward!.place(0, 12, 0));
  await page.waitForTimeout(1200);
  await shot(page, '07-corridor-power');
  await read(page, 'room7', 1.6, 0.3);
  await page.evaluate(() => window.__ward!.place(-6.2, -23, Math.PI / 2));
  await page.waitForTimeout(500);
  await shot(page, '08-room-7');
  await page.evaluate((c) => window.__ward!.place(c.x, c.z, c.yaw), CHECKPOINTS.C5);
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[8]);

  await page.evaluate(() => window.__ward!.place(0, -28.2, 0));
  await expect(page.locator('.boss')).toBeVisible();
  await shot(page, '09-theatre');
  expect(await page.evaluate(() => window.__ward!.doors())).toContain('theatre');
  // Phases one and two: she is stood under the lamp, E throws the switch, and the pipe does the rest.
  const lamp = LAMPS[0];
  let clicks = 0;
  for (let round = 0; round < 16 && (await page.evaluate(() => window.__ward!.live.matron!.phase)) < 3; round++) {
    await page.waitForFunction((id) => window.__ward!.live.lamps[id].cool === 0 && !['break', 'open'].includes(window.__ward!.live.matron!.state), lamp.id);
    await page.evaluate((l) => {
      const { live } = window.__ward!;
      live.matron = { ...live.matron!, x: l.x, z: l.z + 1.4, state: 'listen', t: 0, path: [], goal: null, ring: null, scream: 9 };
      live.orderlies = live.orderlies.filter((o) => o.state === 'dead');
    }, lamp);
    await standAt(page, lamp.id, 1.1, 0);
    await page.keyboard.press('KeyE');
    await expect(page.locator('.boss')).toHaveAttribute('data-open', 'true');
    if (round === 0) await shot(page, '10-lamp');
    await page.evaluate(() => { const m = window.__ward!.live.matron!; window.__ward!.place(m.x + 1.4, m.z, Math.PI / 2); });
    if (round === 0) { await page.waitForTimeout(400); await shot(page, '11-matron-open'); }
    while ((await page.evaluate(() => window.__ward!.live.matron!.state)) === 'open') {
      await page.mouse.down();
      await page.mouse.up();
      clicks++;
      await page.waitForTimeout(170);
    }
  }
  expect(clicks).toBeGreaterThan(5);
  // Phase three: she charges, he is not there, she meets the wall.
  for (let round = 0; round < 16 && !(await quest(page)).boss; round++) {
    await page.waitForFunction(() => window.__ward!.live.matron!.state !== 'break');
    await page.evaluate(() => {
      const { live } = window.__ward!;
      live.matron = { ...live.matron!, x: 9, z: -44, yaw: -Math.PI / 2, state: 'charge', t: 0, path: [], goal: null };
      window.__ward!.place(9, -39, 0);
    });
    await page.waitForFunction(() => window.__ward!.live.matron!.state === 'open');
    await page.evaluate(() => { const m = window.__ward!.live.matron!; window.__ward!.place(m.x - 1.4, m.z, -Math.PI / 2); });
    while ((await page.evaluate(() => window.__ward!.live.matron!.state)) === 'open') {
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(170);
    }
  }
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[9]);
  await expect(page.locator('.boss')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('mehdi.worlds'))).toBe('[1,2]');
  await standAt(page, 'fragment', 0, 1.3);
  await shot(page, '12-fragment');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.bottle-card')).toContainText('Six o’clock');
  await shot(page, '13-dawn');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('heading', { name: 'The third fragment is yours' })).toBeVisible();
  await page.waitForTimeout(3500);
  await shot(page, '14-complete');
  await page.getByRole('button', { name: 'World selection' }).click();
  await expect(page.locator('.campaign')).toContainText('Key fragments 3 / 7');
  await expect(page.locator('.worlds li').nth(3)).toContainText('Not built yet');
  await expect(page.locator('.worlds li').nth(4)).toContainText('Locked');
  expect(problems).toEqual([]);
});

test('is heard: locked door, keys, finds, the engine, the lamp that hurts her, and the music that goes with each', async ({ page }) => {
  const problems = watch(page);
  await seed(page, [1, 2], PIPE);
  await enter(page);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !!window.__audio);
  await page.evaluate(() => {
    const w = window as unknown as { heard: Set<string> };
    w.heard = new Set();
    setInterval(() => window.__audio?.stats().playing.forEach((id) => w.heard.add(id)), 20);
  });
  const heard = (id: string) => expect.poll(() => page.evaluate((i) => (window as unknown as { heard: Set<string> }).heard.has(i), id), { message: id, intervals: [100] }).toBe(true);
  const music = () => page.evaluate(() => window.__audio!.stats().loops.music ?? null);
  await page.evaluate(() => window.__ward!.place(0, 18.9, 0));
  await expect(page.locator('.ward-notice')).toContainText('The night porter would have had the keys');
  await heard('door.locked');
  await standAt(page, 'heal-lodge', 1.2, 0);
  await page.keyboard.press('KeyE');
  await heard('item.pickup');
  await standAt(page, 'keys', 0, 1.2);
  await page.keyboard.press('KeyE');
  await heard('item.key');
  await heard('door.open');
  await page.keyboard.press('KeyF');
  await heard('torch.off');
  await page.keyboard.press('KeyF');
  await heard('torch.on');
  await standAt(page, 'porter', 0, 1.2);
  await page.keyboard.press('KeyE');
  await heard('journal.open');
  await page.keyboard.press('KeyE');
  await heard('journal.close');
  expect(await music()).toBeNull();
  // Walking shows two waves; standing still shows none.
  await page.evaluate(() => window.__ward!.place(0, 28, 0));
  await page.keyboard.down('KeyW');
  await expect(page.locator('.ward-ear')).toHaveAttribute('data-loud', '2');
  await page.keyboard.up('KeyW');
  await expect(page.locator('.ward-ear')).toHaveAttribute('data-loud', '0');

  await page.evaluate(() => {
    const { store } = window.__ward!;
    store.setState({ q: { ...store.getState().q, register: true, charts: ['chart1', 'chart2', 'chart3'], fuse: true } });
  });
  await standAt(page, 'generator', -1.2, 0);
  await page.keyboard.press('KeyE');
  await page.evaluate(() => window.__ward!.place(11.4, 0.3, Math.PI / 2));
  await heard('part.install');
  await heard('generator.run');
  await expect.poll(music).toBe('music.suspense');
  await page.waitForFunction(() => window.__ward!.live.matron!.state === 'flinch');
  await heard('watcher.stunned');
  await shot(page, 'lamp-lesson');
  expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);

  await mend(page);
  await page.evaluate(() => { const { store } = window.__ward!; store.setState({ q: { ...store.getState().q, room7: true, scrub: true } }); window.__ward!.place(0, -29, 0); });
  await expect.poll(music).toBe('music.chase');
  await heard('door.close');
  await page.evaluate(() => { const { store, live } = window.__ward!; live.matron = null; live.fighting = false; store.setState({ boss: null, q: { ...store.getState().q, boss: true } }); });
  await standAt(page, 'fragment', 0, 1.3);
  await page.keyboard.press('KeyE');
  await expect.poll(music).toBe('music.ending');
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('heading', { name: 'The third fragment is yours' })).toBeVisible();
  await expect.poll(music).toBe('music.ending');
  expect(await page.evaluate(() => window.__audio!.stats().failed)).toEqual([]);
  expect(problems).toEqual([]);
});

test('fight, die, retry from the lodge, reload and continue', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = watch(page);
  await seed(page, [1, 2], PIPE);
  await enter(page);
  await page.keyboard.press('Space');
  await page.evaluate(() => window.__ward!.place(0, 26, 0));
  await expect(page.locator('.objective')).toHaveText(OBJECTIVES[1]);
  await page.evaluate((c) => window.__ward!.place(c.x, c.z, c.yaw), CHECKPOINTS.C2);
  await expect(page.locator('.notice')).toContainText('Progress saved');

  // One orderly, felled with clicks; the marker shows that each landed.
  await page.evaluate(() => {
    const { live } = window.__ward!;
    live.orderlies = live.orderlies.map((o) => ({ ...o, x: 13, z: 21, yaw: Math.PI, state: 'search', t: 0 }));
    window.__ward!.place(13, 22.4, 0);
  });
  await shot(page, 'orderly');
  for (let i = 0; i < 30 && (await page.evaluate(() => window.__ward!.live.orderlies.some((o) => o.state !== 'dead'))); i++) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(200);
  }
  await expect(page.locator('.hitmarker')).toHaveClass(/kill/);
  await page.evaluate((c) => window.__ward!.place(c.x, c.z, c.yaw), CHECKPOINTS.C2);
  // Back in the safe room: what was just done is what a death gives back.
  await expect.poll(() => page.evaluate(() => window.__ward!.store.getState().checkpoint!.dead)).toContain('o-day');

  // The handgun: slot 2, a shot, and the reload.
  await page.keyboard.press('Digit2');
  await expect(page.getByTestId('ammo')).toBeVisible();
  await page.waitForTimeout(900);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.ammo .mag')).toHaveText('11');
  await page.keyboard.press('KeyR');
  await expect(page.locator('.ammo .mag')).toHaveText('12');

  // Real death: an orderly's own blow, with one point of health left.
  await page.evaluate(() => {
    window.__ward!.place(0, 26, 0);
    window.__vitals!.getState().reset(1);
    const { live } = window.__ward!;
    live.orderlies = [{ ...live.orderlies[0], id: 'o-test', health: 50, x: 0, z: 24.9, yaw: Math.PI, state: 'windup', t: 0 }];
  });
  await expect(page.getByRole('heading', { name: 'SHE HEARD YOU' })).toBeVisible();
  await shot(page, 'death');
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  const at = await page.evaluate(() => { const g = window.__game!.getState(); return [g.x, g.z]; });
  expect(at[0]).toBeCloseTo(CHECKPOINTS.C2.x, 0);
  const before = await quest(page);
  await page.reload();
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(2).getByRole('button').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => !!window.__ward && window.__game?.getState().phase === 'playing');
  expect(await quest(page)).toEqual(before);
  expect(await page.evaluate(() => window.__ward!.store.getState().deaths)).toBe(1);
  expect(problems).toEqual([]);
});

test('World 3 cannot be entered before World 2 is finished', async ({ page }) => {
  await seed(page, [1]);
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  await expect(page.locator('.worlds li').nth(2)).toContainText('Locked');
  await expect(page.locator('.worlds li').nth(2).getByRole('button')).toBeDisabled();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test('every action has a button, and none covers another', async ({ page }) => {
    test.setTimeout(240_000);
    const problems = watch(page);
    await seed(page, [1, 2], PIPE);
    await enter(page, 'Tap to begin');
    await page.locator('.bottle-card').tap();
    await shot(page, 'phone-courtyard');
    // The stick: a thumb pushed up walks him forward.
    await page.evaluate(() => window.__ward!.place(3.2, 45, 0));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at });
    await touch('touchStart', [{ x: 120, y: 260 }]);
    await touch('touchMove', [{ x: 120, y: 190 }]);
    await page.waitForFunction(() => window.__game!.getState().z < 43.5);
    await touch('touchEnd', []);
    // And the other thumb turns him.
    const yaw = await page.evaluate(() => window.__game!.getState().yaw);
    await touch('touchStart', [{ x: 520, y: 150 }]);
    await touch('touchMove', [{ x: 600, y: 150 }]);
    await expect.poll(() => page.evaluate(() => window.__game!.getState().yaw)).not.toBeCloseTo(yaw, 1);
    await touch('touchEnd', []);

    const button = (name: string) => page.locator('.touch-button', { hasText: new RegExp(`^${name}`) });
    await page.evaluate(() => { window.__ward!.store.setState((s) => ({ q: { ...s.q, keys: true, charts: ['chart1', 'chart2', 'chart3'], supplies: ['heal-lodge'] } })); window.__vitals!.getState().reset(50); });
    await standAt(page, 'cabinet', -1.2, 0);
    const names = ['Run', 'Jump', 'Dodge', 'Crouch', 'Strike', 'Heavy', 'Switch', 'Heal', 'Use', 'Light', 'Map', 'Pause'];
    const boxes = [];
    for (const n of names) {
      await expect(button(n), n).toBeVisible();
      boxes.push({ n, b: (await button(n).boundingBox())! });
    }
    for (const a of boxes) {
      expect(a.b.x >= 0 && a.b.y >= 0 && a.b.x + a.b.width <= 844 && a.b.y + a.b.height <= 390, `${a.n} on screen`).toBe(true);
      for (const c of boxes) if (a !== c) expect(a.b.x < c.b.x + c.b.width - 1 && c.b.x < a.b.x + a.b.width - 1 && a.b.y < c.b.y + c.b.height - 1 && c.b.y < a.b.y + a.b.height - 1, `${a.n} over ${c.n}`).toBe(false);
    }
    await shot(page, 'phone-controls');
    await button('Heal').tap();
    await expect.poll(() => page.evaluate(() => window.__vitals!.getState().v.health)).toBeGreaterThan(80);
    await button('Light').tap();
    expect(await page.evaluate(() => window.__ward!.store.getState().torch)).toBe(false);
    await button('Use').tap();
    await expect(page.locator('.keypad')).toBeVisible();
    await shot(page, 'phone-keypad');
    for (const d of ['4', '1', '7']) await page.locator('.keypad button', { hasText: new RegExp(`^${d}$`) }).tap();
    expect((await quest(page)).fuse).toBe(true);
    await button('Strike').tap();
    await expect.poll(() => page.evaluate(() => window.__vitals!.getState().v.stamina)).toBeLessThan(100);
    await page.waitForTimeout(900);
    await button('Switch').tap();
    await expect(button('Fire')).toBeVisible();
    await page.waitForTimeout(900);
    await button('Fire').tap();
    await expect(page.locator('.ammo .mag')).toHaveText('11');
    await button('Reload').tap();
    await expect(page.locator('.ammo .mag')).toHaveText('12');
    expect(problems).toEqual([]);
  });
});
