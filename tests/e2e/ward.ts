/** What the World 3 specs share: getting in, standing at things, reading, and staying on his feet. */
import { expect, test, type Page } from '@playwright/test';
import { spotOf } from '../../src/levels/level03/quest/quest';
import { CARDS } from '../../src/levels/level03/quest/text';

export function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  return problems;
}
export async function seed(page: Page, worlds: number[], more: Record<string, string> = {}) {
  await page.addInitScript(([w, m]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('mehdi.worlds', JSON.stringify(w));
    for (const [k, v] of Object.entries(m as Record<string, string>)) localStorage.setItem(k, v);
  }, [worlds, more] as const);
}
export const PIPE = { 'mehdi.campaign': JSON.stringify({ version: 1, carry: { 1: { pipe: true, handgun: { mag: 12, reserve: 12 }, rifle: null } } }) };
export async function enter(page: Page, begin = 'Click to enter') {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Worlds' }).click();
  await page.locator('.worlds li').nth(2).getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'The Night Ward' })).toBeVisible();
  await page.getByRole('button', { name: begin }).click();
  await page.waitForFunction(() => window.__game?.getState().phase === 'playing' && !!window.__ward);
}
/** Stands in front of a spot, facing it. */
export async function standAt(page: Page, id: string, dx: number, dz: number) {
  const s = spotOf(id);
  await page.evaluate(([x, z, yaw]) => window.__ward!.place(x, z, yaw), [s.x + dx, s.z + dz, Math.atan2(dx, dz)]);
  await page.waitForFunction((want) => window.__ward!.store.getState().target === want, id);
  await expect(page.locator('.prompt')).toContainText(s.label);
}
export const quest = (page: Page) => page.evaluate(() => window.__ward!.store.getState().q);
export const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
export async function read(page: Page, id: 'register' | 'chart1' | 'chart2' | 'chart3' | 'room7', dx: number, dz: number) {
  await standAt(page, id, dx, dz);
  await page.keyboard.press('KeyE');
  await expect(page.locator('.bottle-card')).toContainText(CARDS[id].title);
  await page.keyboard.press('KeyE');
  await expect(page.locator('.bottle-card')).toHaveCount(0);
}
/** Keeps the player on their feet through the parts that are not about being hurt. */
export const mend = (page: Page) => page.evaluate(() => { setInterval(() => window.__vitals!.getState().v.health < 100 && window.__vitals!.getState().v.health > 0 && window.__vitals!.getState().reset(100), 50); });
