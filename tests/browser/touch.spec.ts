import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { touchLayout } from '../../src/input/touchLayout';
import { playLocal, ready } from './start';

test.use({ hasTouch: true });

const layout = touchLayout(1180, 820, { top: 0, right: 0, bottom: 0, left: 0 });
const state = (page: Page) => page.evaluate(() => structuredClone({ focus: window.__smash!.focus, input: window.__smash!.input! }));

/** Real multi-touch through the browser: the full list of fingers currently on the glass. */
const fingers = (cdp: CDPSession) => (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...points: [id: number, x: number, y: number][]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });

test.beforeEach(async ({ page }) => { await playLocal(page); });

test('runs, jumps and smashes with three fingers at once', async ({ page }) => {
  const touch = fingers(await page.context().newCDPSession(page));
  const before = await state(page);
  const thumb: [number, number, number] = [0, 380, 500], smash: [number, number, number] = [1, layout.smash.x, layout.smash.y];
  await touch('touchStart', [0, 280, 500]);
  await touch('touchMove', thumb);
  await expect.poll(async () => (await state(page)).focus.x - before.focus.x).toBeGreaterThan(0.5);
  await touch('touchStart', thumb, smash);
  await touch('touchStart', thumb, smash, [2, layout.jump.x, layout.jump.y]);
  await expect.poll(async () => (await state(page)).focus.y, { intervals: [30] }).toBeGreaterThan(0.5);
  const during = await state(page);
  await page.screenshot({ path: 'test-results/touch.png' });
  expect(during.focus.x - before.focus.x).toBeGreaterThan(0.5);
  expect(during.input.smashHeld).toBe(true);

  await touch('touchEnd');
  const after = await state(page);
  expect(after.input.smashHeld).toBe(false);
  expect(after.input.move).toEqual({ x: 0, y: 0 });
});

test('stops at once when the system cancels the touches', async ({ page }) => {
  const touch = fingers(await page.context().newCDPSession(page));
  await touch('touchStart', [0, 280, 500]);
  await touch('touchMove', [0, 380, 500]);
  expect((await state(page)).input.move.x).toBeGreaterThan(0.9);
  await touch('touchCancel');
  expect((await state(page)).input.move).toEqual({ x: 0, y: 0 });
});

test('lets go and shows the turn picture when the screen is held upright', async ({ page }) => {
  const touch = fingers(await page.context().newCDPSession(page)), hint = page.getByRole('img', { name: 'Vrid skärmen' });
  await expect(hint).toBeHidden();
  await touch('touchStart', [0, 280, 500]);
  await touch('touchMove', [0, 380, 500]);
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(hint).toBeVisible();
  await expect.poll(async () => (await state(page)).input.move.x).toBe(0);
  await page.screenshot({ path: 'test-results/portrait.png' });
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(hint).toBeHidden();
});

test('keeps the controls on the screen after turning, even when the page gets its new size after `resize`', async ({ page }) => {
  // Safari on iPad and iPhone can send `resize` while the page still has its old size. Do the same here.
  await page.evaluate(() => {
    const layer = document.querySelector<HTMLElement>('.touch-layer')!;
    for (const key of ['clientWidth', 'clientHeight'] as const) {
      const real = Object.getOwnPropertyDescriptor(Element.prototype, key)!.get!;
      // Turned a quarter, the old width is the new height.
      const old = Object.getOwnPropertyDescriptor(Element.prototype, key === 'clientWidth' ? 'clientHeight' : 'clientWidth')!.get!;
      Object.defineProperty(layer, key, { get: () => ('early' in layer.dataset ? old : real).call(layer) });
    }
    window.addEventListener('resize', () => { delete layer.dataset.early; }); // added last, so it runs after the game's own
  });
  for (const [width, height] of [[820, 1180], [1180, 820]] as const) {
    await page.evaluate(() => { document.querySelector<HTMLElement>('.touch-layer')!.dataset.early = ''; });
    await page.setViewportSize({ width, height });
    const expected = touchLayout(width, height, { top: 0, right: 0, bottom: 0, left: 0 });
    for (const name of ['joystick', 'smash', 'jump'] as const) {
      await expect.poll(async () => {
        const box = (await page.locator(`.touch-layer .${name}`).boundingBox())!;
        return Math.hypot(box.x + box.width / 2 - expected[name].x, box.y + box.height / 2 - expected[name].y);
      }, { message: `${name} at ${width} x ${height}` }).toBeLessThan(2);
    }
  }
});

test('does not scroll, zoom or select', async ({ page }) => {
  const touch = fingers(await page.context().newCDPSession(page));
  for (let i = 0; i < 2; i++) { await touch('touchStart', [0, 600, 400]); await touch('touchEnd'); }
  await touch('touchStart', [0, 500, 300], [1, 600, 400]);
  await touch('touchMove', [0, 300, 100], [1, 900, 700]);
  await touch('touchEnd');
  expect(await page.evaluate(() => [visualViewport!.scale, scrollX, scrollY, String(getSelection())])).toEqual([1, 0, 0, '']);
});

test('fills the whole screen from the home screen, even when the page is told a height that is too short', async ({ page }) => {
  // iOS can leave out the height of the status bar everywhere except in `vh`. Do the same here, and pretend to be
  // started from the home screen, which Chrome cannot be told to be.
  const missing = 24;
  await page.route('**/*.css', async (route) => {
    const response = await route.fetch();
    const css = (await response.text()).replaceAll('100vh', `calc(100vh + ${missing}px)`);
    await route.fulfill({ response, body: css.replace(/\(display-mode: ?standalone\)/, 'all') });
  });
  await page.reload();
  await ready(page);
  const height = (selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().height);
  for (const selector of ['html', 'canvas', '.menu', '#cover']) expect(await height(selector), selector).toBe(820 + missing);
  await page.getByRole('button', { name: 'Spela lokalt' }).click();
  expect(await height('.touch-layer')).toBe(820); // the controls stay where they can surely be reached
});
