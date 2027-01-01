import { expect, test, type Page } from '@playwright/test';
import { ready } from './start';

test.use({ hasTouch: true });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const worn = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('smash.savings')!).worn as string | null);
const hasHat = (page: Page) => page.evaluate(() => window.__coop!().piggy.hat);

async function play(page: Page, hats: string[], on: string | null): Promise<void> {
  await page.addInitScript((saved) => { if (!localStorage.getItem('smash.savings')) localStorage.setItem('smash.savings', saved); }, JSON.stringify({ coins: 0, hats, worn: on }));
  await page.goto('/');
  await ready(page);
  await expect(button(page, 'Hattar')).toHaveCount(0); // not in the start menu
  await button(page, 'Spela lokalt').tap();
}

test('puts hats on and takes them off from the menu, which is remembered', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await play(page, ['fire', 'crown'], 'fire');
  await button(page, 'Hattar').tap();
  await expect(button(page, 'Brandhjälm')).toHaveAttribute('aria-current', 'true');
  const prepared = () => page.evaluate(() => [window.__smash!.programs, window.__smash!.geometries]), before = await prepared();

  await button(page, 'Krona').tap();
  await expect(button(page, 'Krona')).toHaveAttribute('aria-current', 'true');
  expect([await worn(page), await hasHat(page)]).toEqual(['crown', true]);
  await button(page, 'Krona').tap(); // the same one again
  expect([await worn(page), await hasHat(page)]).toEqual([null, false]);
  await button(page, 'Brandhjälm').tap();
  await button(page, 'Ingen hatt').tap();
  expect([await worn(page), await hasHat(page)]).toEqual([null, false]);
  await button(page, 'Krona').tap();
  await page.waitForTimeout(200);
  expect(await prepared()).toEqual(before);

  await expect(button(page, 'Vikingahjälm, inte än')).toBeDisabled();
  await page.reload();
  await ready(page);
  expect([await worn(page), await hasHat(page)]).toEqual(['crown', true]);
  expect(problems).toEqual([]);
});

test('stands still while the menu is open, and runs on when it is closed', async ({ page }) => {
  await play(page, ['fire'], null);
  const at = () => page.evaluate(() => ({ ...window.__smash!.focus })), smash = page.getByLabel('Smash');
  await expect(smash).toBeVisible();
  for (const close of ['button', 'outside', 'key'] as const) {
    await button(page, 'Hattar').tap();
    await expect(page.getByRole('dialog', { name: 'Hattar' })).toBeVisible();
    await expect(smash).toHaveCount(0);
    const before = await at();
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyS');
    const after = await at();
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.05);
    if (close === 'button') await button(page, 'Stäng').tap(); else if (close === 'outside') await page.touchscreen.tap(590, 330); else await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(smash).toBeVisible();
  }
  await page.waitForTimeout(150); // the touch controls are back, and measure the screen first
  const before = await at();
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyS');
  expect((await at()).z - before.z).toBeGreaterThan(0.5);
});

for (const [width, height] of [[1180, 820], [1024, 768], [812, 375]] as const) test(`fits on a screen of ${width} by ${height}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await play(page, ['fire', 'propeller', 'pirate', 'crown', 'chef', 'viking'], 'viking');
  await button(page, 'Hattar').tap();
  await page.waitForTimeout(350);
  for (const name of ['Ingen hatt', 'Brandhjälm', 'Vikingahjälm', 'Stäng']) {
    const box = (await button(page, name).boundingBox())!;
    expect(Math.min(box.x, box.y, width - box.x - box.width, height - box.y - box.height), name).toBeGreaterThanOrEqual(0);
    expect(box.width, name).toBeGreaterThan(44);
  }
});
