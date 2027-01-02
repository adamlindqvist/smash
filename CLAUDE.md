# Tests

Do not run the heavy tests in a working session. They belong in CI.

- Run here: `npx tsc -p .` and `npm test`, or only the test files that the change touches.
- Do not run here: `npm run test:browser`, `npm run test:full`, or anything with `FULL=1`. Without a graphics card the browser tests take many minutes, and some fail only because the picture is drawn too slowly.
- Still write and update the heavy tests when the game changes, and look at their result in CI after the push. Say plainly what has not been run.
- CI runs the browser tests, the long ones included, on every push to any branch (`.github/workflows/browser.yml`). They do not stop the deploy.
- CI runs `npm test` with `FULL=1` on every push to `main`, and the game is not published unless it succeeds (`.github/workflows/deploy.yml`).
- A few screenshots, or a short measurement of one place, are fine here.
