import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async () => ({
  plugins: [react(), tailwindcss()],
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'e2e/helpers/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/*.spec.ts', 'node_modules/**'],
    setupFiles: ['./src/test/setup.ts'],
    // Threads pool measured ~3x faster than the default forks pool on
    // Windows (fork-per-file spawn + jsdom env churn dominated wall time;
    // see track 20261209-fast-test-loop evidence). Isolation stays on.
    pool: 'threads',
    // Explicit ceilings instead of the Vitest defaults (5s test / 10s hook),
    // which assume an unloaded machine. Under `pnpm verify`, Lane B's cargo
    // compile/test runs beside the suite and per-file environment+import+
    // setup dominates wall time (~80% in baseline runs; slowest observed
    // test 1.3s under concurrent cargo). 15s/30s still bound a genuinely
    // hung test or hook while absorbing lane-contention spikes.
    testTimeout: 15000,
    hookTimeout: 30000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage/frontend',
      include: ['src/**/*.{ts,tsx}'],
      // src/App.tsx and src/main.tsx are entry shells (router/render wiring
      // only, exercised by e2e smoke); excluded per track FR-1 with this
      // recorded rationale. No other exclusions may be added to flatter
      // numbers (FR-3).
      exclude: [
        'src/**/*.test.*',
        'src/**/*.spec.*',
        'src/test/**',
        'src/vite-env.d.ts',
        'src/App.tsx',
        'src/main.tsx',
      ],
      all: true,
      // Ratcheted above the 2026-12-09 baseline (Stmts 80.2 / Branch 75.7 /
      // Funcs 73.7 / Lines 82.7) with a safety margin below measured final
      // coverage (see verification/phase-1.md). Keep thresholds below a
      // fresh local `pnpm test:coverage` measurement before raising.
      thresholds: {
        statements: 90,
        branches: 84,
        functions: 91,
        lines: 93,
      },
    },
  },

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ['**/src-tauri/**'],
    },
  },
}));
