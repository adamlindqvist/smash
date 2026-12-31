import { rmSync } from 'node:fs';

/** Removes this run's own copy of the build, see playwright.config.ts. */
export default () => rmSync(process.env.SMASH_OWN_FOLDER!, { recursive: true, force: true, maxRetries: 3 });
