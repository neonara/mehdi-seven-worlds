/**
 * Mehdi's arms and the crouch, in the production build. The arms are part of the
 * game; `?noarms` leaves them out.
 */
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { BUILDINGS } from '../../src/levels/level01/level01.config';
import type { Target } from '../../src/levels/level01/story/story';
import { STRUCTURES, toWorld } from '../../src/levels/level01/structures';
import { segmentHitsBox } from '../../src/core/collision';
import { PLAYER } from '../../src/player/player.config';
import { handsFree } from './hands';

/** What was last taken, and with which hand (pickup.spec.ts looks at how). */
const tookWith = async (page: Page) => {
  await handsFree(page);
  return page.evaluate(() => { const { hold } = window.__pickup!(); return [hold!.id, hold!.hand]; });
};

const EAST = -Math.PI / 2;
const house = BUILDINGS.find((b) => b.id === 'house-a')!;
const church = BUILDINGS.find((b) => b.id === 'church')!;
/** Every solid wall of every building, as boxes on the ground. */
const WALLS = STRUCTURES.flatMap((s) =>
  s.boxes
    .filter((b) => b.solid)
    .map((b) => ({ kind: 'box' as const, ...toWorld(s, b.x, b.z), width: b.w, depth: b.d, rotation: s.rotation })),
);

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

const player = (page: Page) => page.evaluate(() => window.__game!.getState());
const arms = (page: Page) => page.evaluate(() => window.__arms!.state());
const pose = (page: Page, x: number, z: number, yaw: number) =>
  page.evaluate(([x, z, yaw]) => window.__game!.setPose(x, z, yaw), [x, z, yaw] as const);

async function enter(page: Page, { touch = false, url = '/?debug' } = {}) {
  await page.goto(url);
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing');
  if (!url.includes('noarms')) await page.waitForFunction(() => window.__arms, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
}

/** Every drawn frame for `ms`, and at least a dozen of them however slow the renderer. */
async function frames(page: Page, ms: number) {
  return page.evaluate(async (ms) => {
    const seen = [];
    const from = performance.now();
    let last = window.__game!.getState();
    let travelled = 0;
    let time = 0;
    let stamp = 0;
    while (performance.now() - from < ms || seen.length < 12) {
      const now = await new Promise<number>(requestAnimationFrame);
      const at = window.__game!.getState();
      if (stamp) {
        travelled += Math.hypot(at.x - last.x, at.z - last.z);
        time += now - stamp;
      }
      stamp = now;
      last = at;
      seen.push({ ...window.__arms!.state(), x: at.x, z: at.z, y: at.y, eye: at.eye, overlap: at.overlap });
    }
    return { seen, speed: (travelled * 1000) / time };
  }, ms);
}
type Frame = Awaited<ReturnType<typeof frames>>['seen'][number];

/** The arms hang on the camera and both hands are in the picture, in every one of these frames. */
function inPlace(seen: Frame[], label: string) {
  for (const f of seen) {
    expect(f.visible, label).toBe(true);
    expect(f.drift, `${label}: arms left the camera`).toBeLessThan(1e-6);
    for (const [x, y] of [f.hands.left, f.hands.right]) {
      expect(x, `${label}: hand off the side`).toBeGreaterThan(0.02);
      expect(x, `${label}: hand off the side`).toBeLessThan(0.98);
      expect(y, `${label}: hand off the top`).toBeGreaterThan(0.2);
      expect(y, `${label}: hand off the bottom`).toBeLessThan(1.15);
    }
  }
}

const clips = (seen: Frame[], side: 'left' | 'right') => new Set(seen.map((f) => f[side]));
const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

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
        if (window.__story!.getState().target === id) return true;
      }
    return false;
  }, id);
  expect(found, `somewhere to stand for ${id}`).toBe(true);
}

/** Frames from just before `act` until a while after it. */
async function during(page: Page, act: () => Promise<void>, ms = 900) {
  const recording = frames(page, ms);
  await page.waitForTimeout(60);
  await act();
  return (await recording).seen;
}

test('with ?noarms there are no arms, and C still crouches', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await enter(page, { url: '/?debug&noarms' });
  expect(await page.evaluate(() => window.__arms)).toBeUndefined();
  await page.keyboard.down('KeyC');
  await expect.poll(async () => (await player(page)).eye).toBeCloseTo(PLAYER.crouchHeight, 1);
  await page.keyboard.up('KeyC');
  await expect(page.locator('.hint')).toContainText('C crouch');
  expect(requests.filter((url) => url.includes('mehdi-arms'))).toEqual([]);
});

test.describe('keyboard', () => {
  test('the arms follow walking, running, jumping, landing and crouching, and stay in place', async ({ page }, info) => {
    test.setTimeout(400_000);
    const problems = watch(page);
    await enter(page);
    const rest = async () => {
      await pose(page, 6, 0, EAST);
      await page.waitForTimeout(700);
    };
    const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

    await rest();
    const idle = await frames(page, 800);
    inPlace(idle.seen, 'idle');
    expect(clips(idle.seen, 'left')).toContain('idle');

    await page.keyboard.down('KeyW');
    await page.waitForTimeout(400);
    const walk = await frames(page, 1500);
    inPlace(walk.seen, 'walking');
    expect(clips(walk.seen, 'left')).toContain('walk');
    // The hands move as he walks.
    expect(spread(walk.seen.map((f) => f.hands.left[1]))).toBeGreaterThan(0.005);
    await shot('walk');

    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(400);
    const run = await frames(page, 1500);
    inPlace(run.seen, 'running');
    expect(clips(run.seen, 'right')).toContain('run');
    await shot('run');
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');

    await rest();
    const jump = await during(page, () => page.keyboard.press('Space'), 1800);
    inPlace(jump, 'jumping and landing');
    expect(clips(jump, 'left')).toContain('jump');
    expect(clips(jump, 'left')).toContain('land');
    expect(Math.max(...jump.map((f) => f.y))).toBeGreaterThan(0.25);

    await rest();
    await page.keyboard.down('ControlLeft');
    await page.waitForTimeout(700);
    const down = await frames(page, 700);
    inPlace(down.seen, 'crouched');
    expect(clips(down.seen, 'left')).toContain('crouch');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(400);
    const creep = await frames(page, 1500);
    inPlace(creep.seen, 'crouch walking');
    expect(clips(creep.seen, 'left')).toContain('crouch_walk');
    await shot('crouch-walk');
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ControlLeft');
    expect(problems).toEqual([]);
  });

  test('crouching is slower, lower, cannot jump, and never passes a wall or the floor', async ({ page }) => {
    test.setTimeout(400_000);
    const problems = watch(page);
    await enter(page);

    for (const key of ['KeyC', 'ControlLeft', 'ControlRight']) {
      await pose(page, 6, 0, EAST);
      await page.keyboard.down(key);
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(600);
      const creep = await frames(page, 1200);
      expect(creep.speed, key).toBeGreaterThan(PLAYER.crouchSpeed - 0.3);
      expect(creep.speed, key).toBeLessThan(PLAYER.crouchSpeed + 0.3);
      // Shift does not speed up a crouch, and Space does not leave the floor.
      await page.keyboard.down('ShiftLeft');
      const held = frames(page, 900);
      await page.keyboard.press('Space');
      const result = await held;
      expect(result.speed, key).toBeLessThan(PLAYER.crouchSpeed + 0.3);
      expect(Math.max(...result.seen.map((f) => f.y)), key).toBe(0);
      for (const f of result.seen) expect(f.eye).toBeCloseTo(PLAYER.crouchHeight, 1);
      await page.keyboard.up('ShiftLeft');
      await page.keyboard.up('KeyW');
      await page.keyboard.up(key);
      await expect.poll(async () => (await player(page)).eye, key).toBeCloseTo(PLAYER.eyeHeight, 2);
    }

    await page.keyboard.down('KeyC');
    await page.keyboard.down('KeyW');
    const runs = [
      ['church door', toWorld(church, 0, 9), church],
      ['house side wall', toWorld(house, -6.5, 0), house],
      ['house back wall', toWorld(house, 0, -6), house],
      ['fountain', { x: 4.5, z: 0 }, { x: 0, z: 0 }],
      ['locked rear gate', { x: 24, z: -27.5 }, { x: 24, z: -30 }],
    ] as const;
    for (const [name, from, to] of runs) {
      await pose(page, from.x, from.z, Math.atan2(from.x - to.x, from.z - to.z));
      // Long enough to arrive and keep pushing.
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      await page.waitForTimeout((length / PLAYER.crouchSpeed) * 1000 + 1500);
      const end = await player(page);
      expect(end.y, name).toBe(0);
      expect(end.overlap, `${name}: pressed into it`).toBeLessThan(0.12);
      const along = ((end.x - from.x) * (to.x - from.x) + (end.z - from.z) * (to.z - from.z)) / length;
      expect(along, `${name}: went through`).toBeLessThan(length);
      expect(along, `${name}: never got there`).toBeGreaterThan(0.5);
      // With the torch out of the picture, the hands are still in front of the wall.
      inPlace((await frames(page, 100)).seen, name);
    }

    // The open front door lets a crouching player in.
    const outside = toWorld(house, 0, house.depth / 2 + 1);
    await pose(page, outside.x, outside.z, house.rotation);
    await expect
      .poll(async () => {
        const at = await player(page);
        return (at.x - house.x) * Math.sin(house.rotation) + (at.z - house.z) * Math.cos(house.rotation);
      }, { message: 'got inside', timeout: 60_000 })
      .toBeLessThan(house.depth / 2 - 0.5);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyC');
    expect(problems).toEqual([]);
  });

  test('holding Ctrl asks before the page is left; nothing else does', async ({ page }) => {
    await enter(page);
    const asks = () =>
      page.evaluate(() => {
        const leaving = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(leaving);
        return leaving.defaultPrevented;
      });
    expect(await asks()).toBe(false);
    await page.keyboard.down('ControlLeft');
    expect(await asks()).toBe(true);
    await page.keyboard.up('ControlLeft');
    expect(await asks()).toBe(false);
  });

  test('picking up, switching and using are what the arms do, and the beam leaves the lens', async ({ page }, info) => {
    test.setTimeout(400_000);
    const problems = watch(page);
    await enter(page);
    const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

    expect((await arms(page)).torch).toBe(false);
    await standAt(page, 'flashlight');
    await during(page, () => page.keyboard.press('KeyE'), 2600);
    expect(await tookWith(page)).toEqual(['flashlight', 'right']);
    expect((await arms(page)).torch).toBe(true);

    await pose(page, 6, 0, EAST);
    await page.waitForTimeout(1200);
    /** Screen distance from the lens to where the beam starts. */
    const gap = (f: Frame) => Math.hypot(f.lens[0] - f.beam!.from[0], f.lens[1] - f.beam!.from[1]);
    const held = await frames(page, 600);
    for (const f of held.seen) {
      expect(f.beam!.reach).toBe(1);
      expect(gap(f), 'beam starts at the lens').toBeLessThan(0.004);
    }
    await shot('torch');

    // The torch moves as he does: it is not fixed to the screen.
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(400);
    const walking = await frames(page, 1500);
    inPlace(walking.seen, 'walking with the torch');
    expect(clips(walking.seen, 'right')).toContain('torch_walk');
    expect(spread(walking.seen.map((f) => f.lens[1]))).toBeGreaterThan(0.006);
    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(400);
    const running = await frames(page, 1500);
    inPlace(running.seen, 'running with the torch');
    expect(spread(running.seen.map((f) => f.lens[1]))).toBeGreaterThan(0.012);
    for (const f of running.seen) expect(gap(f)).toBeLessThan(0.004);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(700);
    const jumping = await during(page, () => page.keyboard.press('Space'), 1500);
    inPlace(jumping, 'jumping with the torch');
    expect(spread(jumping.map((f) => f.lens[1]))).toBeGreaterThan(0.006);

    const off = await during(page, () => page.keyboard.press('KeyF'));
    expect(clips(off, 'right')).toContain('torch_click');
    await expect.poll(async () => (await arms(page)).torch).toBe(false);
    expect((await arms(page)).beam).toBeNull();
    await page.keyboard.press('KeyF');
    await expect.poll(async () => (await arms(page)).torch).toBe(true);

    // Against a wall the lens is beyond it: the light stays on this side.
    const from = toWorld(house, -6.5, 0);
    await pose(page, from.x, from.z, Math.atan2(from.x - house.x, from.z - house.z));
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(3000);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(600);
    const at = await player(page);
    const blocked = await arms(page);
    expect(blocked.beam!.reach).toBeLessThan(1);
    const start = { x: blocked.beam!.origin[0], z: blocked.beam!.origin[2] };
    for (const wall of WALLS) {
      expect(segmentHitsBox(at, start, wall), 'light on the far side of a wall').toBe(false);
    }
    // Pressed against it, the light is no nearer the wall than the player is.
    expect(Math.hypot(start.x - at.x, start.z - at.z), 'light drawn back to the player').toBeLessThan(0.05);
    await shot('wall');

    // Indoors, and using something: the free hand reaches while the torch stays up.
    await standAt(page, 'radio');
    await page.waitForTimeout(600);
    const using = await during(page, () => page.keyboard.press('KeyE'));
    expect(clips(using, 'left')).toContain('interact');
    expect(clips(using, 'right')).toEqual(new Set(['torch']));
    await shot('radio');
    await standAt(page, 'fuse');
    await during(page, () => page.keyboard.press('KeyE'), 2600);
    expect(await tookWith(page)).toEqual(['fuse', 'left']);

    // Nothing attacks bare-handed. A hit taken does play the damage clip (see pipe.spec.ts for it in a fight).
    expect(await page.evaluate(() => window.__arms!.play('attack'))).toBe(false);
    expect(problems).toEqual([]);
  });
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test.describe(`touch ${viewport.width}x${viewport.height} (emulated)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the arms answer the joystick and buttons, and Crouch works', async ({ page }, info) => {
      test.setTimeout(400_000);
      const problems = watch(page);
      await enter(page, { touch: true });
      const cdp: CDPSession = await page.context().newCDPSession(page);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const down = { x: 120, y: 260, id: 1 };
      const thumb = { x: 120, y: 190, id: 1 };

      const boxes = await page.locator('.touch-button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().toJSON()));
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
        }
      }

      await pose(page, 6, 0, EAST);
      await send('touchStart', [down]);
      await send('touchMove', [thumb]);
      await page.waitForTimeout(500);
      const walking = await frames(page, 1200);
      inPlace(walking.seen, 'joystick');
      expect(clips(walking.seen, 'left')).toContain('walk');
      await send('touchEnd', []);
      await page.waitForTimeout(700);

      const jumping = await during(page, () => button('Jump').tap(), 1500);
      expect(clips(jumping, 'left')).toContain('jump');

      await button('Crouch').tap();
      await expect(button('Crouch')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => (await player(page)).eye).toBeCloseTo(PLAYER.crouchHeight, 1);
      await pose(page, 6, 0, EAST);
      // The button stays on across a change of place.
      await send('touchStart', [down]);
      await send('touchMove', [thumb]);
      await page.waitForTimeout(600);
      const creeping = await frames(page, 1200);
      inPlace(creeping.seen, 'crouched joystick');
      expect(clips(creeping.seen, 'left')).toContain('crouch_walk');
      expect(creeping.speed).toBeLessThan(PLAYER.crouchSpeed + 0.3);
      await send('touchEnd', []);
      const hopping = await during(page, () => button('Jump').tap(), 800);
      expect(Math.max(...hopping.map((f) => f.y))).toBe(0);
      await page.screenshot({ path: info.outputPath('crouched.png') });
      await button('Crouch').tap();
      await expect.poll(async () => (await player(page)).eye).toBeCloseTo(PLAYER.eyeHeight, 2);

      await standAt(page, 'flashlight');
      await during(page, () => button('Use').tap(), 2600);
      expect(await tookWith(page)).toEqual(['flashlight', 'right']);
      await pose(page, 6, 0, EAST);
      await page.waitForTimeout(1000);
      inPlace((await frames(page, 500)).seen, 'torch');
      await page.screenshot({ path: info.outputPath('torch.png') });
      await button('Light').tap();
      await expect.poll(async () => (await arms(page)).torch).toBe(false);
      expect(problems).toEqual([]);
    });
  });
}
