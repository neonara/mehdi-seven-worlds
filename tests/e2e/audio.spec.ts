/**
 * Sound in a real browser with its autoplay block on. It measures what reaches
 * the speakers; it cannot tell whether that sounds good. `allsounds` lifts the
 * mute on unapproved recordings for these tests only (survival.spec.ts checks it).
 */
import { expect, test, type Page } from '@playwright/test';
import manifest from '../../src/data/audio.manifest.json' with { type: 'json' };

test.use({
  launchOptions: {
    args: [
      ...(process.env.PW_GPU ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
      '--autoplay-policy=user-gesture-required',
    ],
  },
});

const stats = (page: Page) => page.evaluate(() => window.__audio!.stats());
const frames = (page: Page, count = 2) =>
  page.evaluate(async (count) => {
    for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
  }, count);
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __played: string[] }).__played);

function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => (m.type() === 'error' || /Sound not loaded|Unknown sound/.test(m.text())) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

/** Into the village with the opening skipped, noting every one-shot asked for. */
async function enter(page: Page) {
  await page.goto('/?debug&allsounds');
  await page.getByRole('button', { name: 'New Game' }).click();
  await page.getByRole('button', { name: 'Click to enter' }).click();
  await page.waitForFunction(() => window.__audio && window.__story?.getState().dialogue.current);
  await page.evaluate(() => {
    const engine = window.__audio!;
    const play = engine.play;
    const played: string[] = [];
    Object.assign(window, { __played: played });
    engine.play = (id, options) => {
      played.push(id);
      return play(id, options);
    };
  });
}

async function skipOpening(page: Page) {
  await page.keyboard.press('Space');
  await expect(page.locator('.objective')).toBeVisible();
  await page.evaluate(() => window.__story!.setState({ dialogue: { current: null, remaining: 0, queue: [] } }));
}

/** Stands where the game offers the target, facing it. */
async function standAt(page: Page, id: string) {
  const found = await page.evaluate(async (id) => {
    const s = window.__spots!.find((s) => s.id === id)!;
    for (const distance of [1.3, 1.7, 2.1, 1]) {
      for (let step = 0; step < 16; step++) {
        const angle = (step / 16) * Math.PI * 2;
        const x = s.x + Math.sin(angle) * distance;
        const z = s.z + Math.cos(angle) * distance;
        window.__game!.setPose(x, z, Math.atan2(x - s.x, z - s.z), Math.atan2(s.y - 1.65, distance));
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        const p = window.__game!.getState();
        if (Math.hypot(p.x - x, p.z - z) < 0.01 && window.__story!.getState().target === id) return true;
      }
    }
    return false;
  }, id);
  expect(found, `somewhere to stand for ${id}`).toBe(true);
}

test('sound starts with the first click and survives pause and restart', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await expect.poll(async () => (await stats(page)).state).toBe('running');
  await expect.poll(async () => (await stats(page)).playing, { timeout: 30_000 }).toContain('amb.rain');
  await expect.poll(async () => (await stats(page)).playing).toContain('music.opening');
  await skipOpening(page);
  await frames(page);
  await expect.poll(async () => (await stats(page)).loops.music).toBeUndefined();

  // Rain stays a single source however many frames pass.
  await frames(page, 30);
  expect((await stats(page)).playing.filter((id) => id === 'amb.rain')).toHaveLength(1);

  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await calls(page)).filter((id) => id.startsWith('step.')).length, { timeout: 60_000 }).toBeGreaterThanOrEqual(3);
  await page.keyboard.up('KeyW');
  // He coasts a moment after the key is released, and may take one more step doing so: count once he has stopped.
  await expect.poll(() => page.evaluate(() => Math.hypot(window.__game!.getState().vx, window.__game!.getState().vz))).toBeLessThan(0.01);
  await frames(page, 5);
  const stopped = (await calls(page)).filter((id) => id.startsWith('step.')).length;
  await frames(page, 30);
  expect((await calls(page)).filter((id) => id.startsWith('step.')).length).toBe(stopped);

  await page.keyboard.press('Escape');
  await expect.poll(async () => (await stats(page)).paused).toBe(true);
  // Only rain, wind and the place itself carry on.
  expect((await stats(page)).playing.filter((id) => !id.startsWith('amb.'))).toEqual([]);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(async () => (await stats(page)).paused).toBe(false);

  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart level' }).click();
    await page.getByRole('button', { name: 'Lose progress?' }).click();
    await expect.poll(async () => (await stats(page)).voices).toBe(0);
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await expect.poll(async () => (await stats(page)).playing).toContain('amb.rain');
    const playing = (await stats(page)).playing;
    expect(playing.filter((id) => id === 'amb.rain')).toHaveLength(1);
    expect(playing.filter((id) => id === 'amb.wind')).toHaveLength(1);
  }

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect.poll(async () => (await stats(page)).voices).toBe(0);
  expect((await stats(page)).failed).toEqual([]);
  expect(problems).toEqual([]);
});

test('the radio, the generator and the bell', async ({ page }) => {
  const problems = watch(page);
  await enter(page);
  await skipOpening(page);
  await standAt(page, 'radio');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await calls(page)).includes('radio.burst')).toBe(true);

  // Static and subtitle are read in the same frame, for as long as anyone is talking.
  const samples = await page.evaluate(async () => {
    const seen: [string | null, boolean][] = [];
    const end = performance.now() + 90_000;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      await new Promise((r) => setTimeout(r, 0));
      const line = window.__story!.getState().dialogue.current;
      seen.push([line, 'radio' in window.__audio!.stats().loops]);
      if (line === 'radio.note2') break;
    }
    return seen;
  });
  const lines = new Set(samples.map(([line]) => line));
  expect([...lines]).toEqual(expect.arrayContaining(['radio.1', 'radio.5', 'radio.note2']));
  // One frame's grace where the line changes.
  const wrong = samples.filter(([line, on], i) => on !== /^radio\.\d/.test(line ?? '') && samples[i - 1]?.[0] === line);
  expect(wrong).toEqual([]);

  await page.evaluate(() => {
    const game = window.__story!;
    const { story } = game.getState();
    game.setState({
      story: { ...story, items: ['flashlight', 'fuse', 'canister', 'gear'], installed: ['fuse', 'canister', 'gear'] },
      dialogue: { current: null, remaining: 0, queue: [] },
    });
  });
  await standAt(page, 'generator');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await stats(page)).playing, { timeout: 60_000 }).toContain('generator.run');
  // Starting the generator no longer rings the bell: the player does that, by holding the rope.
  expect(await calls(page)).not.toContain('church.bell');
  await page.evaluate(() => {
    window.__story!.setState((s) => ({ story: { ...s.story, items: [...s.story.items, 'key'], churchOpen: true } }));
    window.__story!.getState().setBell(1);
  });
  await expect.poll(async () => (await calls(page)).includes('church.bell')).toBe(true);
  await expect.poll(async () => (await stats(page)).playing).toContain('church.bell');
  expect(problems).toEqual([]);
});

test('sound comes from where it is, stays under full scale and can be muted', async ({ page }) => {
  await enter(page);
  await skipOpening(page);
  await page.evaluate(() => window.__audio!.load('watcher.growl'));

  /** Loudest sample on each side while a growl plays at `dx` metres to the east. */
  const listen = (yaw: number, dx: number, volumes: Record<string, number | boolean>) =>
    page.evaluate(
      async ({ yaw, dx, volumes }) => {
        const engine = window.__audio!;
        engine.setVolumes({ master: 1, music: 0, effects: 1, ambience: 0, muted: false, ...volumes });
        window.__game!.setPose(-20, 4, yaw);
        await new Promise((r) => setTimeout(r, 700));
        const context = engine.context;
        const split = context.createChannelSplitter(2);
        engine.output.connect(split);
        const ears = [0, 1].map((channel) => {
          const analyser = context.createAnalyser();
          analyser.fftSize = 2048;
          split.connect(analyser, channel);
          return analyser;
        });
        const data = new Float32Array(2048);
        const peak = [0, 0];
        engine.play('watcher.growl', { position: { x: -20 + dx, y: 1.65, z: 4 } });
        for (let i = 0; i < 25; i++) {
          await new Promise((r) => setTimeout(r, 30));
          ears.forEach((ear, side) => {
            ear.getFloatTimeDomainData(data);
            for (const v of data) peak[side] = Math.max(peak[side], Math.abs(v));
          });
        }
        engine.output.disconnect(split);
        engine.stop('watcher.growl', 0);
        return { left: peak[0], right: peak[1] };
      },
      { yaw, dx, volumes },
    );

  // Facing north (yaw 0), east is on the right.
  const north = await listen(0, 5, {});
  expect(north.right).toBeGreaterThan(north.left * 2);
  const south = await listen(Math.PI, 5, {});
  expect(south.left).toBeGreaterThan(south.right * 2);
  const near = await listen(0, 3, {});
  const far = await listen(0, 24, {});
  expect(near.right).toBeGreaterThan(far.right * 2);
  expect(near.right).toBeLessThan(1);
  const muted = await listen(0, 3, { muted: true });
  expect(Math.max(muted.left, muted.right)).toBeLessThan(0.001);
});

test('everything at once, with every slider at full, does not clip', async ({ page }) => {
  await enter(page);
  await skipOpening(page);
  const peak = await page.evaluate(async () => {
    const engine = window.__audio!;
    const loud = ['church.bell', 'door.open', 'gate.open', 'part.install', 'step.wood', 'item.pickup', 'torch.on', 'watcher.attack', 'watcher.chase', 'player.hurt', 'action.impact'];
    await engine.preload([...loud, 'amb.rain', 'music.chase']);
    engine.setVolumes({ master: 1, music: 1, effects: 1, ambience: 1, muted: false });
    const analyser = engine.context.createAnalyser();
    analyser.fftSize = 2048;
    engine.output.connect(analyser);
    const data = new Float32Array(2048);
    let peak = 0;
    const { x, z } = window.__game!.getState();
    for (const id of loud) engine.play(id, { position: { x, y: 1.65, z } });
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 30));
      analyser.getFloatTimeDomainData(data);
      for (const v of data) peak = Math.max(peak, Math.abs(v));
    }
    return peak;
  });
  console.log(`worst-case peak ${peak.toFixed(3)}`);
  expect(peak).toBeGreaterThan(0.1);
  expect(peak).toBeLessThan(1);
});

test('loops have no gap or click in the browser’s own decoder', async ({ page }) => {
  await page.goto('/');
  const loops = Object.entries(manifest.sounds).flatMap(([id, s]) =>
    s.files.flatMap((f) => ('loopEnd' in f ? [{ id, url: f.url, from: f.loopStart!, to: f.loopEnd! }] : [])),
  );
  const report = await page.evaluate(async (loops) => {
    const context = new OfflineAudioContext(2, 1, 44100);
    const out = [];
    for (const loop of loops) {
      const buffer = await context.decodeAudioData(await (await fetch(`/${loop.url}`)).arrayBuffer());
      const rate = buffer.sampleRate;
      const a = Math.round(loop.from * rate);
      const b = Math.round(loop.to * rate);
      let jump = 0;
      let typical = 0;
      let seam = 0;
      let whole = 0;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const x = buffer.getChannelData(c);
        const steps: number[] = [];
        for (let i = a + 1; i < b; i += 7) steps.push(Math.abs(x[i] - x[i - 1]));
        steps.sort((p, q) => p - q);
        typical = Math.max(typical, steps[Math.floor(steps.length * 0.999)]);
        jump = Math.max(jump, Math.abs(x[a] - x[b - 1]));
        // Loudness of the 100 ms across the join, against the loop as a whole.
        const half = Math.round(rate * 0.05);
        for (let i = 0; i < half; i++) seam += x[b - half + i] ** 2 + x[a + i] ** 2;
        for (let i = a; i < b; i++) whole += x[i] ** 2;
      }
      seam /= buffer.numberOfChannels * Math.round(rate * 0.05) * 2;
      whole /= buffer.numberOfChannels * (b - a);
      out.push({ id: loop.id, covered: buffer.duration >= loop.to, jump, typical, level: 10 * Math.log10(seam / whole) });
    }
    return out;
  }, loops);

  console.table(report);
  for (const loop of report) {
    expect(loop.covered, loop.id).toBe(true);
    expect(loop.jump, `${loop.id} click`).toBeLessThanOrEqual(loop.typical * 1.5 + 0.002);
  }
});

test('restarting over and over leaves no audio nodes behind', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const nodes = new Set<string>();
  cdp.on('WebAudio.audioNodeCreated', ({ node }) => nodes.add(node.nodeId));
  cdp.on('WebAudio.audioNodeWillBeDestroyed', ({ nodeId }) => nodes.delete(nodeId));
  await cdp.send('WebAudio.enable');
  await enter(page);
  await skipOpening(page);

  /** Restarts, makes noise, and counts the nodes still alive after garbage collection. */
  const after = async (restarts: number) => {
    for (let i = 0; i < restarts; i++) {
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Restart level' }).click();
      await page.getByRole('button', { name: 'Lose progress?' }).click();
      await page.getByRole('button', { name: 'Click to enter' }).click();
      await page.evaluate(() => {
        for (let n = 0; n < 8; n++) window.__audio!.play('step.cobble');
      });
      await frames(page, 5);
    }
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Main menu' }).click();
    await page.waitForTimeout(1500);
    for (let i = 0; i < 4; i++) {
      await cdp.send('HeapProfiler.collectGarbage');
      await page.waitForTimeout(250);
    }
    const count = nodes.size;
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Click to enter' }).click();
    return count;
  };

  const few = await after(2);
  const many = await after(10);
  console.log(`live audio nodes: ${few} after 2 restarts, ${many} after 12`);
  expect(many).toBeLessThanOrEqual(few + 3);
});

test.describe('on a touch screen (emulated)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('a tap starts the sound', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/?debug&allsounds');
    await page.getByRole('button', { name: 'New Game' }).tap();
    await page.getByRole('button', { name: 'Tap to begin' }).tap();
    await expect.poll(async () => page.evaluate(() => window.__audio?.stats().state)).toBe('running');
    await expect.poll(async () => (await stats(page)).playing, { timeout: 30_000 }).toContain('amb.rain');
    expect(problems).toEqual([]);
  });
});
