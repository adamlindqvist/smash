import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Tells pages that are already open, or were kept by the browser, that there is a newer one. */
const build = Date.now().toString(36);

export default defineConfig({
  // Relative paths, so the build works both at the root and under /smash/ on GitHub Pages.
  base: './',
  define: { __BUILD__: JSON.stringify(build) },
  plugins: [react(), { name: 'version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build }) }); } }],
  build: { chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'] },
});
