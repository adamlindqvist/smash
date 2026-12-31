import { expect, test, type Page } from '@playwright/test';
import { budget } from '../../src/config/quality';

const ready = (page: Page) => page.waitForFunction(() => document.body.classList.contains('ready'));
const focus = (page: Page) => page.evaluate(() => ({ ...window.__smash!.focus }));

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
});
test.afterEach(() => { expect(problems).toEqual([]); });

test('stays within the frame budget during five minutes of wild play', async ({ page }) => {
  await page.goto('/?test');
  await ready(page);
  await page.evaluate(() => { window.__paused = true; });
  // The bot plays at full speed; a frame is drawn and counted every second of game time.
  const frames = await page.evaluate(async () => {
    const seen: [number, number][] = [];
    for (let i = 0; i < 300; i++) {
      window.__fastForward!(1, true);
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      seen.push([window.__smash!.drawCalls, window.__smash!.triangles]);
    }
    return seen;
  });
  const calls = frames.map((f) => f[0]).sort((a, b) => a - b), triangles = frames.map((f) => f[1]).sort((a, b) => a - b);
  const typical = (list: number[]) => list[list.length >> 1]!, worst = (list: number[]) => list[list.length - 1]!;
  console.log(`draw calls: typical ${typical(calls)}, worst ${worst(calls)}; triangles: typical ${typical(triangles)}, worst ${worst(triangles)}`);
  expect(typical(calls)).toBeGreaterThan(20);
  expect(worst(calls)).toBeLessThanOrEqual(budget.drawCalls);
  expect(worst(triangles)).toBeLessThanOrEqual(budget.triangles);
});

test('runs, jumps and resets with the keyboard', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const start = await focus(page);
  expect(await page.evaluate(() => window.__smash!.softShadows)).toBe(true); // the startup check must not misfire

  await page.keyboard.down('KeyS');
  await page.waitForTimeout(400);
  expect((await focus(page)).z - start.z).toBeGreaterThan(1);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await focus(page)).y, { intervals: [30] }).toBeGreaterThan(1);
  await page.keyboard.up('KeyS');

  await page.keyboard.press('KeyR');
  await expect.poll(async () => { const at = await focus(page); return Math.hypot(at.x - start.x, at.z - start.z); }).toBeLessThan(0.1);
});

test('stops when the window loses focus while a key is held', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(300);
  const a = await focus(page);
  await page.waitForTimeout(300);
  const b = await focus(page);
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.02);
});
