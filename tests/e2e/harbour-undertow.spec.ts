/**
 * World 2's Undertow: it comes up when the player steps out of the lit lighthouse, the doors shut,
 * its attacks warn and hurt, dying puts the player back inside the door, and Continue finds the fight where it was. The fight
 * won, with the key held for real, is in harbour-step-a.spec.ts.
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

async function enter(page: Page, query = '', panel = 'Play') {
  await page.addInitScript(() => localStorage.setItem('mehdi.worlds', '[1]'));
  await page.goto(`/?debug${query}`);
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: panel }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
}
/** Inside the tower's door, facing out, with the lamp lit. */
const lit = (page: Page) =>
  page.evaluate(() => {
    const h = window.__harbour!;
    h.quest.setState({ q: { ...h.quest.getState().q, bottles: ['b1'], lantern: true, office: true, beacon: true, paraffin: true, cottage: true, valves: ['air', 'feed', 'vaporiser'], lamp: true } });
    h.place(0, -94.25, Math.PI, 1.8);
  });
const fight = (page: Page) => page.evaluate(() => window.__harbour!.undertow.f);
const at = (page: Page) => page.evaluate(() => window.__game!.getState());
const health = (page: Page) => page.evaluate(() => Math.round(window.__vitals!.getState().v.health));
const set = (page: Page, f: object) => page.evaluate((f) => void Object.assign(window.__harbour!.undertow.f, f), f);
const stand = (page: Page, x: number, z: number, yaw: number) => page.evaluate(([x, z, yaw]) => window.__harbour!.place(x, z, yaw, 1.8), [x, z, yaw]);
async function walkOut(page: Page) {
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await fight(page)).state, { timeout: 20_000 }).toBe('rising');
  await page.keyboard.up('KeyW');
}

test.describe('the Undertow', () => {
  test('it comes when the player steps out, shuts the doors, and a death puts them back inside', async ({ page }, info) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await enter(page);
    await lit(page);
    await page.waitForTimeout(1500);
    expect((await fight(page)).state).toBe('waiting');
    await walkOut(page);
    expect(await page.evaluate(() => window.__harbour!.quest.getState().checkpoint?.id)).toBe('C5');
    await expect(page.locator('.objective')).toHaveText('Face the Undertow and protect the light.');
    await expect.poll(async () => (await fight(page)).state).toBe('up');
    await page.screenshot({ path: info.outputPath('01-up.png') });

    // The tower's door and the cottage's are shut: walking at either gets nowhere.
    await set(page, { state: 'below', left: 60 });
    for (const [x, z, yaw] of [[0, -91.4, 0], [10.6, -84, -Math.PI / 2]] as const) {
      await stand(page, x, z, yaw);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(1200);
      await page.keyboard.up('KeyW');
      const p = await at(page);
      expect(Math.hypot(p.x - 0, p.z + 96)).toBeGreaterThan(3);
      expect(p.x).toBeLessThan(12);
    }
    await page.screenshot({ path: info.outputPath('02-cottage-shut.png') });

    // The sweep from behind is marked at the edge of the screen, and hurts whoever only stands there. The map holds it off.
    await stand(page, 0, -87, 0);
    await set(page, { state: 'up', x: 0, z: -84, next: 0, attack: null });
    await expect(page.locator('.choir-near.behind')).toBeVisible();
    await expect.poll(() => health(page)).toBe(85);
    await page.keyboard.press('KeyM');
    await set(page, { x: 0, z: -84, attack: { kind: 'sweep', left: 0.3, x: 0, z: -87 } });
    await page.waitForTimeout(1200);
    expect(await health(page)).toBe(85);
    await page.keyboard.press('KeyM');
    await expect.poll(() => health(page)).toBe(70);

    // Jumped, it does nothing.
    await stand(page, 0, -87, Math.PI);
    await set(page, { x: 0, z: -84, yaw: Math.PI, attack: { kind: 'sweep', left: 0.45, x: 0, z: -87 } });
    await page.waitForTimeout(120);
    await page.keyboard.press('Space');
    await expect.poll(async () => (await fight(page)).attack).toBeNull();
    expect(await health(page)).toBe(70);

    await page.evaluate(() => window.__vitals!.getState().reset(10));
    await stand(page, 0, -87, 0);
    await set(page, { x: 0, z: -84, attack: null, next: 0 });
    await expect(page.getByRole('heading', { name: 'YOU DROWNED' })).toBeVisible();
    await page.getByRole('button', { name: /retry/i }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    const back = await at(page);
    expect([back.x, back.z]).toEqual([0, -94.25]);
    expect(await health(page)).toBeGreaterThanOrEqual(50);
    await page.waitForTimeout(800);
    expect((await fight(page)).state).toBe('waiting');
    await walkOut(page);

    // Reloaded and continued, it is still to be faced.
    await enter(page, '&quality=low', 'Continue');
    expect(await page.evaluate(() => window.__harbour!.quest.getState().q)).toMatchObject({ lamp: true, taken: 0, fragment: false });
    await walkOut(page);
    await expect.poll(async () => (await fight(page)).state).toBe('up');
    await page.screenshot({ path: info.outputPath('03-low.png') });
    expect(problems).toEqual([]);
  });

  test('the light holds it: it neither moves nor strikes, and slips away if no lamp is taken', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await lit(page);
    await walkOut(page);
    await stand(page, -18, -88, -1.2);
    await set(page, { state: 'up', x: -9, z: -88.5, next: 99, attack: null });
    await expect.poll(async () => (await fight(page)).state, { intervals: [50] }).toBe('held');
    const a = await fight(page);
    await page.waitForTimeout(1500);
    const b = await fight(page);
    expect([b.x, b.z, b.state]).toEqual([a.x, a.z, 'held']);
    await page.screenshot({ path: info.outputPath('04-held.png') });
    await expect.poll(async () => (await fight(page)).state, { timeout: 10_000, intervals: [50] }).toBe('sinking');
    expect((await fight(page)).taken).toBe(0);
    await expect.poll(async () => (await fight(page)).state, { timeout: 10_000, intervals: [50] }).toBe('up');
    expect(await health(page)).toBe(100);
    expect(problems).toEqual([]);
  });

  test('each part is a checkpoint, the wave is jumped, and a blow stops a lamp being set', async ({ page }, info) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await enter(page);
    await lit(page);
    await walkOut(page);
    // The second lamp, with little health left: the next part begins with half.
    await page.evaluate(() => {
      const h = window.__harbour!;
      h.quest.setState({ q: { ...h.quest.getState().q, taken: 1 } });
      window.__vitals!.getState().reset(20);
    });
    await stand(page, -12, -88.5, 0);
    await set(page, { taken: 1, state: 'held', left: 9, x: -12, z: -90, attack: null });
    await page.keyboard.down('KeyE');
    await expect.poll(async () => (await fight(page)).taken).toBe(2);
    await page.keyboard.up('KeyE');
    expect(await health(page)).toBeGreaterThanOrEqual(50);
    const a = (await fight(page)).beam;
    await expect.poll(async () => (await fight(page)).beam).not.toBeCloseTo(a, 1);

    // The wave: jumped, then stood in.
    await page.evaluate(() => window.__vitals!.getState().reset(100));
    const wave = { state: 'up', x: 0, z: -80, beam: -2, next: 99, attack: { kind: 'wave', left: 0.05, x: 0, z: 0 }, wave: null };
    await stand(page, 0, -86, Math.PI);
    await set(page, wave);
    await page.waitForFunction(() => (window.__harbour!.undertow.f.wave?.r ?? 0) > 3.6);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__harbour!.undertow.f.wave === null);
    expect(await health(page)).toBe(100);
    await stand(page, 0, -86, Math.PI);
    await set(page, wave);
    await expect.poll(() => health(page)).toBe(75);

    // Killed in the second part, the player starts that part again, not the first.
    await page.evaluate(() => window.__vitals!.getState().reset(10));
    await page.waitForTimeout(900);
    await stand(page, 0, -86, Math.PI);
    await set(page, wave);
    await expect(page.getByRole('heading', { name: 'YOU DROWNED' })).toBeVisible();
    await page.getByRole('button', { name: /retry/i }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await fight(page)).toMatchObject({ state: 'waiting', taken: 2 });

    // The third part: setting a lamp takes three unbroken seconds.
    await page.evaluate(() => {
      const h = window.__harbour!;
      h.quest.setState({ q: { ...h.quest.getState().q, taken: 4 } });
      window.__vitals!.getState().reset(100);
    });
    await stand(page, 0, -106.2, Math.PI);
    await set(page, { taken: 4, state: 'up', x: 0, z: -101, next: 99, attack: null });
    await expect(page.locator('.prompt')).toContainText('Set the lamp');
    await page.keyboard.down('KeyE');
    await page.waitForFunction(() => window.__harbour!.quest.getState().hold > 0.5);
    await set(page, { attack: { kind: 'grasp', left: 0.05, x: 0, z: -106.2 } });
    await expect.poll(() => health(page)).toBe(80);
    expect((await fight(page)).posts).toEqual([false, false, false]);
    await page.screenshot({ path: info.outputPath('05-dark.png') });
    await set(page, { state: 'below', left: 60, attack: null });
    await expect.poll(async () => (await fight(page)).posts[0], { timeout: 15_000 }).toBe(true);
    await page.keyboard.up('KeyE');
    await page.screenshot({ path: info.outputPath('06-set.png') });
    expect(problems).toEqual([]);
  });

  test('the closing scene holds the player, cannot be skipped the first time, and can the next', async ({ page }, info) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await enter(page);
    await lit(page);
    await walkOut(page);
    const last = async () => {
      await page.evaluate(() => {
        const h = window.__harbour!;
        h.quest.setState({ q: { ...h.quest.getState().q, taken: 5 } });
      });
      await stand(page, -9, -88.4, 0);
      await set(page, { taken: 5, state: 'held', left: 9, x: -9, z: -90, attack: null });
      await page.keyboard.down('KeyE');
      await expect.poll(async () => (await fight(page)).state).toBe('drawn');
      await page.keyboard.up('KeyE');
    };
    await last();
    const skip = page.locator('.scene-skip');
    await page.waitForTimeout(3500);
    await expect(skip).toHaveCount(0);
    const a = await at(page);
    // Moved back to see it, and then held; the mouse still looks about.
    expect(Math.hypot(a.x + 9, a.z + 90)).toBeGreaterThan(4);
    await page.keyboard.press('Space');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(800);
    await page.keyboard.up('KeyW');
    const b = await at(page);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.05);
    expect(await fight(page)).toMatchObject({ state: 'drawn', taken: 6 });
    // Paused, it waits.
    await page.keyboard.press('Escape');
    const { left } = await fight(page);
    await page.waitForTimeout(1000);
    expect((await fight(page)).left).toBeCloseTo(left, 1);
    await page.getByRole('button', { name: /resume/i }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click({ timeout: 2000 }).catch(() => {});
    await expect.poll(async () => (await fight(page)).state, { timeout: 60_000 }).toBe('over');
    await expect(page.locator('.objective')).toHaveText('Recover the second key fragment.');
    const c = await at(page);
    await page.keyboard.down('KeyS');
    await expect.poll(async () => Math.hypot((await at(page)).x - c.x, (await at(page)).z - c.z)).toBeGreaterThan(0.5);
    await page.keyboard.up('KeyS');

    await last();
    await expect(skip).toHaveText('Press Space to skip');
    await page.screenshot({ path: info.outputPath('07-skip.png') });
    await page.keyboard.press('Space');
    await expect.poll(async () => (await fight(page)).state).toBe('over');
    await expect(skip).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('it is heard: each warning, the light, the lamps and the closing scene, and a retry repeats nothing', async ({ page }) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await enter(page);
    await lit(page);
    await page.evaluate(() => {
      const engine = window.__audio!;
      const log: string[] = [];
      (window as unknown as { __played: string[] }).__played = log;
      const play = engine.play.bind(engine);
      engine.play = ((id: string, o?: unknown) => (id.startsWith('undertow') && log.push(id.slice(9)), play(id, o as never))) as typeof engine.play;
    });
    const heard = () => page.evaluate(() => (window as unknown as { __played: string[] }).__played.splice(0));
    const loops = () => page.evaluate(() => Object.keys(window.__audio!.stats().loops).filter((k) => k.startsWith('undertow')).sort());
    const sounding = () => page.evaluate(() => window.__audio!.stats().playing.filter((id) => id.startsWith('undertow')));
    await walkOut(page);
    await expect.poll(sounding).toContain('undertow.rise');
    expect(await heard()).toEqual(['rise']);

    for (const kind of ['sweep', 'grasp', 'wave'] as const) {
      await stand(page, 0, -86, Math.PI);
      await set(page, { state: 'up', x: 0, z: -84, beam: -2, next: 99, attack: { kind, left: 0.6, x: 0, z: -86 }, wave: null });
      await expect.poll(sounding).toContain(`undertow.${kind}`);
      await expect.poll(async () => (await fight(page)).attack).toBeNull();
      await page.evaluate(() => window.__vitals!.getState().reset(100));
      expect((await heard()).filter((id) => id !== 'drag')).toEqual([kind]);
    }
    expect(await loops()).toEqual([]);

    // The fourth lamp: until then the great lamp turns, and is heard; then it goes out.
    const take = async (taken: number) => {
      await page.evaluate((taken) => {
        const h = window.__harbour!;
        h.quest.setState({ q: { ...h.quest.getState().q, taken } });
      }, taken);
      await stand(page, -9, -88.4, 0);
      await set(page, { taken, state: 'up', x: -9, z: -90, next: 99, attack: null, wave: null });
      await page.waitForTimeout(200);
      await set(page, { state: 'held', left: 9 });
      await expect.poll(sounding).toContain('undertow.held');
      if (taken === 3) expect(await loops()).toEqual(['undertow-lens']);
      await heard();
      await page.keyboard.down('KeyE');
      await expect.poll(async () => (await fight(page)).taken, { intervals: [50] }).toBe(taken + 1);
      await page.keyboard.up('KeyE');
    };
    await take(3);
    await expect.poll(sounding).toContain('undertow.drown');
    expect(await heard()).toEqual(['take', 'drown']);
    expect(await loops()).toEqual([]);

    // A death and a retry of the third part: nothing until it comes up again.
    await page.evaluate(() => window.__vitals!.getState().reset(10));
    await stand(page, 0, -86, Math.PI);
    await set(page, { state: 'up', x: 0, z: -84, next: 99, attack: { kind: 'sweep', left: 0.05, x: 0, z: -86 } });
    await expect(page.getByRole('heading', { name: 'YOU DROWNED' })).toBeVisible();
    await heard();
    await page.getByRole('button', { name: /retry/i }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    await page.waitForTimeout(600);
    expect(await heard()).toEqual([]);
    await walkOut(page);

    await take(5);
    await expect.poll(loops).toEqual(['undertow-hum-cap', 'undertow-hum-coat', 'undertow-hum-dress']);
    // Paused, the scene and its sounds wait.
    await page.keyboard.press('Escape');
    await expect.poll(sounding).toEqual([]);
    await page.getByRole('button', { name: /resume/i }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click({ timeout: 2000 }).catch(() => {});
    await expect.poll(loops, { timeout: 30_000 }).toContain('undertow-lens');
    await expect.poll(async () => (await fight(page)).state, { timeout: 60_000 }).toBe('over');
    expect(await heard()).toEqual(['take', 'under', 'relight', ...Array(7).fill('gone')]);
    await expect.poll(loops).toEqual([]);
    expect(await page.evaluate(() => window.__audio!.stats().failed)).toEqual([]);
    expect(problems).toEqual([]);
  });
});
