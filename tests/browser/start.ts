import type { Page } from '@playwright/test';

export const ready = (page: Page) => page.waitForFunction(() => document.body.classList.contains('ready'));

/** Opens the game and goes through the menu to the game for one. */
export async function playLocal(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'Spela lokalt' }).click();
}
