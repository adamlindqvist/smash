/**
 * Draws the pictures in the menus, of Buster in each colour and of every hat, with the game's own model, materials and light.
 * Run `npm run portraits` after changing the models or src/character/looks.ts.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const folder = (name) => new URL(`../src/ui/${name}/`, import.meta.url);
const jobs = [{ draw: 'drawPortraits', size: 512, out: folder('portraits') }, { draw: 'drawHats', size: 320, out: folder('hats') }];

const server = await createServer({ root: new URL('..', import.meta.url).pathname, server: { port: 0, host: '127.0.0.1' }, logLevel: 'warn', optimizeDeps: { entries: [], include: ['three'] } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  // Any page of the server will do, as long as the game itself does not start.
  await page.route('**/blank.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(new URL('blank.html', server.resolvedUrls.local[0]).href);
  for (const { draw, size, out } of jobs) {
    const pictures = await page.evaluate(async ([draw, size]) => (await import('/tools/portraits.ts'))[draw](size), [draw, size]);
    await mkdir(out, { recursive: true });
    for (const [name, data] of Object.entries(pictures)) {
      const file = Buffer.from(data.split(',')[1], 'base64');
      await writeFile(new URL(`${name}.webp`, out), file);
      console.log(`${name}.webp ${(file.length / 1024).toFixed(0)} kB`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
