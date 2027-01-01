/**
 * World 2, Step A: the whole chain played in the browser with the real keys, from the gate to the ending: bottle, lantern,
 * office, beacon, the sluice wheel held for four seconds, the drained cannery, the paraffin, the tower door, the lamp's
 * valves (wrong order first), the match, the fragment and the last message. Long walks are done by placing the player (the
 * walking itself is in harbour.spec.ts); every use of E is real. Also: touch Use, drowning and Retry, Continue, and
 * World 1's records untouched and World 3 unlocked by the ending. A step log with timestamps is attached to the playthrough.
 */
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { LEVEL, PYLONS, SHELVES, TOWER } from '../../src/levels/level02/harbour.config';
import { spotOf, type SpotId } from '../../src/levels/level02/quest/quest';
import { BOTTLES, DONE, ENDING_CARDS, HINTS, LINES, OBJECTIVES, PLATE } from '../../src/levels/level02/quest/text';

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('requestfailed', (r) => problems.push(`failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}

async function finishedWorld1(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('mehdi.worlds', '[1]');
    localStorage.setItem('mehdi.level01.clock', '123');
  });
}

async function enterHarbour(page: Page, begin: string, panel = 'Play') {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(1).getByRole('button').click();
  await page.getByRole('button', { name: panel }).click();
  await expect(page.getByRole('heading', { name: 'The Drowned Lighthouse' })).toBeVisible();
  await page.getByRole('button', { name: begin }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
}

const quest = (page: Page) => page.evaluate(() => window.__harbour!.quest.getState().q);

/** Stands the player at a spot, on its floor. */
async function standAt(page: Page, id: SpotId) {
  const s = spotOf(id);
  await page.evaluate(([x, z, level]) => window.__harbour!.place(x, z, 0, level + 0.3), [s.x + 0.15, s.z + 0.15, s.level]);
  await expect(page.locator('.prompt')).toContainText(s.prompt);
}

// W2_VIDEO=1 records every test of this file (for the review); the normal run does not.
if (process.env.W2_VIDEO) test.use({ video: { mode: 'on', size: { width: 1280, height: 720 } } });

test.describe('World 2 Step A, desktop playthrough', () => {
  test('from the gate to the ending with real E presses', async ({ page }, info) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    const t0 = Date.now();
    const log: string[] = [];
    const step = async (what: string) => {
      const q = await quest(page);
      const line = `${((Date.now() - t0) / 1000).toFixed(1)}s  ${what}  | objective: ${await page.locator('.objective').textContent({ timeout: 300 }).catch(() => '(none)')}  | ${JSON.stringify(q)}`;
      log.push(line);
    };
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await page.mouse.move(640, 360);
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[0]);
    await step('at the gate');

    // 1. The cliff road's message. Required: until it is read the lantern is not offered.
    const lantern = spotOf('lantern');
    await page.evaluate(([x, z, g]) => window.__harbour!.place(x, z, 0, g), [lantern.x, lantern.z, lantern.level + 0.3]);
    await page.waitForTimeout(600);
    await expect(page.locator('.prompt')).toHaveCount(0);
    await standAt(page, 'b1');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toContainText("Mehdi,");
    await expect(page.locator('.bottle-card')).toContainText('Don\'t follow the voices. Follow the light.');
    await page.screenshot({ path: info.outputPath('01-bottle-1.png') });
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toHaveCount(0);
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[1]);
    await step('message 1 read');

    // 2. The boathouse: the lantern, and the optional message.
    await standAt(page, 'lantern');
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await quest(page)).lantern).toBe(true);
    await standAt(page, 'b2');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toContainText('someone to return');
    await page.keyboard.press('Space');
    await expect(page.locator('.bottle-card')).toHaveCount(0);
    await step('lantern taken, message 2 read');

    // 3. The log on the office desk, then the office: the first safe room, and the first save.
    expect(await page.evaluate(() => localStorage.getItem('mehdi.level02'))).toBeNull();
    await standAt(page, 'page');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toContainText(LINES.sluiceClue);
    await expect(page.locator('.bottle-card h3')).toHaveText("Harbourmaster's log");
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toHaveCount(0);
    await page.evaluate(() => window.__harbour!.place(12, -3.5, 0, 1.5));
    await expect.poll(async () => (await quest(page)).office).toBe(true);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.level02') ?? 'null')?.checkpoint.id)).toBe('C2');
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[3]);
    await step('office reached, saved at C2');

    // 4. The quay beacon.
    await standAt(page, 'beacon');
    // Held for seven seconds. Nobody comes: how they press him here is tested in harbour-choir.spec.ts.
    await page.evaluate(() => window.__harbour!.choir.c.members.forEach((m) => Object.assign(m, { state: 'gone', left: 99 })));
    await page.keyboard.down('KeyE');
    await expect.poll(async () => (await quest(page)).beacon).toBe(true);
    await page.keyboard.up('KeyE');
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[4]);
    await page.screenshot({ path: info.outputPath('02-beacon.png') });
    await step('beacon lit');

    // 5. The cannery is flooded: no paraffin yet. The wheel is held for four seconds at low tide to drain it.
    await page.evaluate(() => (window.__harbour!.clock.played = 5));
    await standAt(page, 'wheel');
    await expect(page.locator('.prompt')).toContainText('hold');
    await page.keyboard.down('KeyE');
    await expect(page.locator('.bell-bar')).toBeVisible();
    await page.screenshot({ path: info.outputPath('03-wheel-hold.png') });
    await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().sluiceShut), { timeout: 15_000 }).toBe(true);
    await page.keyboard.up('KeyE');
    await step('sluice shut at low tide');
    // It drains over twenty seconds; the player waits at the head of the steps (the pool is deep to swim in until then), then
    // goes down to the paraffin.
    await page.evaluate(() => window.__harbour!.place(-16, 1, 0, 1.5));
    await page.waitForTimeout(23_000);
    await page.evaluate(([x, z, g]) => window.__harbour!.place(x, z, 0, g), [-16, -11, LEVEL.pool + 0.3]);
    await expect(page.locator('.prompt')).toContainText(spotOf('paraffin').prompt, { timeout: 10_000 });
    await page.screenshot({ path: info.outputPath('04-cannery-drained.png') });
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await quest(page)).paraffin).toBe(true);
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[5]);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.level02') ?? 'null')?.checkpoint.id)).toBe('C3');
    await step('cannery drained, paraffin taken, saved at C3');

    // 6. The causeway, then the cottage on the island.
    await page.evaluate(() => (window.__harbour!.clock.played = 20));
    await page.evaluate(([g]) => window.__harbour!.place(16, -84, Math.PI / 2, g), [LEVEL.island + 0.3]);
    await expect.poll(async () => (await quest(page)).cottage).toBe(true);
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[6]);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.level02') ?? 'null')?.checkpoint.id)).toBe('C4');
    await step('island reached, saved at C4');

    // 7. The optional message by the tower, then through the door (open now that there is fuel).
    await standAt(page, 'b3');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toContainText('keep the light');
    await page.keyboard.press('KeyE');
    const doorZ = TOWER.z + TOWER.radius;
    await page.evaluate(([x, z, g]) => window.__harbour!.place(x, z, 0, g), [0, doorZ + 2, LEVEL.island + 0.3]);
    await page.keyboard.down('KeyW');
    await expect.poll(async () => page.evaluate(() => window.__game!.getState().z), { timeout: 30_000 }).toBeLessThan(doorZ - 0.8);
    await page.keyboard.up('KeyW');
    await step('through the tower door');

    // 8. The lamp room. The plate first, then the valves in the wrong order: the lamp flares and starts again, with no harm.
    await standAt(page, 'plate');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toContainText(PLATE);
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toHaveCount(0);
    const health = await page.evaluate(() => window.__vitals!.getState().v.health);
    await standAt(page, 'vaporiser');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.lamp-flare')).toBeVisible();
    await page.screenshot({ path: info.outputPath('05-flare.png') });
    expect((await quest(page)).valves).toEqual([]);
    expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBeGreaterThanOrEqual(health);
    await step('wrong order, flare');
    for (const id of ['air', 'feed', 'vaporiser'] as const) {
      await standAt(page, id);
      await page.keyboard.press('KeyE');
      await expect.poll(async () => (await quest(page)).valves).toContain(id);
    }
    await standAt(page, 'match');
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await quest(page)).lamp).toBe(true);
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[7]);
    await page.screenshot({ path: info.outputPath('06-lamp-lit.png') });
    await step('lamp lit');

    // 9. Outside, the Undertow. Six lamps are taken from it with the key held: two in the jammed lamp's strip, two as the beam comes
    // round, and two by lamps set on the bronze posts. Its attacks have a spec of their own, and are kept off here.
    const undertow = () => page.evaluate(() => window.__harbour!.undertow.f);
    const put = (x: number, z: number, yaw = 0) => page.evaluate(([x, z, yaw]) => window.__harbour!.place(x, z, yaw, 1.8), [x, z, yaw]);
    await page.evaluate((g) => window.__harbour!.place(0, -91.5, Math.PI, g), LEVEL.island + 0.3);
    for (const taken of [1, 2, 3, 4, 5, 6]) {
      await expect.poll(async () => (await undertow()).state, { timeout: 40_000 }).toBe('up');
      await page.evaluate(() => void (window.__harbour!.undertow.f.next = 99));
      await expect(page.locator('.notice')).toHaveText(HINTS[taken <= 2 ? 'strip' : taken <= 4 ? 'beam' : 'set']);
      if (taken <= 2) {
        // The far side of the strip from it.
        await page.evaluate(() => {
          const { f } = window.__harbour!.undertow;
          const [bx, bz] = [-10.9, -90.9];
          const a = Math.atan2(bz - f.z, bx - f.x);
          window.__harbour!.place(Math.max(-23, bx + Math.cos(a) * 6), Math.min(-79, Math.max(-109, bz + Math.sin(a) * 6)), 0, 1.8);
        });
      } else if (taken <= 4) {
        // Near it, until the beam comes round.
        await put(-14, -100);
      } else {
        // Below while the lamp is set, then up again some way from the post.
        const post = PYLONS[1];
        await page.evaluate(() => void Object.assign(window.__harbour!.undertow.f, { state: 'below', left: 60 }));
        await put(post.x, post.z + 1.2);
        await expect(page.locator('.prompt')).toContainText('Set the lamp');
        await page.keyboard.down('KeyE');
        await expect(page.getByRole('progressbar', { name: 'Setting' })).toBeVisible();
        await expect.poll(async () => (await undertow()).posts[1], { timeout: 20_000 }).toBe(true);
        await page.keyboard.up('KeyE');
        await expect(page.locator('.notice')).toHaveText(HINTS.post);
        await page.evaluate(([x, z]) => void Object.assign(window.__harbour!.undertow.f, { state: 'up', next: 99, x, z }), [post.x, post.z + 9]);
        await page.evaluate(([x, z]) => {
          const { f } = window.__harbour!.undertow;
          const a = Math.atan2(z - f.z, x - f.x);
          window.__harbour!.place(x + Math.cos(a) * 2, z + Math.sin(a) * 2, 0, 1.8);
        }, [post.x, post.z]);
      }
      await expect.poll(async () => (await undertow()).state, { timeout: 40_000, intervals: [50] }).toBe('held');
      const { x, z } = await undertow();
      // Beside it, on the side away from whatever post or wall is near.
      const side = taken > 4 ? Math.atan2(x - PYLONS[1].x, z - PYLONS[1].z) : Math.atan2(x - TOWER.x, z - TOWER.z);
      await put(x + Math.sin(side) * 1.5, z + Math.cos(side) * 1.5, side);
      await expect(page.locator('.prompt')).toContainText('Take the lamp');
      await expect(page.locator('.notice')).toHaveText(HINTS.held);
      if (taken % 2) await page.screenshot({ path: info.outputPath(`06b-undertow-held-${taken}.png`) });
      await page.keyboard.down('KeyE');
      await expect.poll(async () => (await quest(page)).taken).toBe(taken);
      await page.keyboard.up('KeyE');
      if (taken % 2 === 0) expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.level02')!).checkpoint)).toMatchObject({ id: 'C5', q: { taken } });
    }
    // The closing scene, with nothing else on the screen; the lamp lights itself again, and then the way up is open.
    await expect.poll(async () => (await undertow()).state).toBe('drawn');
    await expect(page.locator('.objective')).toHaveCount(0);
    await page.waitForTimeout(8000);
    await page.screenshot({ path: info.outputPath('06c-closing.png') });
    await expect.poll(async () => (await undertow()).state, { timeout: 60_000 }).toBe('over');
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[8]);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.objectives li').nth(7)).toHaveClass(/done/);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.notice')).toHaveCount(0);
    await step('six lamps taken back');

    // 10. The fragment is found; the last message ends the level.
    await standAt(page, 'fragment');
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await quest(page)).fragment).toBe(true);
    await standAt(page, 'b4');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toContainText('Please don\'t stop looking.');
    await page.screenshot({ path: info.outputPath('07-bottle-4.png') });
    await step('fragment found, message 4 open');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.cinematic.card.ending')).toContainText(ENDING_CARDS[0]);
    await page.screenshot({ path: info.outputPath('08-ending-card.png') });
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.locator('.cinematic.card.ending')).toContainText(ENDING_CARDS[1]);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: DONE.title })).toBeVisible();
    await expect(page.getByText(DONE.note)).toBeVisible();
    await expect(page.locator('.summary')).toContainText(`Messages read4 / ${Object.keys(BOTTLES).length}`);
    await page.screenshot({ path: info.outputPath('09-summary.png') });
    await step('ending shown');

    // World 2 is recorded as finished, which unlocks World 3. Its save is gone and World 1 is untouched.
    const keys = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    expect(keys['mehdi.level02']).toBeUndefined();
    expect(keys['mehdi.worlds']).toBe('[1,2]');
    expect(keys['mehdi.level01.clock']).toBe('123');
    expect(Object.keys(keys).filter((k) => /fragment|campaign/i.test(k))).toEqual([]);
    await page.getByRole('button', { name: 'World selection' }).click();
    await expect(page.locator('.worlds li').nth(2).getByRole('button')).toBeEnabled();
    await expect(page.locator('.worlds li').nth(3).getByRole('button')).toBeDisabled();
    await expect(page.locator('.campaign')).toContainText('Key fragments 2 / 7');
    await step('World 3 unlocked, two fragments');

    writeFileSync(info.outputPath('step-log.txt'), log.join('\n') + '\n');
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 Step A, drowning and Continue', () => {
  test('a drowned swimmer retries from the office, and Continue picks the save up after a reload', async ({ page }) => {
    test.setTimeout(180_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await page.evaluate(() => window.__harbour!.place(12, -3.5, 0, 1.5));
    await expect.poll(async () => (await quest(page)).office).toBe(true);
    // High tide, open sea, almost no health: it ends quickly.
    await page.evaluate(() => {
      window.__harbour!.clock.played = 160;
      window.__vitals!.getState().reset(6);
      window.__harbour!.place(25, -40, 0, 0.5);
    });
    await expect(page.getByRole('heading', { name: 'YOU DROWNED' })).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
    const s = await page.evaluate(() => ({ q: window.__harbour!.quest.getState().q, x: window.__game!.getState().x, health: window.__vitals!.getState().v.health, played: window.__harbour!.clock.played }));
    expect(s.q.office).toBe(true);
    expect(Math.abs(s.x - 12)).toBeLessThan(1);
    expect(s.health).toBeGreaterThanOrEqual(50);
    expect(s.played).toBeLessThan(100);
    await expect(page.locator('.tide')).toContainText('Low tide');

    await page.goto('/?debug');
    await page.getByRole('button', { name: 'Worlds' }).click();
    await page.locator('.worlds li').nth(1).getByRole('button').click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__harbour);
    expect((await quest(page)).office).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('mehdi.worlds'))).toBe('[1]');
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 Step A, bandages', () => {
  test('a shelf gives one, H uses it, and it is kept at the next checkpoint', async ({ page }, info) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    const health = () => page.evaluate(() => window.__vitals!.getState().v.health);
    await expect(page.locator('.kits')).toHaveText('Bandages 0');
    await page.keyboard.press('KeyH');
    // Every shelf can be stood at and searched. The prompt goes with the bandage.
    for (const [i, s] of SHELVES.entries()) {
      const spot = spotOf(s.id);
      await page.evaluate(([x, z, yaw, g]) => window.__harbour!.place(x, z, yaw, g), [spot.x + 0.3 * Math.sin(s.yaw), spot.z + 0.3 * Math.cos(s.yaw), s.yaw, s.level + 0.3]);
      await expect(page.locator('.prompt')).toContainText('Take the bandage');
      if (i === 0) {
        await page.waitForTimeout(400);
        await page.screenshot({ path: info.outputPath('shelf.png') });
      }
      await page.keyboard.press('KeyE');
      if (i === 0) {
        await page.waitForTimeout(300);
        await page.screenshot({ path: info.outputPath('shelf-taken.png') });
      }
      await expect(page.locator('.kits')).toContainText(`Bandages ${i + 1}`);
      await expect(page.locator('.prompt')).toHaveCount(0);
    }
    // Unhurt, it is not wasted; hurt, +40.
    await page.keyboard.press('KeyH');
    await expect(page.locator('.kits')).toHaveText('Bandages 6');
    await page.evaluate(() => window.__vitals!.getState().reset(35));
    await expect(page.locator('.kits')).toContainText('press H');
    await page.keyboard.press('KeyH');
    await expect.poll(health).toBe(75);
    await expect(page.locator('.kits')).toContainText('Bandages 5');
    await expect(page.locator('.notice')).toHaveText('Bandaged: +40 health');
    expect(problems).toEqual([]);
  });
});

/** Mean brightness (0-255) of the middle of the picture: clear of the HUD, and above Mehdi's hands and what they hold. */
async function brightness(page: Page): Promise<number> {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const x = Math.floor(img.width * 0.2);
    const y = Math.floor(img.height * 0.2);
    const w = Math.floor(img.width * 0.5);
    const h = Math.floor(img.height * 0.25);
    const px = g.getImageData(x, y, w, h).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    return sum / (px.length / 4);
  }, png);
}

test.describe('World 2 Step A, what the game tells you', () => {
  test('the objective goes quiet and the map brings it back; a prompt needs you to face the thing', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await page.mouse.move(640, 360);
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[0]);
    // It stays for a few seconds, then goes quiet.
    await expect(page.locator('.objective')).toHaveCount(0, { timeout: 20_000 });
    // The map always has it, and shows no pins to a player who is not stuck.
    await page.keyboard.press('KeyM');
    await expect(page.locator('.harbour-map')).toBeVisible();
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[0]);
    await expect(page.locator('.map-pin')).toHaveCount(0);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.objective')).toHaveCount(0);

    // Two metres from the message: facing it there is a prompt, looking away there is none.
    const b1 = spotOf('b1');
    const stand = (yaw: number) => page.evaluate(([x, z, g, y]) => window.__harbour!.place(x, z, y, g + 1.2), [b1.x, b1.z + 2, b1.level, yaw]);
    await stand(0);
    await expect(page.locator('.prompt')).toContainText(b1.prompt);
    await stand(Math.PI);
    await expect(page.locator('.prompt')).toHaveCount(0);
    // Pressing E facing away reads nothing.
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(300);
    await expect(page.locator('.bottle-card')).toHaveCount(0);
    await stand(0);
    await expect(page.locator('.prompt')).toBeVisible();
    await page.keyboard.press('KeyE');
    await expect(page.locator('.bottle-card')).toBeVisible();
    // And when the objective changes it speaks again.
    await page.keyboard.press('KeyE');
    await expect(page.locator('.objective')).toHaveText(OBJECTIVES[1]);
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 Step A, the tide clock', () => {
  test('starts when the player comes down into the harbour; the dial counts to the next low and pulses as the window closes', async ({ page }, info) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await page.mouse.move(640, 360);
    // On the cliff road the tide waits: the first low is not spent there.
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => window.__harbour!.clock.played)).toBe(0);
    await expect(page.locator('.tide')).toContainText('Low tide 1:40');
    // Down in the harbour it runs.
    await page.evaluate(() => window.__harbour!.place(0, 20, 0, 1.5));
    await expect.poll(() => page.evaluate(() => window.__harbour!.clock.played), { timeout: 10_000 }).toBeGreaterThan(1);
    const dial = page.locator('.tide');
    // Early in the low: open, not urgent, no "low in".
    await page.evaluate(() => (window.__harbour!.clock.played = 30));
    await expect(dial).toHaveAttribute('data-urgent', 'false');
    await expect(dial).not.toContainText('low in');
    // Late in the low: the window is closing.
    await page.evaluate(() => (window.__harbour!.clock.played = 90));
    await expect(dial).toHaveAttribute('data-urgent', 'true');
    await page.screenshot({ path: info.outputPath('tide-urgent.png') });
    // High tide: shut, and the dial says when it opens again.
    await page.evaluate(() => (window.__harbour!.clock.played = 160));
    await expect(dial).toHaveAttribute('data-urgent', 'false');
    await expect(dial).toContainText('High tide');
    await expect(dial).toContainText('low in');
    await page.screenshot({ path: info.outputPath('tide-high.png') });
    expect(problems).toEqual([]);
  });
});

test.describe('World 2 Step A, the night', () => {
  test('the harbour is dark but readable before the lantern; the lantern and the beacon each make it brighter', async ({ page }) => {
    test.setTimeout(120_000);
    const problems = watch(page);
    await finishedWorld1(page);
    await enterHarbour(page, 'Click to enter');
    await page.mouse.move(640, 360);
    const look = async (x: number, z: number, yaw: number, feet: number, q: object) => {
      await page.evaluate(([px, pz, py, pf, pq]) => {
        const h = window.__harbour!;
        h.quest.setState({ q: { ...h.quest.getState().q, ...(pq as object) } });
        h.place(px as number, pz as number, py as number, pf as number);
      }, [x, z, yaw, feet, q]);
      await page.waitForTimeout(900);
      return brightness(page);
    };
    const base = { bottles: ['b1'] as string[], lantern: false, beacon: false };
    // The street at the harbour, facing the boathouse, with nothing carried.
    const dark = await look(24, -9, Math.PI / 2, 1.5, base);
    const lantern = await look(24, -9, Math.PI / 2, 1.5, { ...base, lantern: true });
    // The quay facing the beacon, lantern in hand, unlit and then lit.
    const unlit = await look(6, -26, 0, 1.5, { ...base, lantern: true });
    const lit = await look(6, -26, 0, 1.5, { ...base, lantern: true, beacon: true });
    // An arm's length from the office's plaster, lantern in hand: lit, and not washed out.
    const wall = await look(15, -4, -Math.PI / 2, 1.3, { ...base, lantern: true });
    test.info().annotations.push({ type: 'brightness', description: JSON.stringify({ dark, lantern, unlit, lit, wall }) });
    // Night, not black and not day.
    expect(dark).toBeGreaterThan(4);
    expect(dark).toBeLessThan(70);
    expect(lantern).toBeGreaterThan(dark + 3);
    expect(lit).toBeGreaterThan(unlit + 10);
    expect(wall).toBeGreaterThan(60);
    expect(wall).toBeLessThan(140);
    expect(problems).toEqual([]);
  });
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test.describe(`World 2 Step A, touch ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the Use button appears at a spot, reads a message, and holds the sluice wheel', async ({ page }, info) => {
      test.setTimeout(180_000);
      const problems = watch(page);
      await finishedWorld1(page);
      await enterHarbour(page, 'Tap to begin');
      const use = page.getByRole('button', { name: 'Use', exact: true });
      await expect(use).toHaveCount(0);
      await standAt(page, 'b1');
      await expect(use).toBeVisible();
      await page.screenshot({ path: info.outputPath('touch-use.png') });
      await use.tap();
      await expect(page.locator('.bottle-card')).toBeVisible();
      await page.screenshot({ path: info.outputPath('touch-card.png') });
      await page.locator('.bottle-card').tap();
      await expect(page.locator('.bottle-card')).toHaveCount(0);
      await expect(page.locator('.objective')).toHaveText(OBJECTIVES[1]);
      // The wheel is held: pointer down, four seconds, pointer up.
      await page.evaluate(() => (window.__harbour!.clock.played = 5));
      await standAt(page, 'wheel');
      await expect(use).toBeVisible();
      await use.dispatchEvent('pointerdown');
      await expect(page.locator('.bell-bar')).toBeVisible();
      await expect.poll(() => page.evaluate(() => window.__harbour!.quest.getState().sluiceShut), { timeout: 15_000 }).toBe(true);
      await use.dispatchEvent('pointerup');
      // Hurt, with a bandage: the Heal button shows beside Use.
      await page.evaluate(() => {
        const h = window.__harbour!.quest;
        h.setState({ q: { ...h.getState().q, shelves: ['k-chapel'] } });
        window.__vitals!.getState().reset(50);
      });
      const heal = page.getByRole('button', { name: 'Heal 1' });
      await expect(heal).toBeVisible();
      await page.screenshot({ path: info.outputPath('touch-heal.png') });
      // The Use button is clear of the other buttons.
      const boxes = await page.locator('.touch-button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, r.left, r.top, r.right, r.bottom] as const; }));
      const u = boxes.find((b) => b[0] === 'Use');
      if (u) for (const b of boxes) if (b !== u) expect(b[1] >= u[3] || b[3] <= u[1] || b[2] >= u[4] || b[4] <= u[2], `${b[0]} overlaps Use`).toBe(true);
      const h = boxes.find((b) => b[0] === 'Heal 1')!;
      expect(h[2]).toBeGreaterThanOrEqual(0);
      for (const b of boxes) if (b !== h) expect(b[1] >= h[3] || b[3] <= h[1] || b[2] >= h[4] || b[4] <= h[2], `${b[0]} overlaps Heal`).toBe(true);
      await heal.tap();
      await expect(heal).toHaveCount(0);
      expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(90);
      expect(problems).toEqual([]);
    });
  });
}

test("Mehdi's hands: empty, the lantern taken, the wheel, the can, the can poured out and the fragment", async ({ page }, info) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await finishedWorld1(page);
  await enterHarbour(page, 'Click to enter');
  const hands = () => page.evaluate(() => window.__carry!());
  await expect.poll(async () => (await hands()).right).toBe('idle');
  expect((await hands()).holds).toEqual({ left: false, right: false });

  // The lantern: the right hand goes out for it, and it stays in that hand. The first message has to be read before it.
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, bottles: ['b1'] } })));
  await standAt(page, 'lantern');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await hands()).right, { intervals: [30] }).toBe('pickup');
  await page.screenshot({ path: info.outputPath('arms-1-taking.png') });
  await expect.poll(async () => (await hands()).right).toBe('carry_idle');
  const held = await hands();
  expect(held.holds).toEqual({ left: false, right: true });
  expect(held.left).toBe('free_idle');
  // On the screen: to the right of the middle, below it, and not off the edge.
  expect(held.hands.right[0]).toBeGreaterThan(0.55);
  expect(held.hands.right[0]).toBeLessThan(0.95);
  expect(held.hands.right[1]).toBeGreaterThan(0.5);
  expect(held.hands.right[1]).toBeLessThan(0.75);

  // The wheel, held: the left hand keeps at it, the lantern stays up.
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, bottles: ['b1', 'b2'], office: true, beacon: true } })));
  await standAt(page, 'wheel');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await hands()).left, { intervals: [30] }).toBe('interact');
  await page.waitForTimeout(1500);
  await expect.poll(async () => (await hands()).left, { intervals: [30] }).toBe('interact');
  expect((await hands()).right).toBe('carry_idle');
  await page.keyboard.up('KeyE');

  // The can, in the left hand, walking and running, and through a blow.
  await page.evaluate(() => {
    const h = window.__harbour!;
    h.quest.setState((s) => ({ q: { ...s.q, paraffin: true } }));
    h.place(12, -11, 1.5);
  });
  await expect.poll(async () => (await hands()).holds).toEqual({ left: true, right: true });
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await hands()).left).toBe('carry_walk');
  await page.keyboard.down('ShiftLeft');
  await expect.poll(async () => (await hands()).right).toBe('carry_run');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: info.outputPath('arms-2-can.png') });

  // Poured: the hand is empty again.
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, valves: ['air', 'feed'] } })));
  await expect.poll(async () => (await hands()).holds).toEqual({ left: false, right: true });

  // The fragment, held up in the left hand.
  await page.evaluate(() => window.__harbour!.quest.setState((s) => ({ q: { ...s.q, lamp: true, taken: 6, fragment: true } })));
  await expect.poll(async () => (await hands()).left).toBe('piece_idle');
  const found = await hands();
  expect(found.holds).toEqual({ left: true, right: true });
  expect(found.hands.left[0]).toBeGreaterThan(0.2);
  expect(found.hands.left[0]).toBeLessThan(0.45);
  await page.screenshot({ path: info.outputPath('arms-3-fragment.png') });
  expect(problems).toEqual([]);
});

test('Space closes a message and he does not jump; with none open he does', async ({ page }) => {
  const problems = watch(page);
  await page.addInitScript(() => localStorage.setItem('mehdi.worlds', '[1]'));
  await enterHarbour(page, 'Click to enter');
  await standAt(page, 'b1');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.bottle-card')).toBeVisible();
  /** How far he rises above where he stands, over the jump's length, from before the key is pressed. */
  const spaceLifts = async () => {
    const rise = page.evaluate(async () => {
      const y = () => window.__game!.getState().y;
      const from = y();
      let most = 0;
      for (const end = performance.now() + 900; performance.now() < end;) { await new Promise(requestAnimationFrame); most = Math.max(most, y() - from); }
      return most;
    });
    await page.keyboard.press('Space');
    return rise;
  };
  expect(await spaceLifts()).toBeLessThan(0.05);
  await expect(page.locator('.bottle-card')).toHaveCount(0);
  expect(await spaceLifts()).toBeGreaterThan(0.2);
  expect(problems).toEqual([]);
});
