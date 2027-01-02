import { expect, test, type Page } from '@playwright/test';
import { coins } from '../../src/config/coins';

const ready = (page: Page) => page.waitForFunction(() => document.body.classList.contains('ready'));
const info = (page: Page) => page.evaluate(() => { const { geometries, textures, stats } = window.__smash!; return { geometries, textures, stats: stats! }; });

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?test');
  await ready(page);
});
test.afterEach(() => { expect(problems).toEqual([]); });

test('smashes the car to pieces with the button held, and it comes back', async ({ page }) => {
  await page.keyboard.down('KeyF');
  await expect.poll(async () => (await info(page)).stats.byKind.car).toBe(1);
  await page.keyboard.up('KeyF');
  expect((await info(page)).stats.fragments).toBeGreaterThan(12);
  await expect.poll(async () => (await info(page)).stats.states.gone ?? 0, { timeout: 12_000 }).toBe(0);
});

test('leaves coins behind, which are his once he has run over them', async ({ page }) => {
  await page.evaluate(() => { window.__paused = true; });
  const lying = () => page.evaluate(() => window.__coop!().coins);
  await page.evaluate(() => { window.__smash!.input!.smashHeld = true; for (let i = 0; i < 100 && !window.__smash!.stats?.byKind.car; i++) window.__fastForward!(0.05); window.__smash!.input!.smashHeld = false; });
  // Pieces may have broken more than the car.
  const all = (await lying()).length + Number(await page.locator('.purse').textContent());
  expect(all).toBeGreaterThanOrEqual(coins.car);
  await page.evaluate(() => {
    window.__fastForward!(1);
    for (let i = 0; i < 20; i++) { const [next] = window.__coop!().coins; if (!next) break; window.__place!(next.x, next.z); window.__fastForward!(0.1); }
  });
  expect(await lying()).toEqual([]);
  expect(Number(await page.locator('.purse').textContent())).toBeGreaterThanOrEqual(all);
});

test('a full piggy bank comes down, gives a hat when it is smashed, and the hat is there the next time', async ({ page }) => {
  const piggy = () => page.evaluate(() => window.__coop!().piggy), forward = (seconds: number) => page.evaluate((s) => window.__fastForward!(s), seconds);
  await page.evaluate(() => localStorage.setItem('smash.savings', JSON.stringify({ coins: 26, hats: [], worn: null })));
  await page.reload();
  await ready(page);
  await page.evaluate(() => { window.__paused = true; });
  await expect(page.getByRole('img', { name: 'Spargris, 100 %' })).toBeVisible();
  await forward(2);
  const { state, x, z, hat } = await piggy();
  const programs = () => page.evaluate(async () => { await new Promise(requestAnimationFrame); return window.__smash!.programs; }), before = await programs();
  expect([state, hat]).toEqual(['waiting', false]);
  await page.evaluate(([x, z]) => { window.__place!(x! - 1.6, z! - 0.6); window.__smash!.input!.smashHeld = true; }, [x, z]);
  for (let i = 0; i < 60 && (await piggy()).state === 'waiting'; i++) await forward(0.1);
  await page.evaluate(() => { window.__smash!.input!.smashHeld = false; });
  for (let i = 0; i < 12; i++) { await forward(0.25); expect(await programs()).toBe(before); } // nothing to prepare when the hat comes out
  expect((await piggy()).hat).toBe(true);
  await expect(page.getByRole('img', { name: /^Spargris, \d %$/ })).toBeVisible();

  await page.reload();
  await ready(page);
  expect((await piggy()).hat).toBe(true);
});

/**
 * Half an hour of play in a few seconds: long enough for every kind of thing to be smashed many times over.
 * Nothing may grow, break or get stuck.
 */
test('half an hour of wild play leaves memory, graphics and physics unchanged', { tag: '@long' }, async ({ page }) => {
  await page.evaluate(() => { window.__paused = true; });
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6; };
  const play = (minutes: number) => page.evaluate(async (n) => {
    for (let i = 0; i < n * 6; i++) { if (i % 6 === 0) { const [x, z] = ([[-4.2, -7.4], [25, 5], [-1.6, -24], [27, -8], [-9, -36], [-42, 0.6], [-47.5, 11.2], [-0.4, 34.2]] as const)[(i / 6) % 8]!; window.__place!(x, z); } window.__fastForward!(10, true); await new Promise(requestAnimationFrame); }
    await new Promise(requestAnimationFrame);
  }, minutes);

  await play(5); // let everything reach its working size first
  const before = { ...(await info(page)), heap: await heap() };
  await play(28);
  const after = { ...(await info(page)), heap: await heap() };
  console.log(`heap ${before.heap.toFixed(1)} -> ${after.heap.toFixed(1)} MB, geometries ${before.geometries} -> ${after.geometries}, bodies ${before.stats.bodies} -> ${after.stats.bodies}, rescues ${after.stats.rescues}, smashed ${JSON.stringify(after.stats.byKind)}`);
  for (const kind of ['car', 'house', 'tree', 'lamp', 'hydrant', 'fence', 'bricks', 'pine', 'rock', 'bush', 'stump', 'logs', 'mushroom', 'palm', 'parasol', 'chair', 'castle', 'bucket'] as const) expect(after.stats.byKind[kind], kind).toBeGreaterThan(8);
  // There are only a few of each of these, and the bot does not go looking for them.
  for (const kind of ['lighthouse', 'kiosk', 'boat', 'tower', 'shop', 'bus', 'signal', 'bin', 'crane', 'frame', 'pipes', 'cone', 'barrier', 'volcano', 'skeleton', 'skull', 'egg', 'nest', 'pillar', 'cave', 'hollow', 'jungle', 'fern'] as const) expect(after.stats.byKind[kind], kind).toBeGreaterThan(0);
  expect(after.geometries).toBe(before.geometries);
  expect(after.textures).toBe(before.textures);
  expect(after.stats.bodies).toBe(before.stats.bodies);
  expect(after.stats.colliders).toBe(before.stats.colliders);
  expect(after.stats.rescues).toBeLessThan(3);
  expect(after.heap - before.heap).toBeLessThan(3);

  // Left alone, the whole town puts itself back together.
  await page.evaluate(() => window.__fastForward!(20));
  const states = (await info(page)).stats.states;
  expect((states.gone ?? 0) + (states.rebuilding ?? 0)).toBeLessThanOrEqual(3); // at most the ones he is standing among: in the forest things are close together
});

test('the first punches do not stutter', async ({ page }) => {
  await page.waitForTimeout(400);
  const longest = (ms: number) => page.evaluate(async (duration) => { let last = performance.now(), worst = 0; const end = last + duration; while (last < end) { await new Promise(requestAnimationFrame); const n = performance.now(); worst = Math.max(worst, n - last); last = n; } return worst; }, ms);
  const usual = await longest(500);
  await page.keyboard.down('KeyF');
  const punching = await longest(2200);
  await page.keyboard.up('KeyF');
  console.log(`longest frame: ${usual.toFixed(0)} ms before, ${punching.toFixed(0)} ms during the first punches`);
  expect(punching).toBeLessThan(usual + 25);
});
