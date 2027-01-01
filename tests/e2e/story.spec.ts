/**
 * The whole story in a real browser, with keys on desktop and with fingers on a
 * phone-sized screen. The player is placed next to each object rather than
 * walked there (tests/unit/interaction.test.ts proves the walking).
 */
import { expect, test, type CDPSession, type Page, type TestInfo } from '@playwright/test';
import { POINTS } from '../../src/core/combat/score';
import { handsFree } from './hands';

type Target = NonNullable<Window['__spots']>[number]['id'];

const story = (page: Page) => page.evaluate(() => window.__story!.getState().story);
const spoken = (page: Page) =>
  page.evaluate(() => {
    const d = window.__story!.getState().dialogue;
    return [d.current, ...d.queue];
  });

/** SHOTS=<dir> keeps the pictures; otherwise they go with the test output. */
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({
    path: process.env.SHOTS ? `${process.env.SHOTS}/${page.viewportSize()!.width}-${name}.png` : info.outputPath(`${name}.png`),
  });

/** Stands somewhere the game itself offers the target, facing it. */
async function standAt(page: Page, id: Target) {
  for (const distance of [1.3, 1.7, 2.1, 1.0]) {
    for (let step = 0; step < 16; step++) {
      const found = await page.evaluate(
        async ({ id, distance, angle }) => {
          const s = window.__spots!.find((s) => s.id === id)!;
          const x = s.x + Math.sin(angle) * distance;
          const z = s.z + Math.cos(angle) * distance;
          const eye = 1.65;
          window.__game!.setPose(x, z, Math.atan2(x - s.x, z - s.z), Math.atan2(s.y - eye, distance));
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const p = window.__game!.getState();
          return Math.hypot(p.x - x, p.z - z) < 0.01 && window.__story!.getState().target === id;
        },
        { id, distance, angle: (step / 16) * Math.PI * 2 },
      );
      if (found) return;
    }
  }
  throw new Error(`Nowhere to stand for ${id}`);
}

async function playThrough(
  page: Page,
  info: TestInfo,
  controls: {
    use: () => Promise<void>;
    /** Presses and keeps hold of the use button; the bell is rung by holding. */
    holdDown: () => Promise<void>;
    holdUp: () => Promise<void>;
    torch: () => Promise<void>;
    skip: () => Promise<void>;
  },
  start: string,
) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  const began = Date.now();
  const act = async (id: Target) => {
    const before = Date.now();
    await standAt(page, id);
    const stood = Date.now();
    await controls.use();
    await handsFree(page);
    const at = ((Date.now() - began) / 1000).toFixed(0);
    console.log(`${at}s ${id}: stood in ${stood - before} ms, pressed in ${Date.now() - stood} ms`);
  };

  await page.goto('/?debug');
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: start }).click();
  await expect(page.getByText('MEHDI: THE SEVEN WORLDS').first()).toBeVisible();
  await shot(page, info, '01-title-card');
  await expect(page.getByText('Somewhere beyond the silence...')).toBeVisible({ timeout: 40_000 });
  await shot(page, info, '02-narration');
  await controls.skip();
  await expect(page.locator('.objective')).toContainText('Find a light');

  await act('flashlight');
  await expect.poll(async () => (await story(page)).flashlightOn).toBe(true);
  await shot(page, info, '03-flashlight');
  await controls.torch();
  await expect.poll(async () => (await story(page)).flashlightOn).toBe(false);
  await controls.torch();

  await act('generator');
  await expect.poll(() => spoken(page)).toContain('gen.missing1');
  await act('radio');
  await expect.poll(async () => (await story(page)).radioHeard).toBe(true);
  await expect(page.locator('.subtitle')).toContainText('Caretaker', { timeout: 60_000 });
  await shot(page, info, '04-radio');
  await act('fuse');
  await expect(page.locator('.objective')).toContainText('(1/3)');

  // Leave the page part-way through, then carry on from the checkpoint.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: start }).click();
  await page.waitForFunction(() => window.__spots && window.__story?.getState().story.radioHeard);
  expect((await story(page)).items).toEqual(['flashlight', 'fuse']);
  await expect(page.locator('.objective')).toContainText('(1/3)');

  await act('canister');
  await act('gear');
  await expect.poll(async () => (await story(page)).items.length).toBe(4);
  await shot(page, info, '05-components');

  await act('church-door');
  await expect.poll(() => spoken(page)).toContain('church.locked');
  expect((await story(page)).churchOpen).toBe(false);

  for (let i = 1; i <= 3; i++) {
    await act('generator');
    await expect.poll(async () => (await story(page)).installed.length).toBe(i);
  }
  expect((await story(page)).generatorOn).toBe(false);
  await shot(page, info, '06-generator-ready');
  await act('generator');
  await expect.poll(async () => (await story(page)).generatorOn).toBe(true);
  await page.waitForTimeout(600);
  await shot(page, info, '07-power');

  await act('key');
  await act('church-door');
  await expect.poll(async () => (await story(page)).churchOpen).toBe(true);
  await page.waitForTimeout(1200);
  await shot(page, info, '08-church-open');
  await act('note');
  await expect(page.locator('.subtitle')).toContainText('Note:', { timeout: 60_000 });
  await shot(page, info, '09-note');

  // The bell is not rung by a press: it has to be held, and the bar fills as it is.
  await standAt(page, 'bell');
  await expect(page.locator('.objective')).toContainText('Ring the bell');
  await controls.use();
  expect((await story(page)).bellProgress, 'a tap must not ring the bell').toBe(0);
  expect((await story(page)).bellRung).toBe(false);
  await controls.holdDown();
  await expect(page.locator('.bell-bar')).toContainText('Ringing', { timeout: 10_000 });
  await page.waitForTimeout(2500);
  await shot(page, info, '10-bell-ringing');
  const partway = (await page.evaluate(() => window.__bell!.getState().progress));
  expect(partway).toBeGreaterThan(0.1);
  expect(partway).toBeLessThan(1);
  await expect.poll(async () => (await story(page)).bellRung, { timeout: 30_000 }).toBe(true);
  await controls.holdUp();
  await expect(page.locator('.notice')).toContainText('The bell tolls');
  await shot(page, info, '11-bell-rung');
  await expect(page.locator('.objective')).toContainText('Take the key fragment');

  await act('fragment');
  await expect.poll(async () => (await story(page)).complete).toBe(true);
  // The message, a card at a time, word for word.
  for (const line of ['She is still alive.', 'Seven worlds separate you.', 'Find the seven fragments, Mehdi.', "But the Keeper knows you're coming."]) {
    await expect(page.locator('.cinematic.ending')).toContainText(line, { timeout: 15_000 });
    await page.waitForTimeout(1500);
    await shot(page, info, `12-ending-${line.slice(0, 4).trim().toLowerCase()}`);
  }
  await expect(page.getByRole('heading', { name: 'LEVEL COMPLETE' })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('3 / 3')).toBeVisible();
  await expect(page.getByText('Discovered')).toBeVisible();
  // Six finds at 100, the radio and the note at 100, four objectives at 200, and the level at 500.
  // The Watcher may notice him while his hands are busy; this run then leaves it behind, which is worth points too.
  const escaped = await page.evaluate(() => window.__score!.getState().score.given.includes('escape:watcher'));
  await expect(page.getByText('Best score').locator('xpath=preceding-sibling::dd[1]')).toHaveText(String(2100 + (escaped ? POINTS.escape : 0)));
  await page.waitForTimeout(2100);
  await shot(page, info, '13-complete');
  // The mouse was locked while playing; it has to be free again to press this.
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  await page.getByRole('button', { name: 'Continue' }).click({ timeout: 15_000 });
  await expect(page.getByText('More worlds await.')).toBeVisible();
  await page.getByRole('button', { name: 'World selection' }).click();
  await expect(page.locator('.worlds li')).toHaveCount(7);
  // World 2 is unlocked and named, and can be played. Worlds 3 to 7 stay locked.
  await expect(page.locator('.worlds button:disabled')).toHaveCount(5);
  await expect(page.locator('.worlds li').first()).toContainText('Completed');
  await expect(page.locator('.worlds li').nth(1)).toContainText('The Drowned Lighthouse');
  await expect(page.locator('.worlds li').nth(1)).not.toContainText('Being built');
  await expect(page.getByText('Key fragments 1 / 7')).toBeVisible();
  // What World 2 will start with: this run never took the pipe or a gun.
  const campaign = await page.evaluate(() => JSON.parse(localStorage.getItem('mehdi.campaign') ?? 'null'));
  expect(campaign?.carry?.['1']).toEqual({ pipe: false, handgun: null, rifle: null });
  await shot(page, info, '14-worlds');
  await page.locator('.worlds li').nth(1).getByRole('button').click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByText('This world is still being built.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.worlds li')).toHaveCount(7);
  expect(problems).toEqual([]);
}

test('the story can be finished with keyboard and mouse', async ({ page }, info) => {
  test.setTimeout(600_000);
  await playThrough(
    page,
    info,
    {
      use: () => page.keyboard.press('KeyE'),
      holdDown: () => page.keyboard.down('KeyE'),
      holdUp: () => page.keyboard.up('KeyE'),
      torch: () => page.keyboard.press('KeyF'),
      skip: () => page.keyboard.press('Space'),
    },
    'Click to enter',
  );
});

/** Presses a button with a second finger while the first holds the joystick. */
async function secondFinger(page: Page, cdp: CDPSession, name: string) {
  const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
  const stick = { x: 120, y: 250, id: 1 };
  const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick, finger] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Subtitles, objective and prompt must never sit under a button. */
async function overlaps(page: Page) {
  return page.evaluate(() => {
    const boxes = (selector: string) => [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect());
    const text = boxes('.subtitle, .vitals, .objective, .prompt, .notice');
    return boxes('.touch-button').filter((b) =>
      text.some((t) => t.left < b.right && b.left < t.right && t.top < b.bottom && b.top < t.bottom),
    ).length;
  });
}

for (const [label, viewport] of [
  ['844x390', { width: 844, height: 390 }],
  ['667x375', { width: 667, height: 375 }],
] as const) {
  test.describe(`touch ${label}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the story can be finished with fingers only', async ({ page }, info) => {
      test.setTimeout(600_000);
      const cdp = await page.context().newCDPSession(page);
      let presses = 0;
      await playThrough(
        page,
        info,
        {
          use: async () => {
            expect(await overlaps(page), 'text under a button').toBe(0);
            await expect(page.getByRole('button', { name: 'Use', exact: true })).toBeInViewport({ ratio: 1 });
            // Alternate between a lone tap and a tap while steering.
            if (presses++ % 2) await secondFinger(page, cdp, 'Use');
            else await page.getByRole('button', { name: 'Use', exact: true }).tap();
          },
          holdDown: async () => {
            const box = (await page.getByRole('button', { name: 'Use', exact: true }).boundingBox())!;
            await cdp.send('Input.dispatchTouchEvent', {
              type: 'touchStart',
              touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }],
            });
          },
          holdUp: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).then(() => undefined),
          torch: () => secondFinger(page, cdp, 'Light'),
          skip: () => page.getByRole('button', { name: 'Skip' }).tap(),
        },
        'Tap to begin',
      );
    });

    test('menus and journal fit the screen', async ({ page }, info) => {
      await page.goto('/?debug');
      const fits = async (...names: string[]) => {
        for (const name of names) {
          const button = page.getByRole('button', { name, exact: true });
          await button.scrollIntoViewIfNeeded();
          // Not 1: scrolling lands on whole pixels, which can leave a tenth of one outside.
          await expect(button).toBeInViewport({ ratio: 0.99 });
        }
      };
      await fits('New Game', 'Worlds', 'How to play');
      await shot(page, info, `menu-title-${label}`);
      await page.getByRole('button', { name: 'New Game' }).tap();
      await page.getByRole('button', { name: 'Tap to begin' }).tap();
      await page.getByRole('button', { name: 'Skip' }).tap();
      await page.getByRole('button', { name: 'Journal' }).tap();
      await fits('Close');
      await shot(page, info, `menu-journal-${label}`);
      await page.getByRole('button', { name: 'Close' }).tap();
      await page.waitForTimeout(400);
      await page.getByRole('button', { name: 'Pause' }).tap();
      await fits('Resume', 'Restart level', 'Main menu', 'Low');
      await shot(page, info, `menu-pause-${label}`);
    });
  });
}
