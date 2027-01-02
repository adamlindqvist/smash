/**
 * Draws mock-ups of zones that could lie south of the town, with the game's own materials, light and camera.
 * Run `node tools/generate-zone-previews.mjs [zone ...]`. The pictures end up in reference/zones.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const names = { farm: '1-bondgard', funfair: '2-nojespark', winter: '3-vinterland', dino: '4-dinosaurieland' }, all = Object.keys(names), wanted = process.argv.slice(2).filter((a) => all.includes(a)), out = new URL('../reference/zones/', import.meta.url);
const swap = (code, from, to) => { if (!code.includes(from)) throw new Error(`scenery.ts has changed: ${from}`); return code.replace(from, to); };
/** Opens the southern hedge, and ends the lawn's studs there, for these pictures only. */
const openHedge = {
  name: 'open-hedge', enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/world/scenery.ts')) return null;
    return swap(swap(code, '{ from: [-L, L], to: [L, L] }', '{ from: [-L, L], to: [L, L], gap: { at: L - 5, halfWidth: 1.9 } }'), 'edge = HALF_SIZE + 3.4', 'edge = HEDGE_LINE + 0.1');
  },
};
const server = await createServer({ root: new URL('..', import.meta.url).pathname, plugins: [openHedge], server: { port: 0, host: '127.0.0.1' }, logLevel: 'warn', optimizeDeps: { entries: [], include: ['three'] } });
await server.listen();
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});
try {
  await mkdir(out, { recursive: true });
  for (const zone of wanted.length ? wanted : all) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(e)); page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
    await page.route('**/blank.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(new URL('blank.html', server.resolvedUrls.local[0]).href);
    const pictures = await page.evaluate(async ([zone, ratio]) => (await import('/tools/zone-previews.ts')).drawZone(zone, 1180, 820, ratio), [zone, Number(process.env.RATIO ?? 2)]);
    for (const [name, data] of Object.entries(pictures)) { await writeFile(new URL(`${names[zone]}-${name}.jpg`, out), Buffer.from(data.split(',')[1], 'base64')); console.log(`${names[zone]}-${name}.jpg`); }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
