# Tests

Do not run the heavy tests in a working session. They belong in CI.

- Run here: `npx tsc -p .` and `npm test`, or only the test files that the change touches.
- Do not run here: `npm run test:browser`, `npm run test:full`, or anything with `FULL=1`. Without a graphics card the browser tests take many minutes, and some fail only because the picture is drawn too slowly.
- Still write and update the heavy tests when the game changes, and say plainly which of them have not been run.
- CI (`.github/workflows/deploy.yml`) runs `npm test` with `FULL=1` on every push to `main`. It does not run the browser tests yet.
- A few screenshots, or a short measurement of one place, are fine here.
