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
// Per-leg CI worker count from the e2e.yml matrix (PW_WORKERS). Default 4;
// the macOS Intel leg pins 2 (workers=4 timed out heavy specs there).
const ciWorkers = Number(process.env.PW_WORKERS) || 4;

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
  // CI keeps retries:1 on top; workers default to PW_WORKERS (matrix: 4 on
  // Windows/Ubuntu, 2 on macOS Intel which is sharded 1/2×2 instead — see
  // e2e.yml). Browser downloads are cached in e2e.yml (no extra runner
  // minutes on the unsharded legs).
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // PW_WORKERS lets e2e.yml dial the macOS Intel runner down to 2 (it flakes
  // at 4 under load and is sharded instead); unset/0 falls back to 4.
  workers: isCI ? ciWorkers : 4,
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
