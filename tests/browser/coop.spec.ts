import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { budget } from '../../src/config/quality';
import { PHASE, ROLE } from '../../src/config/seek';
import { tuning } from '../../src/config/tuning';
import { zones } from '../../src/world/zones';
import { coinsLying, pickUpCoin, ready, relay, walk } from './start';

test.describe.configure({ mode: 'serial' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const coop = (page: Page) => page.evaluate(() => ({ ...window.__coop!(), at: { ...window.__smash!.focus } }));
const problems: string[] = [];
/** There is only one room, so everybody has to leave it before the next test. */
const open: Page[] = [];
test.afterEach(async () => { await Promise.all(open.splice(0).map((p) => p.context().close())); });

/** An iPad of its own: nothing shared with the other one but the relay. */
async function ipad(browser: Browser, hasTouch = true, savings?: { coins: number; hats: string[]; worn: string | null }): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch })).newPage();
  open.push(page);
  page.on('pageerror', (e) => problems.push(e.message));
  if (savings) await page.addInitScript((saved) => localStorage.setItem('smash.savings', saved), JSON.stringify(savings));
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
  await expect.poll(() => coinsLying(a)).toBeGreaterThan(0); // the car stands right beside them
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

test('one lifts the other, who sits up there until he hops off', async ({ browser }) => {
  const [a, b] = await Promise.all([ipad(browser), ipad(browser)]);
  for (const page of [a, b]) await button(page, 'Spela multiplayer').tap();
  await button(a, 'Röd').tap();
  await expect(button(b, 'Röd')).toBeDisabled();
  await button(b, 'Blå').tap();
  await expect.poll(async () => (await coop(a)).friends.length).toBe(1);

  // Out in the open. One takes a step towards the other, to face him.
  await walk(b, -7.6, -5.4);
  await walk(a, -11.5, -7);
  await expect(a.getByLabel('Smash')).toBeVisible();
  await walk(a, -9.3, -6);
  await expect(a.getByLabel('Lyft')).toBeVisible();
  await a.keyboard.press('KeyF');
  await expect.poll(async () => (await coop(b)).at.y).toBeGreaterThan(2);
  await Promise.all([a.screenshot({ path: 'test-results/lift-a.png' }), b.screenshot({ path: 'test-results/lift-b.png' })]);
  await b.keyboard.press('Space');
  await expect.poll(async () => (await coop(b)).at.y).toBeLessThan(0.3);
  await expect.poll(async () => (await coop(a)).friends[0]!.y).toBeLessThan(0.3);
  expect(problems).toEqual([]);
});

test('everybody sees the hats and the piggy banks of the others', async ({ browser }) => {
  const [a, b] = await Promise.all([ipad(browser, true, { coins: 25, hats: [], worn: null }), ipad(browser, true, { coins: 0, hats: ['fire', 'propeller', 'pirate'], worn: 'pirate' })]);
  const belongings = async (page: Page) => (await coop(page)).belongings[0];
  for (const page of [a, b]) await button(page, 'Spela multiplayer').tap();
  await button(a, 'Röd').tap();
  await expect(button(b, 'Röd')).toBeDisabled();
  await button(b, 'Gul').tap();
  await expect.poll(() => belongings(a)).toMatchObject({ hat: 'pirate' });
  await expect.poll(() => belongings(b)).toMatchObject({ hat: null, pig: 'waiting', hits: 0 });

  // Right up to it, and then until it breaks.
  const { piggy } = await coop(a), { at } = await coop(a), far = Math.hypot(piggy.x - at.x, piggy.z - at.z), near = (far - 1.9) / far;
  await walk(a, at.x + (piggy.x - at.x) * near, at.z + (piggy.z - at.z) * near);
  await b.screenshot({ path: 'test-results/pig-b.png' });
  await a.keyboard.down('KeyF');
  await expect.poll(async () => (await belongings(b))?.hat, { intervals: [30] }).toBe('fire');
  await a.keyboard.up('KeyF');
  await b.waitForTimeout(1300);
  await Promise.all([a.screenshot({ path: 'test-results/gift-a.png' }), b.screenshot({ path: 'test-results/gift-b.png' })]);
  await expect.poll(() => belongings(b)).toMatchObject({ hat: 'fire', pig: 'away' });

  await button(b, 'Hattar').tap();
  await button(b, 'Propellerkeps').tap();
  await expect.poll(async () => (await belongings(a))?.hat).toBe('propeller');
  await Promise.all([a.screenshot({ path: 'test-results/hats-a.png' }), b.screenshot({ path: 'test-results/hats-b.png' })]);
  await button(b, 'Ingen hatt').tap();
  await expect.poll(async () => (await belongings(a))?.hat).toBeNull();
  expect(problems).toEqual([]);
});

/** Runs straight at the nearest thing one can hide in, or at `goal`, until it is within reach. Returns where it stands. */
async function approach(page: Page, places: { x: number; z: number }[], close: number): Promise<{ x: number; z: number }> {
  return page.evaluate(async ([places, yaw, close]) => {
    const { move } = window.__smash!.input!, far = (p: { x: number; z: number }) => Math.hypot(p.x - window.__smash!.focus.x, p.z - window.__smash!.focus.z);
    const goal = [...places].sort((p, q) => far(p) - far(q))[0]!;
    for (let end = Date.now() + 9_000; Date.now() < end && !window.__coop!().seek.near && far(goal) > close; await new Promise(requestAnimationFrame)) {
      const at = window.__smash!.focus, dx = (goal.x - at.x) / far(goal), dz = (goal.z - at.z) / far(goal);
      move.x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      move.y = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    }
    move.x = move.y = 0;
    return goal;
  }, [places, tuning.camera.yaw, close] as const);
}

for (const touch of [true, false]) test(`both ask for hide and seek, one hides inside something and the other finds him by smashing it, ${touch ? 'on iPads' : 'on computers'}`, { tag: touch ? [] : '@long' }, async ({ browser }) => {
  const press = (b: Locator) => (touch ? b.tap() : b.click());
  test.setTimeout(60_000);
  const [a, b] = await Promise.all([ipad(browser, touch), ipad(browser, touch)]), seek = (page: Page) => page.evaluate(() => window.__coop!().seek);
  for (const page of [a, b]) await press(button(page, 'Spela multiplayer'));
  await press(button(a, 'Röd'));
  await expect(button(b, 'Röd')).toBeDisabled();
  await press(button(b, 'Blå'));
  await expect(button(a, 'Kurragömma')).toBeVisible();
  await press(button(a, 'Kurragömma'));
  await expect(b.locator('.seek-button.waiting')).toBeVisible();
  await b.screenshot({ path: 'test-results/seek-ask.png' });
  expect((await seek(a)).phase).toBe(PHASE.over); // not before both have
  await press(button(b, 'Kurragömma'));
  await expect(a.locator('.seek-draw')).toBeVisible();
  await expect(a.locator('.seek-draw .done')).toHaveCount(2);
  await a.screenshot({ path: 'test-results/seek-draw.png' });

  await expect.poll(async () => (await seek(a)).phase).toBe(PHASE.hide);
  const [seeker, hider] = (await seek(a)).role === ROLE.seeking ? [a, b] : [b, a], zone = zones[(await seek(a)).zone]!;
  await expect(seeker.locator('.seek-blind')).toBeVisible();
  await expect(hider.locator('.seek-blind')).toHaveCount(0);
  const { planWorld } = await import('../../src/world/plan');
  const places = planWorld().objects.filter((o) => zone.hideouts.has(o.def.kind)).map((o) => o.spots[0]!).filter(({ x, z }) => x >= zone.area.minX && x <= zone.area.maxX && z >= zone.area.minZ && z <= zone.area.maxZ);
  await hider.waitForTimeout(300);
  await hider.screenshot({ path: 'test-results/seek-hide.png' });
  const goal = await approach(hider, places, 0);
  await expect.poll(async () => (await seek(hider)).near).toBe(true);
  // The same place on every screen, but without touch there is no such button for anything else.
  const big = (await hider.locator(".smash[data-use='creep']").boundingBox())!, [x, y] = [big.x + big.width / 2, big.y + big.height / 2];
  expect(x).toBeGreaterThan(900);
  expect(y).toBeGreaterThan(600);
  await expect(seeker.locator('.smash')).toHaveCount(touch ? 1 : 0);
  await (touch ? hider.touchscreen.tap(x, y) : hider.mouse.click(x, y));
  await expect.poll(async () => (await seek(hider)).tucked).toBe(true);
  await hider.waitForTimeout(700);
  await Promise.all([hider.screenshot({ path: `test-results/seek-tucked${touch ? '' : '-computer'}.png` }), seeker.screenshot({ path: 'test-results/seek-blind.png' })]);
  expect((await coop(seeker)).friends).toEqual([]);

  await expect.poll(async () => (await seek(seeker)).phase, { timeout: 20_000 }).toBe(PHASE.seek);
  await expect(seeker.locator('.seek-blind')).toHaveCount(0);
  await approach(seeker, [await hider.evaluate(() => ({ x: window.__smash!.focus.x, z: window.__smash!.focus.z }))], 2.6);
  await seeker.screenshot({ path: 'test-results/seek-seek.png' });
  await seeker.keyboard.down('KeyF');
  await expect.poll(async () => (await seek(seeker)).phase, { timeout: 8_000, message: `${zone.name}, ${goal.x} ${goal.z}` }).toBe(PHASE.cheer);
  await seeker.keyboard.up('KeyF');
  await seeker.waitForTimeout(300);
  await Promise.all([hider.screenshot({ path: 'test-results/seek-found.png' }), seeker.screenshot({ path: 'test-results/seek-cheer.png' })]);
  expect(Number(await seeker.locator('.purse').textContent())).toBeGreaterThanOrEqual(tuning.seek.foundCoins);
  // The second round of four follows by itself.
  await expect(hider.locator('.seek-draw .turns .lit')).toHaveCount(2, { timeout: 8_000 });
  expect((await seek(hider)).tucked).toBe(false);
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
  test.setTimeout(300_000); // six games at once on one computer
  const pages = await Promise.all(['fire', 'propeller', 'pirate', 'chef', 'viking'].map((hat) => ipad(browser, true, { coins: 0, hats: [hat], worn: hat }))), a = pages[0]!;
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
