# Implementation Plan: macOS and Linux Packaged Smoke

**Branch:** `chore/20261205-packaged-smoke-macos-linux`
**Base:** `main`

> **Phase states:** `not started` | `in progress` | `verified`

## Phase 1: Shared harness extraction with Windows parity

**Goal:** Move the platform-neutral parts of the Windows smoke into `scripts/native/` and rebuild `native-smoke.mjs` on them with identical behaviour, so later platforms reuse one implementation.
**Depends on:** none
**Covers:** FR-1, FR-2, NFR-6
**Touches:** `scripts/native/cli.mjs`, `scripts/native/db.mjs`, `scripts/native/artifacts.mjs`, `scripts/native/process.mjs`, `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`
**Verification:** `pnpm test:native-smoke && pnpm check:ui`
**Status:** verified
**Result:** verified
**Checkpoint:** 6cff04a
**Evidence:** conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-1.md

- [x] **P1.T1: Extract the shared modules** — covers: FR-1
  - [x] P1.T1.1: `scripts/native/cli.mjs` — flag parsing (`--skip-build`, `--keep-data`, `--artifacts`, `--platform`) that rejects unknown flags, plus `platformGate(platform, current)` returning the `skipped (<platform> only)` outcome.
  - [x] P1.T1.2: `scripts/native/db.mjs` — `readTableCounts`, `hasPrayerRow`, `hasBookmark`, `readQuranBookmarkRows`, `isIsoTimestamp`, `wipeUserTables`, `validateSmokeResult`, moved unchanged from `native-smoke.mjs`.
  - [x] P1.T1.3: `scripts/native/artifacts.mjs` — timestamped evidence directory creation, `result.json` writing, database copies, log tail capture.
  - [x] P1.T1.4: `scripts/native/process.mjs` — `delay`, `getFreePort`, `waitForExit`, `stopApp` with `SIGTERM` → `SIGKILL` escalation and a report of which signal ended the process.
- [x] **P1.T2: Rebuild the Windows entry on the shared modules** — covers: FR-2
  - [x] P1.T2.1: Replace the moved code in `scripts/native-smoke.mjs` with imports; keep the CDP build/launch/drive/migrate/log/bookmark/restart/backup-round-trip sequence and its two-attempt startup retry byte-for-byte in behaviour.
  - [x] P1.T2.2: Keep the non-Windows early exit, now routed through `platformGate`, so the script still exits 0 with `skipped (Windows only)` elsewhere.
- [x] **P1.T3: Prove nothing regressed** — covers: FR-2, NFR-6
  - [x] P1.T3.1: Update `scripts/native-smoke.test.mjs` for the new import paths and add cases for unknown-flag rejection and the platform gate.
  - [x] P1.T3.2: Run the harness self-tests and `pnpm test:native-smoke` on Windows; the real Windows CI job stays the final proof at PR time.

## Phase 2: macOS packaged launch proof

**Goal:** Build the bundle, launch the packaged binary against a seeded schema-v2 database, and prove migration, seeded-row survival and a clean exit.
**Depends on:** Phase 1
**Covers:** FR-3, FR-5 (macOS half), FR-6, NFR-3, NFR-4, NFR-5
**Touches:** `scripts/native-smoke-macos.mjs`, `scripts/native/macos.test.mjs`, `package.json`
**Verification:** `pnpm test:native-smoke && node scripts/native-smoke-macos.mjs`
**Status:** verified
**Result:** verified
**Checkpoint:** 752f5a9
**Evidence:** conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-2.md

- [x] **P2.T1: Implement the macOS entry** — covers: FR-3
  - [x] P2.T1.1: Build with `pnpm tauri build` (skippable with `--skip-build`), resolving the binary at `src-tauri/target/release/bundle/macos/Rafiq.app/Contents/MacOS/rafiq`.
  - [x] P2.T1.2: Seed a schema-v2 database into a fresh temp app-data directory, launch the binary with `TAURI_E2E_APP_DATA_DIR`, and poll until `schema_version` reaches 4 with a bounded timeout.
  - [x] P2.T1.3: Assert the seeded rows (prayer log row, bookmark, settings) survive migration, a startup log line proves window/tray initialisation, and `SIGTERM` exits with code 0.
- [x] **P2.T2: Host gating and evidence** — covers: FR-5, FR-6, NFR-3, NFR-4
  - [x] P2.T2.1: Exit 0 with `skipped (macOS only)` on any other host, before building anything.
  - [x] P2.T2.2: Write `result.json` with one entry per assertion, copy the seeded and final databases, and keep the app log; never write outside the evidence directory except the temp app-data dir.
- [x] **P2.T3: Self-tests** — covers: FR-8 (macOS half)
  - [x] P2.T3.1: `scripts/native/macos.test.mjs` covers the bundle path resolution, the schema-target poll (including the newer-schema refusal case), and the macOS result validator.
  - [x] P2.T3.2: Add `native:smoke:macos` to `package.json` and wire `scripts/native/` into `test:native-smoke`.

## Phase 3: Linux WebDriver packaged smoke

**Goal:** Drive the packaged Linux binary's real UI and IPC under Xvfb and prove a logged prayer and a bookmark survive a restart.
**Depends on:** Phase 2
**Covers:** FR-4, FR-5 (Linux half), FR-6, NFR-3, NFR-4
**Touches:** `scripts/native-smoke-linux.mjs`, `scripts/native/webdriver.mjs`, `scripts/native/webdriver.test.mjs`, `scripts/native/linux.test.mjs`, `package.json`
**Verification:** `pnpm test:native-smoke && node scripts/native-smoke-linux.mjs`
**Status:** verified
**Result:** verified
**Checkpoint:** 48a6d55
**Evidence:** conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-3.md

- [x] **P3.T1: Minimal WebDriver client** — covers: FR-4
  - [x] P3.T1.1: `scripts/native/webdriver.mjs` speaks the W3C protocol to `tauri-driver` over `fetch`: create session with `tauri:options.application`, find element(s), click, send keys, read text, delete session, with bounded retries and a named error per failed command.
  - [x] P3.T1.2: Reuse `getFreePort`, `waitForExit` and `stopApp` from Phase 1 rather than re-implementing process control.
- [x] **P3.T2: The Linux flow** — covers: FR-4
  - [x] P3.T2.1: Launch the built binary under `xvfb-run` with a fresh `TAURI_E2E_APP_DATA_DIR` and a seeded schema-v2 database; assert migration to v4 first.
  - [x] P3.T2.2: Through the UI: assert Today shows the five prayer times, log Fajr, open the reader and bookmark ayah 2:255, then quit the app.
  - [x] P3.T2.3: Relaunch against the same data directory and prove the prayer row and the bookmark are still present in both the UI and the SQLite file.
- [x] **P3.T3: Gating, evidence and self-tests** — covers: FR-5, FR-6, FR-8 (Linux half), NFR-3, NFR-4
  - [x] P3.T3.1: Exit 0 with `skipped (Linux only)` elsewhere; write `result.json`, log, database copies and a failure screenshot into the evidence directory.
  - [x] P3.T3.2: `scripts/native/webdriver.test.mjs` covers URL/session-payload construction and error mapping with a stubbed `fetch`; `scripts/native/linux.test.mjs` covers the result validator and the fresh-directory contract (AC-10).

## Phase 4: CI jobs, tray checklist, and full verification

**Goal:** Run both smokes on every pull request, document the manual tray checks, and close with the full suite green.
**Depends on:** Phase 3
**Covers:** FR-5 (dispatcher), FR-7, FR-9, FR-10, NFR-1, NFR-2, NFR-7, AC-4, AC-5, AC-6, AC-9
**Touches:** `.github/workflows/ci.yml`, `package.json`, `e2e/README.md`, `conductor/tech-stack.md`, `scripts/native-smoke-dispatch.mjs`, `scripts/native/dispatch.test.mjs`
**Verification:** `pnpm verify && pnpm test:native-smoke`
**Status:** verified
**Result:** verified
**Checkpoint:** 4bde66f
**Evidence:** conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-4.md

- [x] **P4.T1: Dispatcher and scripts** — covers: FR-5
  - [x] P4.T1.1: `pnpm native:smoke` detects the host and runs the matching entry (`windows`/`macos`/`linux`); `native:smoke:windows|macos|linux` pass through; `verify_phase` keeps working on Windows.
- [x] **P4.T2: CI jobs** — covers: FR-7, NFR-1, NFR-2
  - [x] P4.T2.1: `native-smoke-macos` on `macos-15-intel` and `native-smoke-linux` on `ubuntu-latest`, on `pull_request` and pushes to `main`, mirroring the existing job's pnpm/node/rust caching and adding `webkit2gtk-driver`, `xvfb` and a cargo-installed `tauri-driver` for Linux.
  - [x] P4.T2.2: Failure-only artifact upload of `.conductor/evidence/native-smoke-*` with 7-day retention.
- [x] **P4.T3: Manual tray checklist and docs** — covers: FR-9
  - [x] P4.T3.1: Add the four tray checks (icon present, menu labels, countdown freshness, quit exits cleanly) for both OSes to `e2e/README.md`.
  - [x] P4.T3.2: Add the dated `tech-stack.md` note recording the two new layers, the `tauri-driver`/Xvfb constraint, the macOS launch-only limitation and why (no CDP, no WebDriver).
- [x] **P4.T4: Confirm no product surface changed** — covers: FR-10, NFR-7
  - [x] P4.T4.1: Assert `git diff` against base touches no `src-tauri` file, `EXPECTED_COMMANDS` is still 51, and `package.json` changed only in `scripts`.

## Phase R1: Review Fixes

**Goal:** Close the five findings from the first review round: the Linux entry launched the app twice, the macOS proof demanded an exit code the app cannot produce, the macOS schema poll could fail on a transient lock, both new CI jobs uploaded evidence only on failure, and the Xvfb wrapper hid the real child from teardown.

**Depends on:** Phase 4
**Covers:** FR-3, FR-4, FR-6, FR-7, NFR-3, NFR-4, AC-2, AC-3, AC-5, AC-6
**Touches:** `scripts/native-smoke-linux.mjs`, `scripts/native-smoke-macos.mjs`, `scripts/native/linux.test.mjs`, `scripts/native/macos.test.mjs`, `.github/workflows/ci.yml`, `conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-R1.md`
**Verification:** `pnpm test:native-smoke && pnpm verify`
**Status:** verified
**Result:** verified
**Checkpoint:** 4cb753d
**Evidence:** conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-R1.md

- [x] **R1.T1: Let WebDriver own the app lifecycle (F1)** - covers: FR-4, AC-3
  - [x] R1.T1.1: Remove both `launchApp` calls so `createSession(BINARY_PATH)` is the only launch and `deleteSession()` the only teardown; the restart opens a second session against the same app-data dir.
- [x] **R1.T2: Stop hiding the child behind Xvfb (F5)** - covers: FR-4, NFR-4
  - [x] R1.T2.1: Drop the per-command `xvfb-run` wrapper, require an existing display, and let CI wrap the single `pnpm native:smoke:linux` step so teardown signals the real `tauri-driver` pid.
- [x] **R1.T3: Accept a clean SIGTERM on macOS (F2)** - covers: FR-3, AC-2
  - [x] R1.T3.1: Assert non-escalated termination by exit code 0 or signal `SIGTERM` in both the check and `validateMacosResult`, and cover the signal case in `macos.test.mjs`.
- [x] **R1.T4: Survive a transient lock while polling (F3)** - covers: FR-3, NFR-3
  - [x] R1.T4.1: Retry `readVersion` failures inside `pollSchemaVersion` until the deadline, still failing fast on a newer-than-target schema; test the throw-once case.
- [x] **R1.T5: Keep the evidence of a passing run (F4)** - covers: FR-6, AC-5
  - [x] R1.T5.1: Upload both new jobs' artifacts with `if: always()` and `if-no-files-found: ignore`.
- [x] **R1.T6: Correct the evidence prose** - covers: FR-8
  - [x] R1.T6.1: Fix the `--experimental-sqlite` claim for `native:smoke:linux` in `phase-4.md` and the mislabelled NFR rows in `integrated.md`.

## Phase R2: CI Package Fix

**Goal:** Make the Linux job able to install its WebDriver: on Ubuntu 24.04 the binary package is `webkitgtk-webdriver`, and `webkit2gtk-driver` has no installation candidate, so the first PR run failed at the apt step before the smoke ran.

**Depends on:** Phase 4
**Covers:** FR-7, AC-3, AC-5, AC-6, NFR-4
**Touches:** `.github/workflows/ci.yml`, `scripts/native-smoke-linux.mjs`, `scripts/native/webdriver.mjs`, `scripts/native/process.mjs`, `scripts/native/linux.test.mjs`, `scripts/native/webdriver.test.mjs`, `conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-R2.md`
**Verification:** `gh pr checks <pr>` (the Linux job can only run in CI)
**Status:** verified
**Result:** verified
**Checkpoint:** see the fix commit on this branch
**Evidence:** conductor/tracks/20261205-packaged-smoke-macos-linux/verification/phase-R2.md

- [x] **R2.T1: Install the WebDriver package that exists (FR-7)** - covers: FR-7, AC-3
  - [x] R2.T1.1: Replace `webkit2gtk-driver` with `webkitgtk-webdriver` in the Linux install step and record the failure that proved it.
- [x] **R2.T2: Give WebKitWebDriver an accessibility bus and a real session budget (FR-7, AC-3)** - covers: FR-7, AC-3
  - [x] R2.T2.1: Install `at-spi2-core` and `dbus-x11` and run the Linux smoke under `dbus-run-session`.
  - [x] R2.T2.2: Use a 90s budget for `createSession` only; keep 15s for every other command.
- [x] **R2.T3: Make a failed smoke die on time (NFR-1, NFR-4)** - covers: NFR-1, NFR-4
  - [x] R2.T3.1: Spawn the driver `detached` and signal the whole process group on teardown.
  - [x] R2.T3.2: Cap the smoke steps at 20 minutes (Linux) and 15 minutes (macOS).
- [x] **R2.T4: Fix the client defects the packaged run exposed (FR-4, AC-5)** - covers: FR-4, AC-3, AC-5
  - [x] R2.T4.1: Parse a Today prayer row from WebDriver's separator-less text so `Fajr03:59` yields a name and a time.
  - [x] R2.T4.2: Send the empty `{}` payload WebKitWebDriver requires for `POST …/click`.
  - [x] R2.T4.3: Read the restart bookmark from the snapshot it was captured in, and guard it with a self-test-visible check.
