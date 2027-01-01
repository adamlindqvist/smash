import type { Page } from '@playwright/test';
import { tuning } from '../../src/config/tuning';

/** The relay of this very run, see playwright.config.ts. */
export const relay = `ws://127.0.0.1:${process.env.SMASH_RELAY_PORT}`;

export const ready = (page: Page) => page.waitForFunction(() => document.body.classList.contains('ready'));

/** Opens the game and goes through the menu to the game for one. */
export async function playLocal(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'Spela lokalt' }).click();
}

/** Runs to the nearest coin, again and again, until this player has picked one up. */
export async function pickUpCoin(page: Page): Promise<void> {
  await page.evaluate(async (yaw) => {
    const { move } = window.__smash!.input!, purse = () => document.querySelector('.purse')!.textContent, before = purse();
    for (let end = Date.now() + 20_000; purse() === before && Date.now() < end; await new Promise(requestAnimationFrame)) {
      const at = window.__smash!.focus, far = (k: { x: number; z: number }) => Math.hypot(k.x - at.x, k.z - at.z);
      const coin = window.__coop!().coins.sort((a, b) => far(a) - far(b))[0];
      if (!coin) break;
      const dx = (coin.x - at.x) / (far(coin) || 1), dz = (coin.z - at.z) / (far(coin) || 1);
      move.x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      move.y = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    }
    move.x = move.y = 0;
  }, tuning.camera.yaw);
}

/** How many coins lie on the ground. */
export const coinsLying = (page: Page) => page.evaluate(() => window.__coop!().coins.length);

/** Runs straight to a place and stops there. */
export async function walk(page: Page, x: number, z: number): Promise<void> {
  await page.evaluate(async ([x, z, yaw]) => {
    const { move } = window.__smash!.input!;
    for (let end = Date.now() + 8_000; Date.now() < end; await new Promise(requestAnimationFrame)) {
      const at = window.__smash!.focus, dx = x! - at.x, dz = z! - at.z, far = Math.hypot(dx, dz);
      if (far < 0.25) break;
      move.x = (dx * Math.cos(yaw!) - dz * Math.sin(yaw!)) / far;
      move.y = (-dx * Math.sin(yaw!) - dz * Math.cos(yaw!)) / far;
    }
    move.x = move.y = 0;
  }, [x, z, tuning.camera.yaw]);
}
