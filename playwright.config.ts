import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config for Rafiq E2E harness.
 * - Web E2E (default): `pnpm dev` Vite server at http://localhost:1420 + mocked Tauri invokes. Zero native deps.
 * - Native E2E (opt-in): set TAURI_E2E_NATIVE=1 to boot via `pnpm tauri:dev` (development CSP)
 *   with tauri-driver.
 * See e2e/README.md and spec FR-1.
 */
const isCI = !!process.env.CI;
const isNative = !!process.env.TAURI_E2E_NATIVE;

// `pnpm test:a11y` is `playwright test --project=a11y`. The a11y project is
// registered with an empty match set for every other invocation, so the 3-OS
// `pnpm e2e` job keeps running exactly the pre-existing 12 specs.
const a11ySelected = process.argv.some(
  (arg, index, args) =>
    arg === '--project=a11y' ||
    ((arg === '--project' || arg === '-p') && args[index + 1] === 'a11y'),
);

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  // Parallelism is safe here: every test gets a fresh Playwright page/context
  // with its own mocked-Tauri localStorage, and the shared Vite webServer is
  // read-only. Measured locally: serial 348.8s (75/76, one goto timeout under
  // load) vs --workers=4 97s (76/76); workers=2 93.8s vs workers=4 50.1s
  // (both 76/76, no retries/flakes) in the 20261209-e2e-ci-walltime sweep.
  // CI keeps retries:1 on top and now also uses workers=4 (hosted runners
  // expose ≈4 cores; PR CI to confirm); sharding was rejected in favour of workers + browser
  // caching in .github/workflows/e2e.yml (no extra runner minutes).
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: 4,
  reporter: isCI ? [['html', { open: 'never' }], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:1420',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: {
    command: isNative ? 'pnpm tauri:dev -- --port 1420' : 'pnpm dev',
    url: 'http://localhost:1420',
    reuseExistingServer: !isCI,
    timeout: 120 * 1000,
    env: {
      // Ephemeral dir is injected per-test via e2e/helpers/isolated-dir; global fallback for local dev.
      TAURI_E2E: '1',
    },
    stdout: 'pipe',
    stderr: 'pipe',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: '**/a11y/**',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'a11y',
      testDir: './e2e/a11y',
      testIgnore: a11ySelected ? [] : '**/*',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
