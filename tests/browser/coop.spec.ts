import { expect, test, type Browser, type Page } from '@playwright/test';
import { budget } from '../../src/config/quality';
import { tuning } from '../../src/config/tuning';
import { coinsLying, pickUpCoin, ready, relay, walk } from './start';

test.describe.configure({ mode: 'serial' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const coop = (page: Page) => page.evaluate(() => ({ ...window.__coop!(), at: { ...window.__smash!.focus } }));
/** Nothing to smash within reach, and nothing in the way from where they begin. */
const OPEN = { x: -11.5, z: -7 };
const problems: string[] = [];
/** There is only one room, so everybody has to leave it before the next test. */
const open: Page[] = [];
test.afterEach(async () => { await Promise.all(open.splice(0).map((p) => p.context().close())); });

/** An iPad of its own: nothing shared with the other one but the relay. */
async function ipad(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true })).newPage();
  open.push(page);
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`/?relay=${relay}`);
  await ready(page);
  return page;
}
test('two iPads meet, pick colours and smash the same town', async ({ browser }) => {
  const [a, b] = await Promise.all([ipad(browser), ipad(browser)]);
  for (const page of [a, b]) await button(page, 'Spela multiplayer').tap();
  await button(a, 'Röd').tap();
  await expect(button(b, 'Röd')).toBeDisabled();
  await button(b, 'Gul').tap();
  await expect.poll(async () => (await coop(a)).friends.length).toBe(1);
  await expect.poll(async () => (await coop(b)).friends.length).toBe(1);
  for (const page of [a, b]) await expect(page.locator('.company .dot')).toHaveCount(2);
  const [one, two] = [await coop(a), await coop(b)];
  expect(Math.hypot(one.at.x - two.at.x, one.at.z - two.at.z)).toBeGreaterThan(1); // side by side, not in one another

  await a.keyboard.down('KeyF');
  await a.waitForTimeout(1600);
  await b.screenshot({ path: 'test-results/coop-b.png' });
  await a.screenshot({ path: 'test-results/coop-a.png' });
  await a.keyboard.up('KeyF');
  await b.keyboard.down('KeyD');
  await b.waitForTimeout(700);
  await b.keyboard.up('KeyD');
  await expect.poll(async () => { const [p, q] = [await coop(a), await coop(b)]; return p.condition === q.condition && /[1-9]\.\d+( |$)/.test(p.condition); }).toBe(true);
  await expect.poll(async () => { const [p, q] = [await coop(a), await coop(b)]; return Math.hypot(p.friends[0]!.x - q.at.x, p.friends[0]!.z - q.at.z); }).toBeLessThan(0.05);

  // The same coins lie in both towns. One smashed, the other picks up, and both see the same numbers.
  await pickUpCoin(b);
  const counts = (page: Page) => page.locator('.company .count').allTextContents(), purse = (page: Page) => page.locator('.purse').textContent();
  await expect.poll(async () => { const [p, q] = [await counts(a), await counts(b)]; return p.length === 2 && p.join() === q.join() && p.sort().join() === [await purse(a), await purse(b)].sort().join(); }).toBe(true);
  expect(Number(await purse(b))).toBeGreaterThan(0);
  await expect.poll(async () => (await coinsLying(a)) === (await coinsLying(b))).toBe(true);

  // One goes home: the other plays on. When he comes back he finds the town as it is.
  await a.locator('.home').hover();
  await a.mouse.down();
  await expect(a.locator('.menu.start')).toBeVisible();
  await a.mouse.up();
  await expect.poll(async () => (await coop(b)).friends.length).toBe(0);
  await b.keyboard.press('KeyF');
  await button(a, 'Spela multiplayer').tap();
  await button(a, 'Rosa').tap();
  await expect.poll(async () => (await coop(b)).friends.length).toBe(1);
  await expect.poll(async () => (await coop(a)).condition === (await coop(b)).condition).toBe(true);
  expect(problems).toEqual([]);
});

test('one boxes the other, who has had enough after three in a row, hops and drops coins', async ({ browser }) => {
  const [a, b] = await Promise.all([ipad(browser), ipad(browser)]);
  for (const page of [a, b]) await button(page, 'Spela multiplayer').tap();
  await button(a, 'Röd').tap();
  await expect(button(b, 'Röd')).toBeDisabled();
  await button(b, 'Blå').tap();
  await expect.poll(async () => (await coop(a)).friends.length).toBe(1);
  await a.keyboard.down('KeyF');
  await expect.poll(() => coinsLying(b)).toBeGreaterThan(0);
  await a.keyboard.up('KeyF');
  await pickUpCoin(b);
  const purse = async (page: Page) => Number(await page.locator('.purse').textContent());

  // Out in the open. One takes a step towards the other, to face him.
  await walk(a, OPEN.x, OPEN.z);
  await walk(b, OPEN.x + 2.4, OPEN.z);
  await b.waitForTimeout(600);
  const coins = await purse(b), before = (await coop(b)).at;
  expect(coins).toBeGreaterThan(0);
  await walk(a, OPEN.x + 0.6, OPEN.z);
  await a.waitForTimeout(150);
  await a.keyboard.press('KeyF');
  await a.waitForTimeout(500);
  expect(await purse(b)).toBe(coins); // one is nothing to speak of
  await a.keyboard.down('KeyF');
  await a.waitForTimeout(900);
  const pictures = [a.screenshot({ path: 'test-results/box-a.png' })];
  await expect.poll(async () => (await coop(b)).at.x - before.x).toBeGreaterThan(0.8);
  pictures.push(b.screenshot({ path: 'test-results/box-b.png' }));
  await expect(b.locator('.purse.dropped')).toHaveText(String(Math.max(0, coins - tuning.box.strongCoins)));
  await a.keyboard.up('KeyF');
  await Promise.all(pictures);
  expect(problems).toEqual([]);
});

test('both get on again by themselves when the network fails', async ({ browser }) => {
  const [a, b] = await Promise.all([ipad(browser), ipad(browser)]);
  for (const page of [a, b]) await button(page, 'Spela multiplayer').tap();
  await button(a, 'Blå').tap();
  await button(b, 'Lila').tap();
  await expect.poll(async () => (await coop(b)).friends.length).toBe(1);
  await a.context().setOffline(true);
  await a.reload().catch(() => undefined);
  await expect.poll(async () => (await coop(b)).friends.length, { timeout: 15_000 }).toBe(0);
  await a.context().setOffline(false);
  await a.goto(`/?relay=${relay}`);
  await ready(a);
  await button(a, 'Spela multiplayer').tap();
  await button(a, 'Blå').tap();
  await expect.poll(async () => (await coop(b)).friends.length).toBe(1);
  expect(problems).toEqual([]);
});

test('five Busters going wild side by side stay within the frame budget, and a sixth plays alone', { tag: '@long' }, async ({ browser }) => {
  test.setTimeout(90_000);
  const pages = await Promise.all(Array.from({ length: 5 }, () => ipad(browser))), a = pages[0]!;
  for (const [i, look] of ['Grön', 'Blå', 'Röd', 'Gul', 'Rosa'].entries()) {
    await button(pages[i]!, 'Spela multiplayer').tap();
    await button(pages[i]!, look).tap();
  }
  await expect.poll(async () => (await coop(a)).friends.length).toBe(4);
  await a.waitForTimeout(500);
  await a.screenshot({ path: 'test-results/coop-five.png' });

  const sixth = await ipad(browser);
  await button(sixth, 'Spela multiplayer').tap();
  await button(sixth, 'Lila').tap();
  await sixth.waitForTimeout(500);
  expect((await coop(sixth)).friends).toEqual([]);
  await sixth.context().close();
  open.pop();

  const seen: [number, number][] = [], end = Date.now() + 20_000;
  await Promise.all(pages.map((p) => p.keyboard.down('KeyF')));
  for (let i = 0; Date.now() < end; i++) {
    const key = ['KeyD', 'KeyS', 'KeyA', 'KeyW'][i % 4]!;
    await Promise.all(pages.map((p) => p.keyboard.down(key)));
    for (let k = 0; k < 6; k++) { await a.waitForTimeout(90); seen.push(await a.evaluate(() => [window.__smash!.drawCalls, window.__smash!.triangles])); }
    await Promise.all(pages.map((p) => p.keyboard.up(key)));
  }
  await Promise.all(pages.map((p) => p.keyboard.up('KeyF')));
  const calls = Math.max(...seen.map((s) => s[0])), triangles = Math.max(...seen.map((s) => s[1]));
  console.log(`five together: worst ${calls} draw calls, ${triangles} triangles`);
  await expect.poll(async () => new Set(await Promise.all(pages.map(async (p) => (await coop(p)).condition))).size, { timeout: 15_000 }).toBe(1);
  expect(calls).toBeLessThanOrEqual(budget.drawCalls);
  expect(triangles).toBeLessThanOrEqual(budget.triangles);
  expect(problems).toEqual([]);
});
