/**
 * The touch buttons on the heights a phone's browser really leaves: Safari on its side, with its address and tab bars, has
 * under 300 px. Everything that can be on screen at once is, and nothing may lie on anything else or be too small to hit.
 */
import { expect, test, type Page } from '@playwright/test';
import { PIPE, seed, watch } from './ward';

/** Width, height, and what the notch and the home bar take at the sides and the bottom. */
const PHONES = [[932, 320, 59, 21], [844, 282, 47, 21], [667, 270, 0, 0], [740, 300, 0, 0], [844, 390, 47, 21]] as const;

async function start(page: Page, world: 1 | 2 | 3, side: number, bottom: number) {
  const problems = watch(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: side, right: side, bottom, top: 0 } });
  await seed(page, [1, 2], PIPE);
  await page.goto('/?debug&quality=low');
  if (world === 1) await page.getByRole('button', { name: 'New Game' }).tap();
  else {
    await page.getByRole('button', { name: 'Worlds' }).tap();
    await page.locator('.worlds li').nth(world - 1).getByRole('button').tap();
    if (world === 2) await page.getByRole('button', { name: 'Play' }).tap();
  }
  await page.getByRole('button', { name: 'Tap to begin' }).tap();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  return problems;
}
/** What is wrong with what is on screen: things over one another, off the edge, or too small for a thumb. */
const faults = (page: Page) =>
  page.evaluate(() => {
    // The top row is not for fighting: narrower on a small phone, to leave the Watcher's face clear.
    const menu = /button (Pause|Map|Journal|Buy|Scope)/;
    const words = ['.subtitle', '.prompt', '.notice', '.objective', '.vitals', '.clock', '.ammo', '.tide', '.boss'];
    const all = ['.touch-button', ...words].flatMap((kind) =>
      [...document.querySelectorAll(kind)].map((e) => ({ kind, name: `${kind} ${e.textContent!.trim().slice(0, 20)}`, r: e.getBoundingClientRect() })).filter((e) => e.r.width > 0));
    const out: string[] = [];
    all.forEach((a, i) => {
      if (a.r.left < -0.5 || a.r.top < -0.5 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) out.push(`${a.name} is off the screen`);
      if (a.kind === '.touch-button' && (a.r.width < (menu.test(a.name) ? 55.5 : 63.5) || a.r.height < 43.5)) out.push(`${a.name} is too small`);
      for (const b of all.slice(i + 1)) if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5) out.push(`${a.name} lies on ${b.name}`);
    });
    return out;
  });
const shown = async (page: Page, names: string[]) => { for (const n of names) await expect(page.locator('.touch-button', { hasText: new RegExp(`^${n}`) }), n).toBeVisible(); };

for (const [width, height, side, bottom] of PHONES) {
  test.describe(`a phone that leaves ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('World 1, with everything to press', async ({ page }) => {
      const problems = await start(page, 1, side, bottom);
      await page.getByRole('button', { name: 'Skip' }).tap();
      await page.evaluate(() => {
        window.__story!.setState((s) => ({ story: { ...s.story, weapon: true, items: ['flashlight', 'fuse'], supplies: ['a', 'b'] } as never }));
        window.__arsenal!.getState().collect('handgun');
        window.__vitals!.getState().reset(80);
        window.__score!.setState((s) => ({ score: { ...s.score, total: 700 } }));
        window.__story!.getState().speak(['radio.3'], true);
        window.__story!.setState({ notice: { text: 'The bell tolls. It has gone quiet out there.', left: 60 } });
      });
      await shown(page, ['Run', 'Jump', 'Dodge', 'Crouch', 'Strike', 'Heavy', 'Switch', 'Heal', 'Light', 'Buy', 'Journal', 'Map', 'Pause']);
      await expect(page.locator('.subtitle')).toContainText('The church generator');
      expect(await faults(page)).toEqual([]);
      await page.locator('.touch-button.switch').tap();
      await shown(page, ['Fire', 'Reload']);
      expect(await faults(page)).toEqual([]);
      expect(problems).toEqual([]);
    });

    test('World 2, hurt', async ({ page }) => {
      const problems = await start(page, 2, side, bottom);
      await page.evaluate(() => {
        window.__harbour!.quest.setState((s) => ({ q: { ...s.q, shelves: ['k-chapel'] } }));
        window.__vitals!.getState().reset(50);
      });
      await shown(page, ['Run', 'Jump', 'Dodge', 'Crouch', 'Heal', 'Map', 'Pause']);
      expect(await faults(page)).toEqual([]);
      expect(problems).toEqual([]);
    });

    test('World 3, before the Matron', async ({ page }) => {
      const problems = await start(page, 3, side, bottom);
      await page.locator('.bottle-card').tap();
      await page.evaluate(() => {
        window.__ward!.store.setState((s) => ({ q: { ...s.q, entered: true, register: true, keys: true, charts: ['chart1', 'chart2', 'chart3'], fuse: true, power: true, room7: true, scrub: true, supplies: ['heal-lodge'] } }));
        window.__vitals!.getState().reset(50);
        window.__ward!.place(0, -28.2, 0);
      });
      await expect(page.locator('.boss')).toBeVisible();
      await shown(page, ['Run', 'Jump', 'Dodge', 'Crouch', 'Strike', 'Heavy', 'Switch', 'Heal', 'Light', 'Map', 'Pause']);
      expect(await faults(page)).toEqual([]);
      // The keypad has the whole screen, and every key of it is on the screen.
      await page.evaluate(() => window.__ward!.store.setState({ keypad: '' }));
      for (const key of await page.locator('.keypad button').all()) {
        await expect(key).toBeInViewport({ ratio: 1 });
        await key.tap({ trial: true });
      }
      expect(problems).toEqual([]);
    });
  });
}
