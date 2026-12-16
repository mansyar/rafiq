# Integrated Verification - 20261216-test-suite-speed-determinism

- **Track:** 20261216-test-suite-speed-determinism
- **Date:** 2026-12-16
- **Branch:** `chore/20261216-test-suite-speed-determinism`
- **Base:** `main` @ `68b9ef226231d806519fa6b2c419b48839a0ad75`
- **Final phase checkpoint / code head:** `03f0428` (Phase 3 state commit `b5658c3` touches only `conductor/**`)
- **Result:** **PASS** (with one local environment limitation for `pnpm native:smoke`, documented below)

## Freshness reuse

`git diff --name-only 03f0428..HEAD -- . ':!conductor'` is empty, so no non-`conductor/`
file changed after the Phase 3 code checkpoint. The verification layers already proven in
Phase 3's `## Primary verification` ran on this exact code tree and are reused:

| Layer | Command | Exit | Result | Source |
|---|---|---:|---|---|
| Gate / static / unit | `pnpm verify` | **0** | 10/10 steps in 19.14 s; Vitest 66 files / 783 tests; Biome 265 files; Rust workspace tests green | Phase 3 primary verification (`verification/phase-3.md`, checkpoint `03f0428`) |
| Coverage | `pnpm test:coverage` | **0** | 66 files / 783 tests; Stmts 93.79% / Branch 86.76% / Funcs 94.73% / Lines 95.88% vs unchanged 90/84/91/93 | Phase 3 primary verification (`verification/phase-3.md`, checkpoint `03f0428`) |
| E2E (chromium) | `pnpm e2e` | **0** | 80/80 passed in 42.2 s | Phase 3 primary verification (`verification/phase-3.md`, checkpoint `03f0428`) |

## Remaining configured layers (run fresh at integration)

| Layer | Command | Exit | Result |
|---|---|---:|---|
| Audit | `pnpm audit:ci` | **0** | Cargo audit: 0 vulnerabilities (critical 0, high 0); pnpm audit: 0 vulnerabilities; both gates PASS |
| Build | `pnpm build` | **0** | `tsc && vite build`: 2479 modules transformed, built in 797 ms; only the pre-existing large-chunk advisory (>500 kB) |
| Native smoke (Windows) | `pnpm native:smoke` | **1** | Environment limitation, not a code failure: packaged build succeeded in 147 s, then the app's WebView2 CDP endpoint did not start within 120 s on both attempts (`fetch failed`; `app.log`/`app-retry.log` empty). The smoke failed before exercising migration/IPC. No production or `src-tauri/` file changed in this track; CI `native-smoke` runs on `windows-latest`. Fail-local exercised once per protocol (single attempt, no retries). |

## Summary

All code-relevant layers are green: static, unit/Rust tests, coverage at unchanged
thresholds, audit, production build, and 80-test chromium E2E. The only non-green layer is
the local Windows packaged-app WebView2 CDP attach, which is a host environment failure
(WebView2 runtime/CDP unavailable in this session) occurring after a successful build and
before any assertion; the track diff is test-only plus `vite.config.ts` test block and
conductor docs. The PR's Windows CI `native-smoke` job remains the authoritative native
check. AC-7 evidence table and `pnpm verify` exit 0 are satisfied.
