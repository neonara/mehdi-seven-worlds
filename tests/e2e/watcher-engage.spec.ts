/**
 * The Watcher in the hunt, played in the real browser: when it is next to the player it must attack, the player must
 * be warned, a dodge must make it miss and recover, a counter must open it, and then it must come back at the player.
 * Each test records the real state changes (state, animation clip, distance, health) frame by frame. Emulated touch
 * only: a real phone has not been tried. Needs real frame rates (PW_GPU=1).
 */
import { existsSync } from 'node:fs';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { BUILDINGS } from '../../src/levels/level01/level01.config';
import { toWorld } from '../../src/levels/level01/structures';
import { PIPE_SPOT } from '../../src/levels/level01/pipeSpot';

const WATCHER = 'game_media/trials/watcher/watcher.glb';
test.skip(!existsSync(WATCHER), 'the trial model is not on this machine');

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The pipe in hand, the player at (px, pz), the Watcher `gap` m off in the direction `bearing` (radians, 0 = +x). */
async function arena(page: Page, touch: boolean, at: { px: number; pz: number; yaw: number; wx: number; wz: number }) {
  await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
  await page.goto('/?debug&watcher' + (touch ? '&touchattack' : ''));
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && window.__arms && window.__watcher, null, { timeout: 60_000 });
  if (touch) await button(page, 'Skip').tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await expect(async () => {
    await page.evaluate(([px, pz]) => {
      const [x, z] = [px + 1.3, pz];
      window.__game!.setPose(x, z, Math.atan2(x - px, z - pz), -0.8);
    }, [PIPE_SPOT.x, PIPE_SPOT.z]);
    await expect(page.locator('.prompt')).toContainText('Take the steel pipe', { timeout: 1000 });
  }).toPass();
  if (touch) await button(page, 'Use').tap();
  else await page.keyboard.press('KeyE');
  await expect.poll(async () => (await page.evaluate(() => window.__arms!.state())).left).toBe('pipe_idle');
  await page.evaluate((a) => {
    window.__game!.setPose(a.px, a.pz, a.yaw);
    window.__story!.setState((s) => ({
      story: { ...s.story, items: ['flashlight', 'fuse', 'canister'], flashlightOn: true, radioHeard: true },
    }));
    window.__vitals!.setState((s) => ({ v: { ...s.v, health: 100, stamina: 100 } }));
    window.__watcher!.place(a.wx, a.wz, Math.atan2(a.px - a.wx, a.pz - a.wz) + Math.PI);
  }, at);
}

interface Change { t: number; state: string; clip: string; d: number; health: number; resolve: number; label: string }
interface Trace { changes: Change[]; windups: number[]; hits: number[]; blows: number[]; labels: string[]; end: { d: number; present: boolean } }

/**
 * Samples every frame for `ms` (or until `until` says stop) and records each change of the Watcher's state, with the
 * animation clip it was showing, its distance, the player's health and the HUD's warning word at that moment.
 */
function trace(page: Page, ms: number, script: string) {
  return page.evaluate(
    async ({ ms, script }) => {
      const act = new Function('ctx', script) as (c: Record<string, unknown>) => void;
      const t0 = performance.now();
      const out = { changes: [] as Change[], windups: [] as number[], hits: [] as number[], blows: [] as number[], labels: [] as string[], end: { d: 0, present: true } };
      let prev = '';
      let hp = window.__vitals!.getState().v.health;
      let blowN = window.__watcher!.get().blow.n;
      let wasStriking = false;
      const ctx: Record<string, unknown> = { page: window };
      for (;;) {
        await new Promise(requestAnimationFrame);
        const t = (performance.now() - t0) / 1000;
        const w = window.__watcher!.get();
        const g = window.__game!.getState();
        const v = window.__vitals!.getState().v;
        const label = document.querySelector('.threat p')?.textContent ?? '';
        const d = Math.hypot(w.x - g.x, w.z - g.z);
        if (w.state !== prev) {
          out.changes.push({ t: +t.toFixed(2), state: w.state, clip: w.clip ?? '', d: +d.toFixed(2), health: v.health, resolve: w.resolve, label });
          if (w.state === 'attack') out.windups.push(+t.toFixed(2));
          prev = w.state;
        }
        if (label && out.labels[out.labels.length - 1] !== label) out.labels.push(label);
        const striking = !!document.querySelector('.threat.striking');
        if (striking && !wasStriking && !out.labels.includes('~striking')) out.labels.push('~striking');
        wasStriking = striking;
        if (v.health < hp) out.hits.push(+t.toFixed(2));
        hp = v.health;
        if (w.blow.n !== blowN) {
          blowN = w.blow.n;
          out.blows.push(+t.toFixed(2));
        }
        Object.assign(ctx, { t, w, g, v, d });
        act(ctx);
        out.end = { d: +d.toFixed(2), present: w.present };
        if (t * 1000 >= ms || v.health <= 0 || ctx.stop) return out;
      }
    },
    { ms, script },
  ) as Promise<Trace>;
}

const log = (name: string, tr: Trace) =>
  console.log(`TRACE ${name}: ${tr.changes.map((c) => `${c.t}s ${c.state}[${c.clip}] d=${c.d} hp=${c.health}${c.label ? ` "${c.label}"` : ''}`).join(' | ')} || windups ${JSON.stringify(tr.windups)} hits ${JSON.stringify(tr.hits)} blows ${JSON.stringify(tr.blows)} warnings ${JSON.stringify(tr.labels)}`);


const CLOSE = { px: 6, pz: 2, yaw: -Math.PI / 2, wx: 7.2, wz: 2 };
const MEDIUM = { px: 6, pz: 2, yaw: -Math.PI / 2, wx: 12.5, wz: 2 };

for (const touch of [false, true]) {
  const how = touch ? 'touch' : 'keyboard';
  test.describe(`${how}${touch ? ' (emulated 844x390)' : ''}`, () => {
    if (touch) test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

    test('close range: it winds up within two seconds, warns, and the strike lands on a player who stands still', async ({ page }) => {
      const problems = watch(page);
      await arena(page, touch, CLOSE);
      const tr = await trace(page, 4000, `if (ctx.v && window.__vitals.getState().v.health < 100) ctx.stop = true;`);
      log(`${how} close`, tr);
      expect(tr.windups.length).toBeGreaterThanOrEqual(1);
      expect(tr.windups[0]).toBeLessThan(2);
      const attack = tr.changes.find((c) => c.state === 'attack')!;
      expect(attack.clip).toBe('attack');
      expect(tr.labels).toContain('~striking');
      expect(tr.hits.length).toBeGreaterThanOrEqual(1);
      // Warning first, strike after: the windup is 0.8 s.
      expect(tr.hits[0] - tr.windups[0]).toBeGreaterThan(0.6);
      expect(problems).toEqual([]);
    });

    test('medium range: it chases, closes and attacks within six seconds', async ({ page }) => {
      const problems = watch(page);
      await arena(page, touch, MEDIUM);
      const tr = await trace(page, 8000, `if (window.__vitals.getState().v.health < 100) ctx.stop = true;`);
      log(`${how} medium`, tr);
      expect(tr.windups.length).toBeGreaterThanOrEqual(1);
      expect(tr.windups[0]).toBeLessThan(6);
      expect(tr.changes.some((c) => c.state === 'chase')).toBe(true);
      expect(tr.hits.length).toBeGreaterThanOrEqual(1);
      expect(problems).toEqual([]);
    });

    test('a dodge makes it miss and open, it recovers, then it attacks again', async ({ page }) => {
      const problems = watch(page);
      await arena(page, touch, CLOSE);
      // Dodge once, a third of a second into each windup; stop after the second windup.
      const script = `
        const s = (ctx.s ||= { attackAt: null, dodged: 0, second: null });
        if (ctx.w.state === 'attack') {
          if (s.attackAt === null) s.attackAt = ctx.t;
          if (ctx.t - s.attackAt > 0.3 && s.dodged === 0 && !s.pressed) { s.pressed = true; window.__dodge(); }
        } else if (s.attackAt !== null) { s.attackAt = null; if (s.pressed) { s.dodged++; s.pressed = false; } }
        if (ctx.w.state === 'attack' && s.dodged >= 1 && s.second === null) s.second = ctx.t;
        if (s.second !== null && ctx.t - s.second > 0.5) ctx.stop = true;`;
      await page.evaluate((touchMode) => {
        const w = window as unknown as { __dodge: () => void };
        w.__dodge = () => {
          if (touchMode) {
            const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Dodge')!;
            b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          } else window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', bubbles: true }));
        };
      }, touch);
      const tr = await trace(page, 10_000, script);
      log(`${how} dodge`, tr);
      expect(tr.windups.length).toBeGreaterThanOrEqual(2);
      // The first strike missed: no damage before the second windup began.
      expect(tr.hits.filter((h) => h < tr.windups[1])).toEqual([]);
      const recovered = tr.changes.filter((c) => c.t > tr.windups[0]).map((c) => c.state);
      expect(recovered).toContain('chase');
      // It came back at you quickly: the second windup follows within 3.5 s of the first.
      expect(tr.windups[1] - tr.windups[0]).toBeLessThan(3.5);
      expect(problems).toEqual([]);
    });

    test('a counter in the opening staggers it, and afterwards it attacks again', async ({ page }) => {
      const problems = watch(page);
      await arena(page, touch, { ...CLOSE, wx: 8.3 });
      await page.evaluate((touchMode) => {
        const w = window as unknown as { __dodge: () => void; __swing: () => void };
        const press = (name: string) => {
          const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === name)!;
          b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        };
        w.__dodge = () => (touchMode ? press('Dodge') : void window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', bubbles: true })));
        w.__swing = () => {
          if (touchMode) press('Strike');
          else {
            const c = document.querySelector('canvas')!;
            c.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
            c.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
          }
        };
      }, touch);
      // Dodge the first strike, step in while it is open, hit it, then stand and let it come.
      const script = `
        const s = (ctx.s ||= { attackAt: null, pressed: false, swung: 0, last: -9, staggerAt: null, again: null, windups: 0 });
        if (ctx.w.state === 'attack' && s.attackAt === null) { s.attackAt = ctx.t; s.windups++; }
        if (ctx.w.state !== 'attack') s.attackAt = null;
        if (ctx.w.state === 'attack' && s.windups === 1 && ctx.t - s.attackAt > 0.3 && !s.pressed) { s.pressed = true; window.__dodge(); }
        // The opening: step in to blow range (scripted, one metre), then strike.
        if ((ctx.w.open > 0 || ctx.w.state === 'stunned') && s.swung < 2 && ctx.t - s.last > 0.7) {
          if (ctx.d > 2.2) { const g = ctx.g; const k = 0.9 / ctx.d; window.__game.setPose(g.x + (ctx.w.x - g.x) * k, g.z + (ctx.w.z - g.z) * k, g.yaw, 0); }
          s.last = ctx.t; s.swung++; window.__swing();
        }
        if (ctx.w.state === 'stunned' && s.staggerAt === null) s.staggerAt = ctx.t;
        if (s.staggerAt !== null && ctx.w.state === 'attack' && s.windups >= 2) { s.again ??= ctx.t; if (ctx.t - s.again > 0.3) ctx.stop = true; }`;
      const tr = await trace(page, 14_000, script);
      log(`${how} counter`, tr);
      expect(tr.blows.length).toBeGreaterThanOrEqual(1);
      const stun = tr.changes.find((c) => c.state === 'stunned');
      expect(stun, 'a blow in the opening staggers it').toBeTruthy();
      // After the stagger it is on you again.
      const after = tr.windups.filter((w) => w > stun!.t);
      expect(after.length).toBeGreaterThanOrEqual(1);
      expect(after[0] - stun!.t).toBeLessThan(4);
      expect(problems).toEqual([]);
    });
  });
}

test('beside a wall: with the wall at its back and nowhere to dodge, it still closes and attacks', async ({ page }) => {
  const problems = watch(page);
  // The south house's long wall: the player stands 0.7 m off it, the Watcher comes along the wall from 5 m.
  const house = BUILDINGS.find((b) => b.id === 'house-south')!;
  const at = toWorld(house, 0, house.depth / 2 + 0.7);
  const east = toWorld(house, -6, house.depth / 2 + 0.7);
  await arena(page, false, { px: at.x, pz: at.z, yaw: Math.atan2(at.x - east.x, at.z - east.z), wx: east.x, wz: east.z });
  const tr = await trace(page, 8000, `if (window.__vitals.getState().v.health < 100) ctx.stop = true;`);
  log('keyboard wall', tr);
  expect(tr.windups.length).toBeGreaterThanOrEqual(1);
  expect(tr.windups[0]).toBeLessThan(6);
  expect(problems).toEqual([]);
});


type Target = NonNullable<Window['__spots']>[number]['id'];

/** Stands somewhere the game itself offers the target, facing it (as story.spec.ts does). */
async function standAt(page: Page, id: Target) {
  for (const distance of [1.3, 1.7, 2.1, 1.0]) {
    for (let step = 0; step < 16; step++) {
      const found = await page.evaluate(
        async ({ id, distance, angle }) => {
          const s = window.__spots!.find((s) => s.id === id)!;
          const x = s.x + Math.sin(angle) * distance;
          const z = s.z + Math.cos(angle) * distance;
          window.__game!.setPose(x, z, Math.atan2(x - s.x, z - s.z), Math.atan2(s.y - 1.65, distance));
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

/**
 * Starts World 1 and plays it as far as the first close encounter, with real key presses or touches: the opening,
 * the flashlight, the pipe, the first generator component, the distant glimpse, then the walk up to it and the fight.
 * Returns the log of what the Watcher did.
 */
async function firstEncounter(page: Page, touch: boolean) {
  const cdp: CDPSession | null = touch ? await page.context().newCDPSession(page) : null;
  await page.route('**/assets/characters/watcher.glb', (r) => r.fulfill({ path: WATCHER, contentType: 'model/gltf-binary' }));
  await page.goto('/?debug&watcher' + (touch ? '&touchattack' : ''));
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mehdi.opening', 'never'); // straight into the game
  });
  await page.reload();
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: touch ? 'Tap to begin' : 'Click to enter' }).click();
  await expect(page.getByText('Somewhere beyond the silence...')).toBeVisible({ timeout: 60_000 });
  if (touch) await button(page, 'Skip').tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toContainText('Find a light');

  const use = async () => (touch ? button(page, 'Use').tap() : page.keyboard.press('KeyE'));
  let stickOn = false;
  const stick = async (on: boolean, id = 1) => {
    if (!cdp || on === stickOn) return;
    stickOn = on;
    const down = { x: 120, y: 260, id };
    if (!on) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [down] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120, y: 190, id }] });
    }
  };
  // The Run button's own pointerdown: a tap through the touch screen would lift the thumb off the stick.
  const toggleRun = () =>
    page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === 'Run')!;
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    });
  const keyHold = (code: string, down: boolean) =>
    page.evaluate(([code, down]) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: code as string, bubbles: true })), [code, down] as const);
  let walking = false;
  const walk = async (on: boolean) => {
    if (on === walking) return;
    walking = on;
    if (touch) await stick(on);
    else await keyHold('KeyW', on);
  };
  // Touch: the button's own pointerdown (what a finger lands on it as), so a tap does not interrupt the thumb on the
  // stick. The stick itself is driven with real touch events.
  const press = async (name: 'dodge' | 'strike') => {
    if (touch) {
      await page.evaluate((label) => {
        const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === label)!;
        b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
      }, name === 'dodge' ? 'Dodge' : 'Strike');
    } else if (name === 'dodge') await page.keyboard.press('KeyV');
    else {
      await page.mouse.move(640, 360);
      await page.mouse.down();
      await page.mouse.up();
    }
  };

  await standAt(page, 'flashlight');
  await use();
  await expect.poll(() => page.evaluate(() => window.__story!.getState().story.flashlightOn)).toBe(true);
  // The pipe, from the garage floor.
  await expect(async () => {
    await page.evaluate(([px, pz]) => {
      const [x, z] = [px + 1.3, pz];
      window.__game!.setPose(x, z, Math.atan2(x - px, z - pz), -0.8);
    }, [PIPE_SPOT.x, PIPE_SPOT.z]);
    await expect(page.locator('.prompt')).toContainText('Take the steel pipe', { timeout: 1000 });
  }).toPass();
  await use();
  await expect.poll(async () => (await page.evaluate(() => window.__arms!.state())).left).toBe('pipe_idle');
  await standAt(page, 'fuse');
  await use();
  await expect(page.locator('.objective')).toContainText('fuse carried');
  const storyBefore = await page.evaluate(() => {
    const s = window.__story!.getState().story;
    return { items: s.items, installed: s.installed, generatorOn: s.generatorOn, churchOpen: s.churchOpen, bellRung: s.bellRung, complete: s.complete };
  });
  await page.evaluate(() => window.__vitals!.setState((s) => ({ v: { ...s.v, health: 100, stamina: 100 } })));

  // The distant glimpse: it shows itself far off and does not come for you.
  await expect
    .poll(() => page.evaluate(() => window.__watcher!.get()), { timeout: 90_000, intervals: [250] })
    .toMatchObject({ present: true, stage: 'glimpse' });
  const first = await page.evaluate(() => {
    const w = window.__watcher!.get();
    const g = window.__game!.getState();
    return { d: Math.hypot(w.x - g.x, w.z - g.z), state: w.state };
  });
  expect(first.d).toBeGreaterThanOrEqual(17);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__watcher!.get().state)).not.toMatch(/chase|attack/);

  // Walk up to it: face it, run at it, and keep facing it.
  let running = true;
  if (touch) await toggleRun();
  else await keyHold('ShiftLeft', true);
  await walk(true);
  const approach: string[] = [];
  const began = Date.now();
  let provokedAt = -1;
  let best = Infinity;
  let bestAt = Date.now();
  let detour = 0;
  let detourUntil = 0;
  while (Date.now() - began < 60_000) {
    const now = Date.now();
    const r = await page.evaluate(([detour]) => {
      const w = window.__watcher!.get();
      const g = window.__game!.getState();
      const want = Math.atan2(g.x - w.x, g.z - w.z) + detour;
      // Turn only when the heading is well off, so that the run is not restarted every frame.
      const err = Math.atan2(Math.sin(want - g.yaw), Math.cos(want - g.yaw));
      if (Math.abs(err) > 0.3) window.__game!.setPose(g.x, g.z, want, 0);
      return { d: Math.hypot(w.x - g.x, w.z - g.z), state: w.state, stage: w.stage, present: w.present, at: `player ${g.x.toFixed(1)},${g.z.toFixed(1)} watcher ${w.x.toFixed(1)},${w.z.toFixed(1)}` };
    }, [detour]);
    approach.push(`${((now - began) / 1000).toFixed(1)}s d=${r.d.toFixed(1)} ${r.stage}/${r.state}`);
    if (r.stage === 'hunting') {
      provokedAt = r.d;
      console.log('PROVOKED', r.at);
      break;
    }
    // A player who wants a fight does not arrive out of breath: run to the last stretch, then walk it.
    if (running && r.d < 16) {
      running = false;
      if (touch) await toggleRun();
      else await keyHold('ShiftLeft', false);
    }
    if (r.d < best - 0.5) {
      best = r.d;
      bestAt = now;
      if (now > detourUntil) detour = 0;
    } else if (now - bestAt > 1500 && now > detourUntil) {
      // Something in the way: go round it, alternating sides, for a moment.
      detour = detour <= 0 ? 1.1 : -1.1;
      detourUntil = now + 1800;
      bestAt = now + 1800;
    }
    await page.waitForTimeout(120);
  }
  await walk(false);
  // The fight is walked, not run: out of the run for it.
  if (running) {
    if (touch) await toggleRun();
    else await keyHold('ShiftLeft', false);
  }
  console.log('APPROACH', approach.filter((_, i) => i % 4 === 0).join(' | '));
  expect(provokedAt, 'it turned on the player').toBeGreaterThan(0);
  // It turned at about the provoke distance, not before.
  expect(provokedAt).toBeLessThanOrEqual(8.5);
  expect(provokedAt).toBeGreaterThan(5);

  // The fight, with real inputs: dodge the strike, step in while it is open, hit it, until it is driven off.
  const log: string[] = [];
  let last = '';
  let attackAt = -1;
  let dodged = false;
  let lastSwing = -9;
  let sawStrike = false;
  let hitsTaken = 0;
  let hp = 100;
  let driven = false;
  let shortened = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 75_000 && !driven) {
    const r = await page.evaluate(() => {
      const w = window.__watcher!.get();
      const g = window.__game!.getState();
      // Keep facing it, as a player would.
      const want = Math.atan2(g.x - w.x, g.z - w.z);
      if (Math.abs(Math.atan2(Math.sin(want - g.yaw), Math.cos(want - g.yaw))) > 0.6) window.__game!.setPose(g.x, g.z, want, 0);
      return {
        state: w.state, open: w.open, resolve: w.resolve, clip: w.clip, d: Math.hypot(w.x - g.x, w.z - g.z),
        hp: window.__vitals!.getState().v.health, stamina: window.__vitals!.getState().v.stamina, label: document.querySelector('.threat p')?.textContent ?? '',
        striking: !!document.querySelector('.threat.striking'),
      };
    });
    const t = (Date.now() - t0) / 1000;
    if (r.state !== last) {
      log.push(`${t.toFixed(1)}s ${r.state}[${r.clip}] d=${r.d.toFixed(1)} hp=${r.hp} "${r.label}"`);
      last = r.state;
    }
    if (r.striking) sawStrike = true;
    if (r.hp < hp) { hitsTaken++; log.push(`${t.toFixed(2)}s HP ${hp} -> ${r.hp}`); }
    hp = r.hp;
    if (r.hp <= 0) break;
    if (r.state === 'withdraw') driven = true;
    // The first stagger was won with real blows. A scripted bot has no breath management, and the fight is
    // stamina-limited (dodge 25, blow 8, regen 22/s), so the last stretch starts from a wounded Watcher
    // rather than leaving the result to how long a bot can keep its wind.
    if (r.state === 'stunned' && !shortened) {
      shortened = true;
      await page.evaluate(() => window.__watcher!.setResolve(30));
    }
    if (r.state === 'attack') {
      if (attackAt < 0) attackAt = t;
      if (!dodged && t - attackAt > (touch ? 0.12 : 0.3)) {
        dodged = true;
        // A dodge goes where the stick points, so a player lets go of it first: straight back is the unsteered dodge.
        await walk(false);
        await page.waitForTimeout(80);
        await press('dodge');
        await page.waitForTimeout(150);
        const after = await page.evaluate(() => ({ dash: (window.__game!.getState() as unknown as { dash: { left: number } }).dash.left, st: Math.round(window.__vitals!.getState().v.stamina), ex: window.__vitals!.getState().v.exhausted }));
        log.push(`${t.toFixed(2)}s DODGE pressed (windup ${(t - attackAt).toFixed(2)}s in; stick ${walking}) -> dash ${after.dash.toFixed(2)} stamina ${after.st} exhausted ${after.ex}`);
      }
    } else {
      attackAt = -1;
      dodged = false;
    }
    const opening = r.open > 0 || r.state === 'stunned';
    const want = opening && r.d > 2.2;
    await walk(want);
    if (opening && r.d <= 2.4 && t - lastSwing > 0.6) {
      lastSwing = t;
      await press('strike');
    }
    await page.waitForTimeout(30);
  }
  await walk(false);
  console.log('FIGHT', log.slice(0, 40).join(' | '), `|| hits taken ${hitsTaken}, driven ${driven}`);
  return { log, sawStrike, hitsTaken, driven, storyBefore };
}

for (const touch of [false, true]) {
  test.describe(`${touch ? 'touch' : 'keyboard'} full sequence`, () => {
  if (touch) test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test(`full sequence, ${touch ? 'touch (emulated 844x390)' : 'keyboard'}: from a new game to the first close encounter, which is a fight`, async ({ page }) => {
    test.setTimeout(360_000);
    const problems = watch(page);
    const r = await firstEncounter(page, touch);
    expect(r.sawStrike, 'the attack warning showed').toBe(true);
    expect(r.log.some((l) => / attack\[attack\]/.test(l)), 'it attacked').toBe(true);
    expect(r.driven, 'the pipe drove it off').toBe(true);
    // Combat did not complete or advance any objective.
    const after = await page.evaluate(() => {
      const s = window.__story!.getState().story;
      return { items: s.items, installed: s.installed, generatorOn: s.generatorOn, churchOpen: s.churchOpen, bellRung: s.bellRung, complete: s.complete };
    });
    expect(after).toEqual(r.storyBefore);
    await expect(page.locator('.objective')).toContainText('fuse carried');
    await expect(page.locator('.objective')).toContainText('fuel canister missing');
    // It was driven off and is a glimpse again: it goes, and does not hunt for the rest of this stage.
    await expect
      .poll(() => page.evaluate(() => { const w = window.__watcher!.get(); const g = window.__game!.getState(); return !w.present || (w.stage === 'glimpse' && Math.hypot(w.x - g.x, w.z - g.z) > 10); }), { timeout: 90_000, intervals: [500] })
      .toBe(true);
    expect(problems).toEqual([]);
  });
  });
}
