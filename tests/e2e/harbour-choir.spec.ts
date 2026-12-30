/**
 * World 2's Drowned Choir, first test (beach and quay): light holds them, turning away lets them come, an embrace costs 20
 * health and lets go, the beacon makes the quay safe, and the one on the beach never arrives.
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

async function enter(page: Page, query = '', begin = 'Click to enter') {
  await page.addInitScript(() => localStorage.setItem('mehdi.worlds', '[1]'));
  await page.goto(`/?debug${query}`);
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: begin }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
}

/** Stands the player on the pier with the lantern, facing the beacon (yaw 0) or the quay (pi). */
const onThePier = (page: Page, z: number, yaw: number) =>
  page.evaluate(([z, yaw]) => {
    const h = window.__harbour!;
    h.quest.setState({ q: { ...h.quest.getState().q, bottles: ['b1'], lantern: true, office: true } });
    h.place(6, z, yaw, 1.5);
  }, [z, yaw]);
const member = (page: Page, id: string) => page.evaluate((id) => window.__harbour!.choir.c.members.find((m) => m.id === id)!, id);
const health = (page: Page) => page.evaluate(() => Math.round(Number(document.querySelector('[aria-label="Health"]')?.getAttribute('aria-valuenow'))));

test.describe('the Drowned Choir, desktop', () => {
  test('light holds one; turned away from, it comes, embraces once, and lets go', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    // Before the lantern and the office the two on the quay are not there.
    await expect.poll(async () => (await member(page, 'pier')).state).toBe('gone');
    await onThePier(page, 4, Math.PI);
    await expect.poll(async () => (await member(page, 'pier')).state).toBe('here');
    await onThePier(page, -19, 0);
    await expect.poll(async () => (await member(page, 'pier')).lit).toBe(true);
    const held = await member(page, 'pier');
    // The one by the wall is behind, in the dark, and is warned of as it nears.
    await page.screenshot({ path: info.outputPath('01-held.png') });
    await expect(page.locator('.choir-near.behind')).toBeVisible();
    await expect(page.locator('.choir-under')).toBeVisible();
    await page.screenshot({ path: info.outputPath('02-under.png') });
    expect(await health(page)).toBe(80);
    expect((await member(page, 'wall')).state).toBe('gone');
    await expect(page.locator('.choir-under')).toHaveCount(0);
    // Two metres back toward the quay, still on the pier, and the lit one never stirred until the light left it.
    const at = await page.evaluate(() => window.__game!.getState());
    expect(at.z).toBeGreaterThan(-17.8);
    expect(at.x).toBeGreaterThan(4);
    expect(at.x).toBeLessThan(8);
    expect(held.z).toBeCloseTo(-24.5, 1);
    // Four seconds of calm from the embrace, here on the quay: the other comes near and waits.
    await page.waitForTimeout(1200);
    expect(await health(page)).toBe(80);
    expect(problems).toEqual([]);
  });

  test('looking back stops one in its tracks', async ({ page }, info) => {
    await enter(page);
    await onThePier(page, 4, Math.PI);
    await expect.poll(async () => (await member(page, 'pier')).state).toBe('here');
    await onThePier(page, -30, Math.PI);
    // It is nearer than it was, then in the light, then still.
    await expect.poll(async () => (await member(page, 'pier')).lit).toBe(true);
    await page.waitForTimeout(400);
    const a = await member(page, 'pier');
    await page.waitForTimeout(1500);
    const b = await member(page, 'pier');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBe(0);
    expect(await health(page)).toBe(100);
    await page.screenshot({ path: info.outputPath('03-looked-back.png') });
  });

  test('lighting the beacon makes the quay safe; a map or a message holds them off', async ({ page }, info) => {
    await enter(page);
    await onThePier(page, 4, Math.PI);
    await expect.poll(async () => (await member(page, 'wall')).state).toBe('here');
    await onThePier(page, -20, 0);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map')).toBeVisible();
    const a = await member(page, 'wall');
    await page.waitForTimeout(2500);
    expect(await member(page, 'wall')).toMatchObject({ x: a.x, z: a.z });
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map')).toHaveCount(0);
    await onThePier(page, -30.4, 0);
    await expect(page.locator('.prompt')).toContainText('Light the beacon');
    // Left alone for as long as it takes, to see what the lit beacon does.
    await page.evaluate(() => window.__harbour!.choir.c.members.forEach((m) => m.group === 'quay' && Object.assign(m, { state: 'gone', left: 99 })));
    await page.keyboard.down('KeyE');
    await expect(page.getByRole('progressbar', { name: 'Lighting' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().q.beacon)).toBe(true);
    await page.keyboard.up('KeyE');
    await page.evaluate(() => window.__harbour!.choir.c.members.forEach((m) => m.group === 'quay' && Object.assign(m, { left: 0 })));
    await page.waitForTimeout(3000);
    expect(await health(page)).toBe(100);
    await page.screenshot({ path: info.outputPath('04-beacon.png') });
  });

  test('close by, the lantern drives one under; an embrace puts out the lantern and the fire', async ({ page }, info) => {
    const problems = watch(page);
    await enter(page);
    await onThePier(page, 4, Math.PI);
    await expect.poll(async () => (await member(page, 'pier')).state).toBe('here');
    // Only the one ahead.
    await page.evaluate(() => Object.assign(window.__harbour!.choir.c.members.find((m) => m.id === 'wall')!, { state: 'gone', left: 99 }));
    await onThePier(page, -20.5, 0);
    await expect(page.locator('.notice.help')).toHaveText('Keep the lantern on them. Up close, the light drives them under.');
    await expect.poll(async () => (await member(page, 'pier')).state).toBe('gone');
    expect(await health(page)).toBe(100);
    await page.waitForTimeout(700);
    await page.screenshot({ path: info.outputPath('05-under.png') });
    // At the fire, with one coming from behind.
    await onThePier(page, -30.2, 0);
    await page.keyboard.down('KeyE');
    await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().kindled)).toBeGreaterThan(0.1);
    await page.evaluate(() => Object.assign(window.__harbour!.choir.c.members.find((m) => m.id === 'wall')!, { state: 'here', left: 0, x: 6, z: -27 }));
    await expect(page.locator('.choir-under')).toBeVisible();
    await page.keyboard.up('KeyE');
    expect(await page.evaluate(() => window.__harbour!.choir.flame.out)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__harbour!.quest.getState().kindled)).toBe(0);
    expect(await health(page)).toBe(80);
    await expect.poll(() => page.evaluate(() => window.__harbour!.choir.flame.out)).toBe(0);
    expect(problems).toEqual([]);
  });

  test('five embraces end the run, and a retry starts clean', async ({ page }) => {
    await enter(page);
    await page.evaluate(() => window.__harbour!.place(12, -3.5, 0, 1.5));
    await page.evaluate(() => window.__harbour!.quest.setState({ q: { ...window.__harbour!.quest.getState().q, bottles: ['b1'], lantern: true } }));
    await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().checkpoint?.id)).toBe('C2');
    for (let left = 80; left >= 0; left -= 20) {
      await page.evaluate(() => {
        const h = window.__harbour!;
        h.choir.c = { calm: 0, members: h.choir.c.members.map((m) => (m.id === 'wall' ? { ...m, state: 'here', left: 0, x: 6, z: -17 } : m.id === 'pier' ? { ...m, state: 'gone', left: 999 } : m)) };
        h.place(6, -19, 0, 1.5);
      });
      if (left > 0) {
        await expect.poll(() => health(page)).toBe(left);
        await expect(page.locator('.choir-under')).toHaveCount(0);
      }
    }
    await expect(page.getByRole('heading', { name: 'YOU DROWNED' })).toBeVisible();
    await page.getByRole('button', { name: /retry/i }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    expect(await health(page)).toBeGreaterThanOrEqual(50);
    expect(await page.evaluate(() => window.__harbour!.choir.c.calm)).toBe(0);
  });

  test('the one on the beach stays put while watched and never arrives', async ({ page }, info) => {
    await enter(page);
    await page.evaluate(() => window.__harbour!.place(-1, -12.5, 0.25, 1.5));
    const a = await member(page, 'beach');
    await page.waitForTimeout(1200);
    expect(await member(page, 'beach')).toMatchObject({ x: a.x, z: a.z });
    await page.screenshot({ path: info.outputPath('05-beach.png') });
    await page.evaluate(() => window.__harbour!.place(-1, -12.5, Math.PI, 1.5));
    await expect.poll(async () => (await member(page, 'beach')).z).toBeGreaterThan(a.z + 6);
    await page.waitForTimeout(2500);
    const b = await member(page, 'beach');
    expect(Math.hypot(b.x + 1, b.z + 12.5)).toBeGreaterThanOrEqual(8.9);
    expect(await health(page)).toBe(100);
    await page.evaluate(() => window.__harbour!.place(-1, -12.5, 0.4, 1.5));
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('06-beach-nearer.png') });
  });

  test('the causeway has four once the paraffin is found; the stair has two; the lit lamp frees them all', async ({ page }, info) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await enter(page);
    const here = () => page.evaluate(() => window.__harbour!.choir.c.members.filter((m) => m.state === 'here').map((m) => m.id).sort());
    const set = (q: object) => page.evaluate((q) => window.__harbour!.quest.setState({ q: { ...window.__harbour!.quest.getState().q, ...q } }), q);
    const stand = (x: number, z: number, yaw: number, feet: number) => page.evaluate(([x, z, yaw, feet]) => { window.__harbour!.clock.played = 10; window.__harbour!.place(x, z, yaw, feet); }, [x, z, yaw, feet]);
    await stand(-16, 1, 0, 1.5);
    await set({ bottles: ['b1'], lantern: true, office: true, beacon: true });
    await expect.poll(here).toEqual(['beach']);
    await set({ paraffin: true });
    await expect.poll(here).toEqual(['above', 'far', 'mud', 'near', 'stones']);

    // On the causeway with the light ahead: the nearest is held; turned round, it comes.
    await stand(-1, -28, 0, 0.3);
    await expect.poll(async () => (await member(page, 'near')).lit).toBe(true);
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath('07-causeway.png') });
    await stand(-1, -28, Math.PI, 0.3);
    await expect(page.locator('.choir-under')).toBeVisible();
    await expect(page.locator('.choir-under')).toHaveCount(0);
    expect(await health(page)).toBe(80);
    const z = await page.evaluate(() => window.__game!.getState().z);
    expect(z).toBeGreaterThan(-26.5);
    // Up on a refuge post, out of reach.
    await stand(2.3, -40, 0, 2.3);
    await page.waitForTimeout(6000);
    expect(await health(page)).toBe(80);

    // The stair: a little under two turns up, looking up the steps at the one above.
    const step = (turn: number, r: number) => ({ x: r * Math.sin(0.6 + turn), z: -96 + r * Math.cos(0.6 + turn), y: 1.5 + (3 * turn) / (Math.PI * 2) });
    const help = page.locator('.notice.help');
    const foot = step(0.05 * Math.PI * 2, 1.5);
    await stand(foot.x, foot.z, 0, foot.y + 0.2);
    await page.waitForTimeout(400);
    await expect(help).toHaveCount(0);
    const begun = step(0.4 * Math.PI * 2, 1.5);
    await stand(begun.x, begun.z, 0, begun.y + 0.2);
    await expect(help).toHaveText('Light holds them still. Keep the lantern on the one above as you climb past.');
    const p = step(2.12 * Math.PI * 2, 1.2);
    const up = await member(page, 'above');
    await page.evaluate(() => (window.__harbour!.choir.c.calm = 0));
    await stand(p.x, p.z, Math.atan2(-(up.x - p.x), -(up.z - p.z)), p.y + 0.2);
    await expect.poll(async () => (await member(page, 'above')).lit).toBe(true);
    await expect.poll(async () => (await member(page, 'below')).state).toBe('here');
    await page.screenshot({ path: info.outputPath('08-stair.png') });
    // The one below climbs to someone who only looks up. It lets go two metres down the steps, on the steps.
    await expect(page.locator('.choir-under')).toBeVisible();
    await expect(page.locator('.choir-under')).toHaveCount(0);
    expect(await health(page)).toBe(60);
    const after = await page.evaluate(() => window.__game!.getState());
    expect(after.overlap).toBeLessThan(0.01);
    expect(after.ground).toBeLessThan(p.y - 0.4);
    expect(after.ground).toBeGreaterThan(p.y - 1.6);

    await set({ lamp: true });
    await expect.poll(here).toEqual([]);
    await expect(help).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('each is heard humming while it is there, and not once it is gone', async ({ page }) => {
    const problems = watch(page);
    await enter(page);
    const hums = () => page.evaluate(() => Object.keys(window.__audio!.stats().loops).filter((k) => k.startsWith('hum')).sort());
    await expect.poll(hums).toEqual(['hum-beach']);
    await onThePier(page, 4, Math.PI);
    await expect.poll(hums).toEqual(['hum-beach', 'hum-pier', 'hum-wall']);
    await page.evaluate(() => window.__harbour!.quest.setState({ q: { ...window.__harbour!.quest.getState().q, beacon: true } }));
    await expect.poll(hums).toEqual(['hum-beach']);
    expect(problems).toEqual([]);
  });

  test('on the lowest graphics it is drawn without the textures', async ({ page }) => {
    const problems = watch(page);
    const asked: string[] = [];
    page.on('request', (r) => r.url().includes('characters/choir') && asked.push(r.url().split('/').pop()!));
    await enter(page, '&quality=low');
    await page.waitForTimeout(500);
    expect(asked.sort()).toEqual(['choir-fight.glb', 'choir.glb']);
    expect(problems).toEqual([]);
  });
});
