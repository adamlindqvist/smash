import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const freePort = () => new Promise<string>((resolve, reject) => {
  const server = createServer().once('error', reject).listen(0, '127.0.0.1', () => {
    const { port } = server.address() as AddressInfo;
    server.close(() => resolve(String(port)));
  });
});

// Several runs may go on at once, so each has servers and a copy of the build to itself.
// The workers read this file as well, and find the ports that were chosen first.
const game = process.env.SMASH_GAME_PORT ??= await freePort(), relay = process.env.SMASH_RELAY_PORT ??= await freePort();
// Wrangler would look for a free port by itself, but two runs that start together find the same one.
const inspector = process.env.SMASH_INSPECTOR_PORT ??= await freePort();
const own = process.env.SMASH_OWN_FOLDER ??= join(tmpdir(), `smash-test-${game}`);

// Uses the installed Chrome, so no separate browser download is needed.
export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '*.spec.ts',
  globalTeardown: './tests/browser/cleanUp.ts',
  // The long ones are for `npm run test:full`.
  grepInvert: process.env.FULL ? undefined : /@long/,
  timeout: 45_000,
  // The computers of CI are slow, and things take longer to happen there.
  expect: process.env.CI ? { timeout: 15_000 } : undefined,
  workers: 4,
  fullyParallel: true,
  use: {
    baseURL: `http://127.0.0.1:${game}`,
    channel: 'chrome',
    viewport: { width: 1180, height: 820 }, // iPad Air, landscape
    deviceScaleFactor: 2,
    launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: [
    { command: `mkdir -p "${own}" && cp -R dist "${own}/" && npx vite preview --outDir "${own}/dist" --host 127.0.0.1 --port ${game} --strictPort`, port: Number(game) },
    // The relay as it runs at Cloudflare, but on this computer.
    { command: `npx wrangler dev --port ${relay} --ip 127.0.0.1 --inspector-port ${inspector} --persist-to "${own}/relay"`, cwd: 'relay', port: Number(relay) },
  ],
});
