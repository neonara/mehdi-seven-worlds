import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { BUILDINGS } from '../../src/levels/level01/level01.config';
import { toWorld } from '../../src/levels/level01/structures';
import { PLAYER } from '../../src/player/player.config';

const EAST = -Math.PI / 2;
const building = (id: string) => BUILDINGS.find((b) => b.id === id)!;

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const state = (page: Page) => page.evaluate(() => window.__game!.getState());
const pose = (page: Page, x: number, z: number, yaw: number) =>
  page.evaluate(([x, z, yaw]) => window.__game!.setPose(x, z, yaw), [x, z, yaw] as const);

async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
}

interface Recording {
  speed: number;
  peak: number;
  lowest: number;
  eye: number[];
  fov: number;
  takeoffs: number;
  overlap: number;
}
type Recorder = Window & { __recording?: Promise<Recording> };

/**
 * Watches every drawn frame for a while: ground speed, heights and view. It
 * resolves once it is watching, with a function that waits for the result, so
 * that a key pressed next cannot get in ahead of it on a slow renderer.
 */
async function record(page: Page, ms: number) {
  await page.evaluate((ms) => {
    (window as Recorder).__recording = new Promise((done) => {
      let last = window.__game!.getState();
      const armed = performance.now();
      // Speed is taken from frame to frame, so a slow renderer does not skew it.
      let from = 0;
      let to = 0;
      let travelled = 0;
      let peak = 0;
      let lowest = 0;
      let takeoffs = 0;
      let fov = 0;
      let overlap = 0;
      const eye: number[] = [];
      const frame = (time: number) => {
        const now = window.__game!.getState();
        if (from) travelled += Math.hypot(now.x - last.x, now.z - last.z);
        else from = time;
        to = time;
        if (last.y === 0 && now.y > 0) takeoffs++;
        peak = Math.max(peak, now.y);
        lowest = Math.min(lowest, now.y);
        fov = Math.max(fov, now.fov);
        overlap = Math.max(overlap, now.overlap);
        eye.push(now.eye);
        last = now;
        // A few frames at least, however long each one takes.
        if (performance.now() - armed < ms || eye.length < 6) requestAnimationFrame(frame);
        else done({ speed: (travelled * 1000) / (to - from), peak, lowest, eye, fov, takeoffs, overlap });
      };
      requestAnimationFrame(frame);
    });
  }, ms);
  return () => page.evaluate(() => (window as Recorder).__recording!);
}

/** Metres a second over open ground, from real positions. */
async function groundSpeed(page: Page) {
  await pose(page, 6, 0, EAST);
  await page.waitForTimeout(500);
  const watched = await record(page, 1200);
  return (await watched()).speed;
}

const landed = (page: Page) => expect.poll(async () => (await state(page)).y).toBe(0);

test.describe('keyboard', () => {
  test('walks, runs, and keeps running when Shift was held through a pause', async ({ page }) => {
    const problems = watch(page);
    await enter(page);

    await page.keyboard.down('KeyW');
    expect(await groundSpeed(page)).toBeCloseTo(PLAYER.walkSpeed, 0);
    for (const shift of ['ShiftLeft', 'ShiftRight']) {
      await page.keyboard.down(shift);
      const speed = await groundSpeed(page);
      expect(speed).toBeGreaterThan(PLAYER.sprintSpeed - 0.5);
      expect(speed).toBeLessThan(PLAYER.sprintSpeed + 0.4);
      expect((await state(page)).fov).toBeGreaterThan(PLAYER.fov + 5);
      await page.keyboard.up(shift);
      expect(await groundSpeed(page)).toBeLessThan(3.6);
    }
    await expect.poll(async () => (await state(page)).fov).toBeCloseTo(PLAYER.fov, 0);

    await page.keyboard.down('ShiftLeft');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Resume' }).click();
    await page.keyboard.down('KeyW');
    expect(await groundSpeed(page)).toBeGreaterThan(5);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
    expect(problems).toEqual([]);
  });

  test('jumps once per press and lands, standing, walking and running', async ({ page }) => {
    const problems = watch(page);
    await enter(page);
    // The Space that skipped the opening was not also a jump.
    expect(await state(page)).toMatchObject({ y: 0, vy: 0 });
    await pose(page, 6, 0, EAST);

    const once = await record(page, 1500);
    await page.keyboard.down('Space'); // held: one jump, not one after another
    const held = await once();
    await page.keyboard.up('Space');
    expect(held.takeoffs).toBe(1);
    expect(held.peak).toBeGreaterThan(0.25);
    expect(held.peak).toBeLessThanOrEqual(PLAYER.jumpHeight + 0.001);
    expect(held.lowest).toBe(0);
    await landed(page);
    await expect.poll(async () => (await state(page)).eye).toBeCloseTo(PLAYER.eyeHeight, 2);

    // Hammering the key in the air never stacks a second jump.
    const mashed = await record(page, 2500);
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(60);
    }
    const hammered = await mashed();
    expect(hammered.takeoffs).toBeGreaterThan(1);
    expect(hammered.peak).toBeLessThanOrEqual(PLAYER.jumpHeight + 0.001);
    await landed(page);

    for (const [shift, speed] of [[false, PLAYER.walkSpeed], [true, PLAYER.sprintSpeed]] as const) {
      await pose(page, 6, 0, EAST);
      if (shift) await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(500);
      const moving = await record(page, 900);
      await page.keyboard.press('Space');
      const result = await moving();
      expect(result.peak).toBeGreaterThan(0.25);
      // The jump does not interrupt the ground speed.
      expect(Math.abs(result.speed - speed)).toBeLessThan(0.5);
      await page.keyboard.up('KeyW');
      await page.keyboard.up('ShiftLeft');
      await landed(page);
    }

    // Paused in mid-air: it hangs there, then finishes the jump.
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Resume' }).click();
    await landed(page);
    expect(problems).toEqual([]);
  });

  test('cannot jump or run through walls, doors or obstacles, and can use a doorway', async ({ page }, info) => {
    test.setTimeout(300_000);
    const problems = watch(page);
    await enter(page);
    const house = building('house-a');
    const church = building('church');
    /** Start point and the point to run at. */
    const runs = [
      ['church door', toWorld(church, 0, 12), church],
      ['house side wall', toWorld(house, -8, 0), house],
      ['house back wall', toWorld(house, 0, -8), house],
      ['closed house', { x: 1, z: 13 }, building('house-south')],
      ['fountain', { x: 7, z: 0 }, { x: 0, z: 0 }],
      ['locked rear gate', { x: 24, z: -24 }, { x: 24, z: -30 }],
      ['gate pillar', { x: -25, z: 0.8 }, { x: -31, z: 0.8 }],
    ] as const;

    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    for (const [name, from, to] of runs) {
      await page.evaluate(() => window.__vitals!.getState().reset());
      await pose(page, from.x, from.z, Math.atan2(from.x - to.x, from.z - to.z));
      const watching = await record(page, 2500);
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Space');
        await page.waitForTimeout(550);
      }
      const result = await watching();
      expect(result.takeoffs, name).toBeGreaterThan(1);
      expect(result.lowest, name).toBe(0);
      const end = await state(page);
      expect(result.overlap, `${name}: pressed into it`).toBeLessThan(0.12);
      // Stopped short of what was run at, not on the far side of it.
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const along = ((end.x - from.x) * (to.x - from.x) + (end.z - from.z) * (to.z - from.z)) / length;
      expect(along, `${name}: went through`).toBeLessThan(length);
      await page.screenshot({ path: info.outputPath(`${name.replaceAll(' ', '-')}.png`) });
      // Still able to leave.
      await pose(page, end.x, end.z, Math.atan2(to.x - from.x, to.z - from.z));
      await expect
        .poll(async () => {
          const away = await state(page);
          return Math.hypot(away.x - end.x, away.z - end.z);
        }, `${name}: stuck`)
        .toBeGreaterThan(1);
    }

    // In through the open front door, jumping: not caught on the frame, head under the lintel.
    const outside = toWorld(house, 0, house.depth / 2 + 2);
    await pose(page, outside.x, outside.z, house.rotation);
    const through = await record(page, 900);
    await page.keyboard.press('Space');
    const result = await through();
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    const end = await state(page);
    const local = (end.x - house.x) * Math.sin(house.rotation) + (end.z - house.z) * Math.cos(house.rotation);
    expect(local, 'got inside').toBeLessThan(house.depth / 2 - 0.5);
    expect(Math.max(...result.eye)).toBeLessThan(2.3);
    expect(problems).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('runs and jumps without head bob or a change of view', async ({ page }) => {
    await enter(page);
    await pose(page, 6, 0, EAST);
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    const running = await (await record(page, 1000))();
    expect(running.speed).toBeGreaterThan(4.5);
    expect(running.fov).toBe(PLAYER.fov);
    expect(new Set(running.eye)).toEqual(new Set([PLAYER.eyeHeight]));
    const jumping = await record(page, 900);
    await page.keyboard.press('Space');
    expect((await jumping()).peak).toBeGreaterThan(0.25);
  });
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test.describe(`touch ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('joystick, Run and Jump work together and apart', async ({ page }, info) => {
      const problems = watch(page);
      await enter(page, true);
      const cdp: CDPSession = await page.context().newCDPSession(page);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
      const on = async (name: string, id: number) => {
        const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
        return { x: box.x + box.width / 2, y: box.y + box.height / 2, id };
      };

      // No button sits on another.
      const boxes = await page.locator('.touch-button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().toJSON()));
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
        }
      }
      await page.screenshot({ path: info.outputPath('buttons.png') });

      // Jump on its own: up and down on the spot.
      await pose(page, 6, 0, EAST);
      const alone = await record(page, 1000);
      await page.getByRole('button', { name: 'Jump', exact: true }).tap();
      const spot = await alone();
      expect(spot.takeoffs).toBe(1);
      expect(spot.peak).toBeGreaterThan(0.25);
      expect((await state(page)).x).toBe(6);

      // Thumb on the joystick, pushed forward: walking.
      const down = { x: 120, y: 260, id: 1 };
      const thumb = { x: 120, y: 190, id: 1 };
      await send('touchStart', [down]);
      await send('touchMove', [thumb]);
      expect(await groundSpeed(page)).toBeCloseTo(PLAYER.walkSpeed, 0);

      // Second finger jumps while walking.
      await pose(page, 6, 0, EAST);
      const walkJump = await record(page, 900);
      await send('touchStart', [thumb, await on('Jump', 2)]);
      const walked = await walkJump();
      expect(walked.peak).toBeGreaterThan(0.25);
      expect(walked.speed).toBeGreaterThan(2.5);
      await send('touchEnd', []);
      await landed(page);

      // Run, switched on by a second finger, then a third jumps.
      await send('touchStart', [down]);
      await send('touchMove', [thumb]);
      await send('touchStart', [thumb, await on('Run', 2)]);
      await expect(page.getByRole('button', { name: 'Run' })).toHaveAttribute('aria-pressed', 'true');
      expect(await groundSpeed(page)).toBeGreaterThan(5);
      await pose(page, 6, 0, EAST);
      const runJump = await record(page, 900);
      await send('touchStart', [thumb, await on('Run', 2), await on('Jump', 3)]);
      const ran = await runJump();
      expect(ran.peak).toBeGreaterThan(0.25);
      expect(ran.speed).toBeGreaterThan(4.5);
      await send('touchEnd', []);
      await landed(page);

      // Fingers off: standing still, Run still on until tapped again.
      await page.waitForTimeout(600);
      const rest = await state(page);
      await page.waitForTimeout(500);
      expect((await state(page)).x).toBeCloseTo(rest.x, 2);
      await page.getByRole('button', { name: 'Run' }).tap();
      await send('touchStart', [down]);
      await send('touchMove', [thumb]);
      expect(await groundSpeed(page)).toBeLessThan(3.6);
      await send('touchEnd', []);
      expect(problems).toEqual([]);
    });
  });
}
