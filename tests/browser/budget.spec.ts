import { expect, test, type Page } from '@playwright/test';
import { budget } from '../../src/config/quality';
import { playLocal, ready } from './start';

const focus = (page: Page) => page.evaluate(() => ({ ...window.__smash!.focus }));

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
});
test.afterEach(() => { expect(problems).toEqual([]); });

// He can start anywhere, but the bot seldom finds its way through a gap in a hedge by itself.
for (const [place, x, z] of [['town', -4.2, -7.4], ['forest', -1.6, -24], ['beach', 24, 4], ['city', -27, 0.6], ['building site', -47.5, 11.2]] as const) test(`stays within the frame budget during five minutes of wild play in the ${place}`, { tag: '@long' }, async ({ page }) => {
  await page.goto('/?test');
  await ready(page);
  await page.evaluate(() => { window.__paused = true; });
  // The bot plays at full speed; a frame is drawn and counted every second of game time.
  const frames = await page.evaluate(async ([x, z]) => {
    const seen: [number, number][] = [];
    for (let i = 0; i < 300; i++) {
      if (i % 15 === 0) window.__place!(x, z);
      window.__fastForward!(1, true);
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      seen.push([window.__smash!.drawCalls, window.__smash!.triangles]);
    }
    return seen;
  }, [x, z] as const);
  const calls = frames.map((f) => f[0]).sort((a, b) => a - b), triangles = frames.map((f) => f[1]).sort((a, b) => a - b);
  const typical = (list: number[]) => list[list.length >> 1]!, worst = (list: number[]) => list[list.length - 1]!;
  console.log(`${place}: draw calls: typical ${typical(calls)}, worst ${worst(calls)}; triangles: typical ${typical(triangles)}, worst ${worst(triangles)}`);
  expect(typical(calls)).toBeGreaterThan(20);
  expect(worst(calls)).toBeLessThanOrEqual(budget.drawCalls);
  expect(worst(triangles)).toBeLessThanOrEqual(budget.triangles);
});

test('prepares nothing in the middle of the game, where it would be felt as a jerk', async ({ page }) => {
  await page.goto('/?test&quality=low');
  await ready(page);
  const [before, after] = await page.evaluate(async () => {
    window.__paused = true;
    const count = () => [window.__smash!.programs, window.__smash!.textures] as const, frame = () => new Promise(requestAnimationFrame);
    await frame();
    const before = count();
    for (const [x, z] of [[-4.2, -7.4], [-1.6, -24], [24, 4], [0, 14], [-27, 0.6], [-26, 14], [-47.5, 11.2]] as const) {
      window.__place!(x, z);
      for (let i = 0; i < 25; i++) { window.__fastForward!(0.2, true); await frame(); }
    }
    return [before, count()];
  });
  expect(after).toEqual(before);
});

test('runs, jumps and resets with the keyboard', async ({ page }) => {
  await playLocal(page);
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
  await playLocal(page);
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(300);
  const a = await focus(page);
  await page.waitForTimeout(300);
  const b = await focus(page);
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.02);
});
