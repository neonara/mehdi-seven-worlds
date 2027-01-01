/**
 * The touch attack buttons (Strike and Heavy). On by default since layout 2 was approved; `?touchattack` is still accepted.
 * Emulated touch screens only: a real phone has not been tried.
 */
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { MELEE } from '../../src/core/combat/config';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';
import type { Target } from '../../src/levels/level01/story/story';
import { handsFree } from './hands';

const WATCHER = 'game_media/trials/watcher/watcher.glb';
const SIZES = [
  { label: '844x390', viewport: { width: 844, height: 390 } },
  { label: '667x375', viewport: { width: 667, height: 375 } },
];

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${name}.png` : info.outputPath(`${name}.png`) });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const arms = (page: Page) => page.evaluate(() => window.__arms!.state());
const stamina = (page: Page) => page.evaluate(() => window.__vitals!.getState().v.stamina);
const player = (page: Page) => page.evaluate(() => window.__game!.getState());
const watcher = (page: Page) => page.evaluate(() => window.__watcher!.get());

async function enter(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Tap to begin' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms, null, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Skip' }).tap();
  await expect(page.locator('.objective')).toBeVisible();
}

/** Beside the pipe, looking down at it. Tried again while the game finishes putting you at the start. */
async function besideThePipe(page: Page) {
  await expect(async () => {
    await page.evaluate(([px, pz]) => {
      const [x, z] = [px + 1.3, pz];
      window.__game!.setPose(x, z, Math.atan2(x - px, z - pz), -0.8);
    }, [PIPE_SPOT.x, PIPE_SPOT.z]);
    await expect(page.locator('.prompt')).toContainText('Take the steel pipe', { timeout: 1000 });
  }).toPass();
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

/** Real touches, as the browser would get them from a screen. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  type Point = { x: number; y: number; id: number };
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return {
    down: (...p: Point[]) => send('touchStart', p),
    move: (...p: Point[]) => send('touchMove', p),
    /** Lifts the fingers listed. */
    up: (...lifted: Point[]) => send('touchEnd', lifted),
  };
}

const centre = async (page: Page, name: string) => {
  const b = (await button(page, name).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test.describe('a touch screen is offered the pipe without any flag', () => {
  test.use({ viewport: SIZES[0].viewport, hasTouch: true, isMobile: true });
  test('the prompt, Use, then Strike and Heavy; ?nopipe still leaves it out', async ({ page }) => {
    await enter(page, '/?debug');
    await expect(button(page, 'Strike')).toHaveCount(0);
    await besideThePipe(page);
    await expect(button(page, 'Use')).toBeVisible();
    await button(page, 'Use').tap();
    await expect(button(page, 'Strike')).toBeVisible();
    await expect(button(page, 'Heavy')).toBeVisible();

    const asked: string[] = [];
    page.on('request', (r) => /SteelPipe|arms-pipe/.test(r.url()) && asked.push(r.url()));
    await enter(page, '/?debug&nopipe');
    await page.evaluate(([px, pz]) => window.__game!.setPose(px + 1.3, pz, Math.PI / 2, -0.8), [PIPE_SPOT.x, PIPE_SPOT.z]);
    await page.waitForTimeout(800);
    await expect(page.locator('.prompt')).toBeHidden();
    await expect(button(page, 'Strike')).toHaveCount(0);
    expect(asked).toEqual([]);
  });
});

for (const { label, viewport } of SIZES) {
  test.describe(`touch ${label} (emulated), ?touchattack`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('take it with Use; Strike and Heavy appear, swing, and cost strength', async ({ page }, info) => {
      const problems = watch(page);
      await enter(page, '/?debug&touchattack');
      await expect(button(page, 'Strike')).toHaveCount(0);
      await besideThePipe(page);
      await expect(button(page, 'Use')).toBeVisible();
      await shot(page, info, `touch-pipe-offered-${label}`);
      await button(page, 'Use').tap();
      await expect(button(page, 'Strike')).toBeVisible();
      await expect(button(page, 'Heavy')).toBeVisible();
      await expect.poll(async () => (await arms(page)).left).toBe('pipe_idle');
      await expect(button(page, 'Use')).toHaveCount(0);

      for (const [name, kind] of [['Strike', 'light'], ['Heavy', 'heavy']] as const) {
        await page.waitForTimeout(3000);
        const before = await stamina(page);
        await button(page, name).tap();
        await expect.poll(async () => (await arms(page)).left).toBe(`pipe_${kind}`);
        // Measured before the screenshot: strength comes back while a slow one is taken.
        expect(before - (await stamina(page))).toBeGreaterThan(MELEE[kind].stamina / 2);
        if (kind === 'heavy') await shot(page, info, `touch-pipe-heavy-${label}`);
        await expect.poll(async () => (await arms(page)).left).toBe('pipe_idle');
      }
      expect(problems).toEqual([]);
    });

    test('nothing essential is covered, with every button, line and panel showing', async ({ page }, info) => {
      const problems = watch(page);
      await enter(page, '/?debug&touchattack');
      await besideThePipe(page);
      await button(page, 'Use').tap();
      await expect(button(page, 'Strike')).toBeVisible();
      // A bandage to show Heal, and something to use to show Use and the prompt.
      await handsFree(page);
      await standAt(page, 'supplies-garage');
      await button(page, 'Use').tap();
      await handsFree(page);
      await page.evaluate(() => window.__strike!(30, 'test-hurt'));
      await standAt(page, 'flashlight');
      await expect(button(page, 'Use')).toBeVisible();
      await page.evaluate(() => window.__story!.setState({ dialogue: { current: 'watcher.chase', remaining: 60, queue: [] } }));
      await expect(page.locator('.subtitle')).toBeVisible();
      await expect(button(page, /^Heal/)).toBeVisible();
      const boxes = await page
        .locator('.touch-button, .vitals, .objective, .prompt, .notice, .subtitle, .clock')
        .evaluateAll((all) => all.map((e) => ({ name: (e.textContent || e.className).slice(0, 24), ...e.getBoundingClientRect().toJSON() })));
      expect(boxes.length).toBeGreaterThanOrEqual(13);
      expect(boxes.some((b) => b.name.includes('10:') || b.name.includes('9:')), 'the clock').toBe(true);
      for (const [i, a] of boxes.entries()) {
        expect(a.left >= 0 && a.top >= 0 && a.right <= viewport.width && a.bottom <= viewport.height, `${a.name} on screen`).toBe(true);
        for (const b of boxes.slice(i + 1)) {
          const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
          expect(apart, `${a.name} over ${b.name}`).toBe(true);
        }
      }
      // Comfortable to hit, and see-through so that what is behind them shows.
      const looks = await page.evaluate(() =>
        ['strike', 'heavy'].map((c) => {
          const el = document.querySelector(`.touch-button.${c}`)!;
          const r = el.getBoundingClientRect();
          return { c, w: r.width, h: r.height, fill: Number(/,\s*([\d.]+)\)$/.exec(getComputedStyle(el).backgroundColor)?.[1] ?? 1) };
        }),
      );
      for (const { c, w, h, fill } of looks) {
        expect(w, `${c} width`).toBeGreaterThanOrEqual(64);
        expect(h, `${c} height`).toBeGreaterThanOrEqual(c === 'strike' ? 64 : 52);
        expect(fill, `${c} fill`).toBeLessThanOrEqual(0.3);
      }
      // The crosshair and the middle of the view stay clear.
      const target = { x: viewport.width / 2, y: viewport.height / 2 };
      for (const b of boxes.filter((b) => b.name !== 'Mehdi: Run!')) {
        const inside = target.x >= b.left && target.x <= b.right && target.y >= b.top && target.y <= b.bottom;
        expect(inside, `${b.name} over the crosshair`).toBe(false);
      }
      await shot(page, info, `touch-pipe-everything-${label}`);
      expect(problems).toEqual([]);
    });

    test('walking with one finger, a second taps Dodge, Strike and Use', async ({ page }) => {
      test.setTimeout(120_000);
      const problems = watch(page);
      await enter(page, '/?debug&touchattack');
      await besideThePipe(page);
      await button(page, 'Use').tap();
      await expect(button(page, 'Strike')).toBeVisible();
      // Open ground, facing east, with the stick held up.
      await page.evaluate(() => window.__game!.setPose(-20, 4, -Math.PI / 2));
      await page.waitForTimeout(600);
      const touch = await fingers(page);
      const zone = (await page.getByTestId('move-zone').boundingBox())!;
      const start = { x: zone.x + 120, y: zone.y + zone.height - 90, id: 1 };
      await touch.down(start);
      await touch.move({ ...start, y: start.y - 60 });
      const from = await player(page);
      await page.waitForTimeout(900);
      const walked = await player(page);
      expect(Math.hypot(walked.x - from.x, walked.z - from.z), 'walks while held').toBeGreaterThan(1);

      const hold = { ...start, y: start.y - 60 };
      const second = async (name: string) => {
        const at = await centre(page, name);
        const tap = { ...at, id: 2 };
        await touch.down(hold, tap);
        await touch.up(tap);
      };
      const before = await stamina(page);
      await second('Strike');
      await expect.poll(async () => (await arms(page)).left).toBe('pipe_light');
      expect(before - (await stamina(page))).toBeGreaterThan(MELEE.light.stamina / 2);
      const during = await player(page);
      await page.waitForTimeout(500);
      expect(Math.hypot((await player(page)).x - during.x, (await player(page)).z - during.z), 'keeps walking while swinging').toBeGreaterThan(0.5);

      await page.waitForTimeout(1500);
      const dodgeFrom = await player(page);
      await second('Dodge');
      await page.waitForTimeout(500);
      const dodgeTo = await player(page);
      expect(Math.hypot(dodgeTo.x - dodgeFrom.x, dodgeTo.z - dodgeFrom.z), 'dodge carries').toBeGreaterThan(2);
      await touch.up(hold);

      // Use, with the stick let go: the first thing in the village.
      await standAt(page, 'flashlight');
      const story = () => page.evaluate(() => window.__story!.getState().story.items);
      await button(page, 'Use').tap();
      await handsFree(page);
      expect(await story()).toContain('flashlight');
      expect(problems).toEqual([]);
    });
  });
}

for (const { label, viewport } of SIZES) {
  test.describe(`touch ${label} (emulated), against the Watcher`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test.skip(!existsSync(WATCHER), 'the trial model is not on this machine');

    test('Heavy on raised claws stops the strike; the buttons never hide its face or the warning', async ({ page }, info) => {
      test.setTimeout(120_000);
      const problems = watch(page);
      await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
      await enter(page, '/?debug&touchattack&watcher');
      await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
      await besideThePipe(page);
      await button(page, 'Use').tap();
      await expect(button(page, 'Strike')).toBeVisible();
      await page.evaluate(() => {
        window.__game!.setPose(6, 2, -Math.PI / 2);
        window.__story!.setState((s) => ({
          story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
        }));
        window.__watcher!.place(7.5, 2, Math.PI / 2);
      });
      // Every frame as it notices, draws back and strikes: where its face and the warning are against the buttons.
      let drawn = false;
      let worst = Infinity;
      const frames = await page.evaluate(async () => {
        const out: { face: number; warning: number; state: string }[] = [];
        const gap = (a: DOMRect, b: DOMRect) =>
          Math.hypot(Math.max(a.left - b.right, b.left - a.right, 0), Math.max(a.top - b.bottom, b.top - a.bottom, 0));
        for (let i = 0; i < 70; i++) {
          await new Promise(requestAnimationFrame);
          const face = window.__watcher!.face();
          const warn = document.querySelector('.threat')?.getBoundingClientRect();
          if (!face) continue;
          let nearest = Infinity;
          let nearestWarn = Infinity;
          for (const b of document.querySelectorAll('.touch-button')) {
            const r = b.getBoundingClientRect();
            const box = new DOMRect(face.x - face.r, face.y - face.r, face.r * 2, face.r * 2);
            // A circle against a rectangle.
            const dx = Math.max(r.left - face.x, face.x - r.right, 0);
            const dy = Math.max(r.top - face.y, face.y - r.bottom, 0);
            nearest = Math.min(nearest, Math.hypot(dx, dy) - face.r);
            if (warn) nearestWarn = Math.min(nearestWarn, gap(warn, r));
            void box;
          }
          out.push({ face: nearest, warning: nearestWarn, state: window.__watcher!.get().state });
        }
        return out;
      });
      worst = Math.min(...frames.map((f) => f.face));
      expect(frames.length).toBeGreaterThan(30);
      expect(worst, 'face against the buttons').toBeGreaterThan(0);
      expect(Math.min(...frames.map((f) => f.warning)), 'warning against the buttons').toBeGreaterThan(0);
      drawn = frames.some((f) => f.state === 'attack');
      expect(drawn).toBe(true);

      // Again, from a fresh wind-up: Heavy by touch.
      await page.evaluate(() => {
        window.__vitals!.getState().reset();
        window.__watcher!.place(7.5, 2, Math.PI / 2);
      });
      await expect.poll(async () => (await watcher(page)).state, { timeout: 20_000, intervals: [16] }).toBe('attack');
      // A picture takes longer than the warning lasts: this one is for the picture, the next for the blow.
      await page.waitForTimeout(150);
      await shot(page, info, `touch-pipe-watcher-${label}`);
      await page.evaluate(() => {
        window.__vitals!.getState().reset();
        window.__watcher!.place(7.5, 2, Math.PI / 2);
      });
      await expect.poll(async () => (await watcher(page)).state, { timeout: 20_000, intervals: [16] }).toBe('attack');
      await page.waitForTimeout(100);
      await button(page, 'Heavy').tap();
      await expect.poll(async () => (await watcher(page)).state, { intervals: [30], timeout: 3000 }).toBe('stunned');
      expect(await page.evaluate(() => window.__vitals!.getState().v.health)).toBe(100);
      expect(problems).toEqual([]);
    });
  });
}

for (const { label, viewport } of SIZES) {
  test.describe(`touch ${label} (emulated), close range`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test.skip(!existsSync(WATCHER), 'the trial model is not on this machine');

    test('0.9 m away: Heavy, Strike and Dodge all work, and the robe shows through', async ({ page }, info) => {
      test.setTimeout(180_000);
      const problems = watch(page);
      await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
      await enter(page, '/?debug&touchattack&watcher');
      await page.waitForFunction(() => window.__watcher, null, { timeout: 60_000 });
      await besideThePipe(page);
      await button(page, 'Use').tap();
      await expect(button(page, 'Strike')).toBeVisible();
      await handsFree(page);
      const health = () => page.evaluate(() => window.__vitals!.getState().v.health);
      const facing = (gap: number) =>
        page.evaluate((gap) => {
          window.__vitals!.getState().reset();
          window.__game!.setPose(6, 2, -Math.PI / 2);
          window.__story!.setState((s) => ({
            story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
          }));
          window.__watcher!.place(6 + gap, 2, Math.PI / 2);
        }, gap);
      const drawnBack = () => expect.poll(async () => (await watcher(page)).state, { timeout: 20_000, intervals: [16] }).toBe('attack');

      await facing(0.9);
      await drawnBack();
      await page.waitForTimeout(100);
      await button(page, 'Heavy').tap();
      await expect.poll(async () => (await watcher(page)).state, { intervals: [30], timeout: 3000 }).toBe('stunned');
      expect(await health()).toBe(100);
      // After the blow, not before: a screenshot taken during the wind-up can outlast the 0.8 s warning on a busy machine.
      await shot(page, info, `touch-close-${label}`);

      // From a fresh wind-up: Strike on its claws as they rise. A light blow does not stop the strike (only a heavy
      // one does): it shows as a flinch, and the claws still come down.
      await page.waitForTimeout(1500);
      await facing(0.9);
      await drawnBack();
      const blows = (await watcher(page)).blow.n;
      await button(page, 'Strike').tap();
      await expect.poll(async () => (await watcher(page)).blow.n, { intervals: [30], timeout: 3000 }).toBeGreaterThan(blows);
      expect((await watcher(page)).blow.kind).toBe('flinch');
      expect((await watcher(page)).state).toBe('attack');
      await expect.poll(health, { intervals: [50], timeout: 3000 }).toBe(65);

      // And not swinging at all, but dodging: the blow misses. (Reset at once: the Watcher is still on you.)
      await facing(0.9);
      await drawnBack();
      await page.waitForTimeout(250);
      await button(page, 'Dodge').tap();
      await page.waitForTimeout(1500);
      expect(await health()).toBe(100);
      expect(problems).toEqual([]);
    });
  });
}
