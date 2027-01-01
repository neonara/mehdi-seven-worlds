/** On "auto", a slow device drops to Low graphics in the middle of play. The world must stay on screen while that loads. */
import { expect, test } from '@playwright/test';

for (const [world, name] of [[1, 'World 1'], [3, 'World 3']] as const) {
  test(`${name} stays drawn while the graphics drop to Low by themselves`, async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('mehdi.worlds', '[1,2]');
      // A graphics card good enough to start above Low, whatever draws the test.
      const real = WebGL2RenderingContext.prototype.getParameter;
      const named = function (this: WebGL2RenderingContext, what: number) {
        return what === 0x9246 ? 'ANGLE (Intel, Intel(R) UHD Graphics 620)' : real.call(this, what);
      };
      WebGL2RenderingContext.prototype.getParameter = named;
      WebGLRenderingContext.prototype.getParameter = named as typeof WebGLRenderingContext.prototype.getParameter;
    });
    await page.goto('/?debug');
    if (world === 1) await page.getByRole('button', { name: 'New Game' }).click();
    else {
      await page.getByRole('button', { name: 'Worlds' }).click();
      await page.locator('.worlds li').nth(world - 1).getByRole('button').click();
    }
    await page.getByRole('button', { name: 'Click to enter' }).click();
    await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__arms && !!window.__three);

    const seen = await page.evaluate(async () => {
      const ratio = () => window.__three!().viewport.dpr;
      const drawn = () => window.__three!().scene.children.filter((o) => o.visible).length;
      const start = ratio();
      const before = drawn();
      let fewest = before;
      let after = 0;
      const from = performance.now();
      // Every frame is held past the limit, until Low has been on screen for a while.
      while (after < 25 && performance.now() - from < 150_000) {
        await new Promise(requestAnimationFrame);
        const held = performance.now();
        while (performance.now() - held < 45);
        if (ratio() === start) continue;
        after++;
        fewest = Math.min(fewest, drawn());
        window.__arms!.state(); // throws if the arms have been taken away
      }
      return { before, fewest, after };
    });
    expect(seen.after, 'the graphics dropped').toBe(25);
    expect(seen.fewest).toBeGreaterThan(seen.before * 0.8);
    expect(problems).toEqual([]);
  });
}
