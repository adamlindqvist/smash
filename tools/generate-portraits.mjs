/**
 * Draws the pictures of Buster in the start menu, one for each colour, with the game's own model, materials and light.
 * Run `npm run portraits` after changing the model or src/character/looks.ts.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const SIZE = 512, out = new URL('../src/ui/portraits/', import.meta.url);

const server = await createServer({ root: new URL('..', import.meta.url).pathname, server: { port: 0, host: '127.0.0.1' }, logLevel: 'warn', optimizeDeps: { entries: [], include: ['three'] } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  // Any page of the server will do, as long as the game itself does not start.
  await page.route('**/blank.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(new URL('blank.html', server.resolvedUrls.local[0]).href);
  const pictures = await page.evaluate(async (size) => {
    const [{ drawPortraits }] = await Promise.all([import('/tools/portraits.ts')]);
    return drawPortraits(size);
  }, SIZE);
  await mkdir(out, { recursive: true });
  for (const [name, data] of Object.entries(pictures)) {
    const file = Buffer.from(data.split(',')[1], 'base64');
    await writeFile(new URL(`${name}.webp`, out), file);
    console.log(`${name}.webp ${(file.length / 1024).toFixed(0)} kB`);
  }
} finally {
  await browser.close();
  await server.close();
}
