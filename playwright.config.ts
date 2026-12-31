import { defineConfig } from '@playwright/test';

// Uses the installed Chrome, so no separate browser download is needed.
export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '*.spec.ts',
  timeout: 45_000,
  workers: 4,
  fullyParallel: true,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    viewport: { width: 1180, height: 820 }, // iPad Air, landscape
    deviceScaleFactor: 2,
    launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  // Vite allows one preview per project, so share the iPad server when it is already running.
  webServer: [
    { command: 'npx vite preview --host --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
    // The relay as it runs at Cloudflare, but on this computer.
    { command: 'npm --prefix relay run dev', port: 8787, reuseExistingServer: true },
  ],
});
