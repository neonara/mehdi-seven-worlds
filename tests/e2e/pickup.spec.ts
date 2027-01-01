/**
 * Taking things by hand, in the production build: the hand gets there, the thing does not move before it does, it is
 * the player's exactly once, and nothing that interrupts it leaves the hands stuck. Automated: not a human playtest or
 * a real phone.
 */
import { devices, expect, test, type Page } from '@playwright/test';

const PARTS = ['fuse', 'canister', 'gear'];
type Id = 'flashlight' | 'fuse' | 'canister' | 'gear' | 'supplies-house-a' | 'key' | 'pipe' | 'handgun' | 'handgun-ammo' | 'rifle';

async function enter(page: Page, touch = false) {
  await page.goto('/?debug');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('mehdi.opening', 'never'); });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__held && window.__pickup, null, { timeout: 60_000 });
  if (touch) await page.getByRole('button', { name: 'Skip' }).tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await page.waitForFunction(() => 'handgun' in window.__held!.guns() && 'rifle' in window.__held!.guns());
  // Every frame from here on is noted: what the hands do, and what is the player's.
  await page.evaluate(() => {
    const w = window as unknown as { log: Frame[] };
    w.log = [];
    type Frame = { phase: string | null; of: string; moved: number; has: string; pose: number };
    const note = () => {
      const p = window.__pickup!();
      const s = window.__story!.getState().story;
      const a = window.__arsenal!.getState().a;
      const last = w.log.at(-1);
      const frame = { phase: p.phase, of: p.hold?.id ?? '', moved: p.phase && p.hold ? p.hold.moved : 0, has: [...s.items, ...s.supplies, ...a.taken, ...(s.weapon ? ['pipe'] : [])].join(' '), pose: window.__game!.getState().pitch };
      if (!last || last.phase !== frame.phase || last.has !== frame.has || last.of !== frame.of || frame.moved !== last.moved) w.log.push(frame);
      requestAnimationFrame(note);
    };
    note();
  });
}

/** Puts the story where the thing can be taken, and the player in front of it. */
async function stand(page: Page, id: Id, { lit = false, back = 0 } = {}) {
  await page.evaluate(({ id, lit, PARTS }) => {
    const s = window.__story!;
    const late = id === 'key' || id === 'rifle';
    s.setState({
      story: {
        ...s.getState().story,
        items: [...(id === 'flashlight' ? [] : ['flashlight']), ...(late ? PARTS : [])],
        installed: late ? PARTS : [],
        generatorOn: late,
        churchOpen: late,
        flashlightOn: lit,
        weapon: id !== 'pipe' && id !== 'flashlight',
        foesDown: ['watcher'],
      } as never,
      dialogue: { current: null, remaining: 0, queue: [] },
    });
    if (id === 'handgun-ammo') window.__arsenal!.getState().collect('handgun');
  }, { id, lit, PARTS });
  const offered = () => page.evaluate(() => window.__offer!() ?? window.__story!.getState().target);
  const at = await page.evaluate((id) => {
    const named = window.__three!().scene.getObjectByName('pick:pipe')?.position;
    const p = [...window.__spots!, ...window.__finds!].find((p) => p.id === id);
    return p ? { x: p.x, z: p.z, yaw: p.yaw } : { x: named!.x, z: named!.z, yaw: 0 };
  }, id);
  for (const far of [1.1, 1.4, 1.75])
    for (let k = 0; k < 12; k++) {
      const a = at.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      const spot = { x: at.x + Math.sin(a) * far, z: at.z + Math.cos(a) * far };
      const free = await page.evaluate(({ x, z, at }) => {
        window.__game!.setPose(x, z, Math.atan2(x - at.x, z - at.z), -0.4);
        return window.__game!.getState().overlap < 0.01;
      }, { ...spot, at });
      if (!free) continue;
      await page.waitForTimeout(90);
      if ((await offered()) !== id) continue;
      if (back) await page.evaluate(({ a, at, back }) => window.__game!.setPose(at.x + Math.sin(a) * back, at.z + Math.cos(a) * back, a, -0.4), { a, at, back });
      return;
    }
  throw new Error(`nowhere to take the ${id} from`);
}

const pickup = (page: Page) => page.evaluate(() => { const p = window.__pickup!(); return { ...p, hold: p.hold && { ...p.hold, thing: null } }; });
const has = (page: Page, id: string) => page.evaluate((id) => { const s = window.__story!.getState().story; return [...s.items, ...s.supplies, ...window.__arsenal!.getState().a.taken, ...(s.weapon ? ['pipe'] : [])].includes(id); }, id);
const log = (page: Page) => page.evaluate(() => (window as unknown as { log: { phase: string | null; of: string; moved: number; has: string }[] }).log);
const inPhase = (page: Page, phase: string) => page.waitForFunction((phase) => window.__pickup!().phase === phase, phase);
const done = (page: Page) => page.waitForFunction(() => window.__pickup!().phase === null);
const drawn = (page: Page, id: string) => page.evaluate((id) => !!window.__three!().scene.getObjectByName(id)?.visible, id);

/** Presses the button and checks everything a finished pickup has to be. */
async function take(page: Page, id: Id, press = () => page.keyboard.press('e')) {
  const before = await pickup(page);
  const name = id.startsWith('supplies') ? `bandage-${id}` : `pick:${id}`;
  expect(await drawn(page, name)).toBe(true);
  await page.evaluate(() => ((window as unknown as { log: unknown[] }).log.length = 0));
  await press();
  await page.waitForFunction((n) => window.__pickup!().taken > n, before.taken);
  await done(page);
  const after = await pickup(page);
  expect(after.taken).toBe(before.taken + 1);
  expect(after.cancelled).toBe(before.cancelled);
  // The hand met it, with at least two fingers on it, and no finger deep in it.
  expect(after.hold!.id).toBe(id);
  expect(after.hold!.apart).toBeLessThan(0.03);
  expect(after.hold!.touching.length).toBeGreaterThanOrEqual(2);
  expect(after.hold!.deepest).toBeGreaterThan(-0.03);
  // It lay still, and was not the player's, until the fingers had closed.
  const frames = await log(page);
  const early = frames.filter((f) => ['clear', 'approach', 'reach', 'grip'].includes(f.phase ?? ''));
  expect(early.some((f) => f.of === id)).toBe(true);
  for (const f of early) {
    // (Until the hand has planned its way, the report is still about the thing before this one.)
    if (f.of === id) expect(f.moved).toBeLessThan(1e-3);
    expect(f.has.split(' ')).not.toContain(id);
  }
  // Then it went with the hand: no leap from one frame to the next.
  const lifted = frames.filter((f) => f.phase === 'lift');
  expect(Math.max(...lifted.map((f) => f.moved))).toBeGreaterThan(0.1);
  expect(lifted[0].moved).toBeLessThan(0.12);
  // It is the player's, and no longer in the village: neither the thing nor the copy in the hand.
  expect(await has(page, id)).toBe(true);
  expect(await drawn(page, name)).toBe(false);
  expect(await drawn(page, 'in-hand')).toBe(false);
}

/** Whether a gun is drawn in the hand. */
const held = (page: Page, id: string) =>
  page.evaluate((id) => { const g = window.__held!.guns()[id] as { visible?: boolean; root?: { visible: boolean } }; return (g.root ?? g).visible === true; }, id);

const noLock = async (page: Page) => {
  const from = await page.evaluate(() => window.__game!.getState());
  await page.keyboard.down('s');
  await expect.poll(async () => { const g = await page.evaluate(() => window.__game!.getState()); return Math.hypot(g.x - from.x, g.z - from.z); }).toBeGreaterThan(0.3);
  await page.keyboard.up('s');
};

test('small things, parts, the canister and a bandage are taken by hand', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await enter(page);
  for (const id of ['flashlight', 'fuse', 'canister', 'gear', 'supplies-house-a', 'key'] as const) {
    await stand(page, id);
    await take(page, id);
    // The torch comes up in the hand that took it.
    if (id === 'flashlight') await expect.poll(() => page.evaluate(() => window.__arms!.state().torch)).toBe(true);
  }
  await noLock(page);
  expect(problems).toEqual([]);
});

test('weapons are taken by hand, come up ready, and change by going down and up', async ({ page }) => {
  await enter(page);
  await stand(page, 'pipe');
  await take(page, 'pipe');
  await expect.poll(() => page.evaluate(() => window.__arms!.state().pipe !== null)).toBe(true);
  await stand(page, 'handgun');
  await take(page, 'handgun');
  const active = () => page.evaluate(() => window.__loadout!.getState().l.active);
  expect(await active()).toBe(1);
  await expect.poll(() => held(page, 'handgun')).toBe(true);
  // Only once some of it has been used is there room for more.
  await stand(page, 'handgun-ammo');
  const spare = () => page.evaluate(() => window.__arsenal!.getState().a.handgun.reserve);
  const had = await spare();
  await take(page, 'handgun-ammo');
  expect(await spare()).toBe(had + 12);
  await stand(page, 'rifle');
  await take(page, 'rifle');
  expect(await active()).toBe(2);
  // Changing: the old one is still in the hand on its way down, the new one only comes up from below.
  const wrist = () => page.evaluate(() => {
    const seen = (id: string) => { const g = window.__held!.guns()[id] as { visible?: boolean; root?: { visible: boolean } }; return (g.root ?? g).visible === true; };
    return { y: window.__arms!.state().hands.left[1], rifle: seen('rifle'), handgun: seen('handgun'), l: window.__loadout!.getState().l };
  });
  const ready = await wrist();
  await page.keyboard.press('2');
  let swapped = 0;
  for (let i = 0; i < 200; i++) {
    const now = await wrist();
    expect(now.rifle).not.toBe(now.handgun);
    if (now.handgun && !swapped) swapped = now.y;
    if (now.l.active === 1 && now.l.left === 0) break;
  }
  expect(swapped).toBeGreaterThan(ready.y + 0.1);
  expect(await active()).toBe(1);
});

test('with the torch on the other hand takes it, and crouched it is taken as well', async ({ page }) => {
  await enter(page);
  await stand(page, 'gear', { lit: true });
  await take(page, 'gear');
  expect((await pickup(page)).hold!.hand).toBe('left');
  // Its weapon is back in the hand.
  await expect.poll(() => page.evaluate(() => window.__arms!.state().pipe !== null)).toBe(true);
  await stand(page, 'canister');
  await page.keyboard.down('c');
  await page.waitForTimeout(500);
  await take(page, 'canister');
  await page.keyboard.up('c');
  expect((await pickup(page)).hold!.hand).toBe('right');
});

test('out of reach nothing happens; pressing twice takes it once', async ({ page }) => {
  await enter(page);
  await stand(page, 'fuse', { back: 2.6 });
  await page.waitForTimeout(150);
  await page.keyboard.press('e');
  await page.waitForTimeout(300);
  expect((await pickup(page)).phase).toBeNull();
  expect(await has(page, 'fuse')).toBe(false);
  await stand(page, 'fuse');
  await take(page, 'fuse', async () => {
    for (let i = 0; i < 6; i++) await page.keyboard.press('e');
  });
  await page.keyboard.press('e');
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__story!.getState().story.items.filter((i) => i === 'fuse').length)).toBe(1);
  expect((await pickup(page)).taken).toBe(1);
});

test('a jump, a dodge, a blow or walking off lets go of it, and it can be taken after all', async ({ page }) => {
  await enter(page);
  const breaks: [string, () => Promise<unknown>][] = [
    ['jump', () => page.keyboard.press('Space')],
    ['dodge', () => page.keyboard.press('v')],
    ['blow', () => page.evaluate(() => window.__strike!(5, 'pickup-test'))],
    ['walking off', () => page.evaluate(() => window.__game!.setPose(0, 0, 0))],
  ];
  for (const [n, [what, happen]] of breaks.entries()) {
    await stand(page, 'canister');
    await page.waitForTimeout(500);
    await page.keyboard.press('e');
    await inPhase(page, 'reach');
    await happen();
    await page.waitForFunction((n) => window.__pickup!().cancelled > n, n, { timeout: 5_000 }).catch(() => { throw new Error(`${what} did not let go`); });
    await done(page);
    expect(await has(page, 'canister')).toBe(false);
    expect(await drawn(page, 'pick:canister')).toBe(true);
    expect(await drawn(page, 'in-hand')).toBe(false);
  }
  await noLock(page);
  await stand(page, 'canister');
  await page.waitForTimeout(500);
  await take(page, 'canister');
});

test('an attack or the torch pressed meanwhile is not lost', async ({ page }) => {
  await enter(page);
  const swings = () => page.evaluate(() => window.__vitals!.getState().v.stamina);
  // Before it is in the hand, an attack lets go of it, and lands at once.
  await stand(page, 'gear', { lit: true });
  await page.keyboard.press('e');
  await inPhase(page, 'reach');
  await page.mouse.click(400, 300);
  await expect.poll(swings, { intervals: [20], timeout: 2_000 }).toBeLessThan(100);
  expect(await has(page, 'gear')).toBe(false);
  await page.waitForTimeout(2_500);
  // Once it is, it is kept and put away quickly.
  await stand(page, 'gear', { lit: true });
  await page.keyboard.press('e');
  await inPhase(page, 'lift');
  const full = await swings();
  await page.mouse.click(400, 300);
  await expect.poll(swings, { intervals: [20], timeout: 1_000 }).toBeLessThan(full);
  expect(await has(page, 'gear')).toBe(true);
  // The torch goes on when the hand that holds it is free.
  await stand(page, 'canister');
  await page.waitForTimeout(500);
  const lit = () => page.evaluate(() => window.__story!.getState().story.flashlightOn);
  await page.keyboard.press('e');
  await inPhase(page, 'grip');
  await page.keyboard.press('f');
  expect(await lit()).toBe(false);
  await done(page);
  await expect.poll(lit).toBe(true);
});

test.describe('touch', () => {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7 landscape'];
  test.use(phone);
  test('the Use button takes it by hand', async ({ page }) => {
    await enter(page, true);
    await stand(page, 'canister');
    await take(page, 'canister', () => page.getByRole('button', { name: 'Use', exact: true }).tap());
    await stand(page, 'handgun');
    await take(page, 'handgun', () => page.getByRole('button', { name: 'Use', exact: true }).tap());
  });
});
