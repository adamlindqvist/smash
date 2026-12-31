import { expect, test, type Page } from '@playwright/test';
import { coinsLying, pickUpCoin, ready } from './start';

test.use({ hasTouch: true });

const focus = (page: Page) => page.evaluate(() => ({ ...window.__smash!.focus }));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.goto('/?relay=ws://127.0.0.1:8787');
  await ready(page);
});
test.afterEach(() => { expect(problems).toEqual([]); });

test('nothing moves in the game until somebody has chosen', async ({ page }) => {
  await expect(page.locator('.touch-layer')).toHaveCount(0);
  const before = await focus(page);
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyS');
  const after = await focus(page);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.02);
});

test('playing alone starts with one tap', async ({ page }) => {
  await page.waitForTimeout(400); // the loading picture fades away
  await page.screenshot({ path: 'test-results/menu-start.png' });
  await button(page, 'Spela lokalt').tap();
  await expect(page.locator('.menu')).toHaveCount(0);
  await expect(page.locator('.touch-layer')).toBeVisible();
});

test('multiplayer asks for a colour, which is remembered', async ({ page }) => {
  await button(page, 'Spela multiplayer').tap();
  const choices = page.locator('.look');
  await expect(choices).toHaveCount(6);
  await expect(page.locator('.look[aria-current]')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/menu-looks.png' });
  await button(page, 'Tillbaka').tap();
  await button(page, 'Spela multiplayer').tap();
  await button(page, 'Lila').tap();
  await expect(page.locator('.menu')).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/menu-purple.png' });

  await page.reload();
  await ready(page);
  await button(page, 'Spela multiplayer').tap();
  await expect(page.locator('.look[aria-current]')).toHaveAttribute('aria-label', 'Lila');
});

test('a finger that slides a little still counts, one that leaves the button does not', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page), box = (await button(page, 'Spela lokalt').boundingBox())!;
  const slide = async (dx: number) => {
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await slide(-box.width);
  await page.waitForTimeout(150);
  await expect(page.locator('.menu')).toHaveCount(1);
  await slide(60);
  await expect(page.locator('.menu')).toHaveCount(0);
});

test('the home button must be held, and leads back to a fresh start', async ({ page }) => {
  await button(page, 'Spela lokalt').tap();
  const start = await focus(page), home = page.locator('.home');
  await page.keyboard.down('KeyF');
  await expect.poll(() => coinsLying(page)).toBeGreaterThan(0); // the car stands right beside him
  await page.keyboard.up('KeyF');
  await pickUpCoin(page);
  await expect(page.locator('.purse')).not.toHaveText('0');
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyS');
  await home.tap();
  await page.waitForTimeout(1100);
  await expect(page.locator('.menu')).toHaveCount(0);

  await home.hover();
  await page.mouse.down();
  await expect(page.locator('.menu.start')).toBeVisible();
  await page.mouse.up();
  await expect.poll(async () => { const at = await focus(page); return Math.hypot(at.x - start.x, at.z - start.z); }).toBeLessThan(0.1);
  await expect(page.locator('.touch-layer')).toHaveCount(0);
  await expect(page.locator('.purse')).toHaveCount(0);
  await button(page, 'Spela lokalt').tap();
  await expect(page.locator('.purse')).toHaveText('0');
  expect(await coinsLying(page)).toBe(0);
});

test('shows when there is no contact, and the game goes on', async ({ page }) => {
  await page.goto('/?relay=ws://127.0.0.1:1');
  await ready(page);
  await expect(page.locator('.company')).toHaveCount(0);
  await button(page, 'Spela multiplayer').tap();
  await button(page, 'Blå').tap();
  await expect(page.locator('.company.lost')).toBeVisible();
  await page.screenshot({ path: 'test-results/no-contact.png' });
  await expect(page.locator('.touch-layer')).toBeVisible();
  problems = problems.filter((p) => !p.includes('ERR_UNSAFE_PORT') && !p.includes('ERR_CONNECTION_REFUSED'));
});

test('an old page fetches the new version by itself once, then offers a button', async ({ page }) => {
  await page.route('**/version.json*', (route) => route.fulfill({ json: { build: 'newer' } }));
  await page.goto('/?relay=ws://127.0.0.1:8787');
  await page.waitForURL(/v=newer$/);
  await ready(page);
  expect(new URL(page.url()).searchParams.get('relay')).toBe('ws://127.0.0.1:8787');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/reload-menu.png' });
  await button(page, 'Hämta nya versionen').tap();
  await page.waitForURL(/v=newer\.\w+$/);
  await ready(page);
  // Still old: the button is back, and the page does not go on loading by itself.
  await expect(button(page, 'Hämta nya versionen')).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.url()).toMatch(/v=newer\.\w+$/);
});

test('a new version during play waits for a held button', async ({ page }) => {
  await expect(page.locator('.reload')).toHaveCount(0);
  await button(page, 'Spela lokalt').tap();
  await page.route('**/version.json*', (route) => route.fulfill({ json: { build: 'newer' } }));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // as when the iPad wakes up
  const reload = page.locator('.reload');
  await expect(reload).toBeVisible();
  const [above, below] = [(await page.locator('.purse').boundingBox())!, (await reload.boundingBox())!];
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height); // the coins are in the same corner
  await page.screenshot({ path: 'test-results/reload-playing.png' });
  await reload.tap();
  await page.waitForTimeout(1100);
  expect(page.url()).not.toContain('v=newer');
  await reload.hover();
  await page.mouse.down();
  await page.waitForURL(/v=newer\.\w+$/);
});
