# macOS and Linux Packaged Smoke

**Track ID:** `20261205-packaged-smoke-macos-linux`
**Type:** chore
**Priority:** medium
**Depends on:** none (uses the completed backup, accessibility and command-palette work)

> **Stability note:** This specification is the source of truth for the track. Requirement IDs are stable once approved; changes require an explicit amendment section rather than renumbering.

## Overview

Today the only runtime proof of a packaged build is the Windows CDP smoke in `scripts/native-smoke.mjs` (`windows-latest`). macOS and Linux bundles are produced by the release workflow but never launched in CI, so a packaging, migration or platform-integration regression on either OS reaches users first. This track adds a packaged smoke for both, keeps tray behaviour manual and documented, and factors the platform-neutral parts of the existing harness into shared modules so three OS entries cannot drift apart.

## Problem / Motivation

- Three shipped features (backup and restore, the accessibility gate, the command palette) have never been executed inside a packaged macOS or Linux build.
- `crates/rafiq-core` migrations, `TAURI_E2E_APP_DATA_DIR` isolation, tray initialisation and WebKitGTK behaviour are all platform-sensitive; the mocked Playwright matrix cannot see any of it.
- The roadmap gates the 1.6.0 release (RM-13) on this verification existing.
- The Windows smoke mixes a CDP driver, seeding, assertions and artifact writing in one 1000-line file, so adding two platforms without factoring would triple the seed and assertion logic.

## Goals & Success Metrics

- **Goal:** every pull request produces a green macOS packaged proof and a green Linux packaged proof.
  - **Metric:** two new required-in-practice CI jobs pass on the track PR, with the packaged app actually launched.
- **Goal:** one implementation of each shared behaviour.
  - **Metric:** zero duplicated seed/assert/artifact code across the three OS entries (review-inspected; no second copy of `seedV2Database`, `readDatabaseSnapshot` or count assertions).
- **Goal:** no developer needs a Mac or a Linux box to work on this.
  - **Metric:** each entry exits 0 with `skipped (<os> only)` on a host it does not target, and `pnpm test:native-smoke` proves that on Windows.

## Scope

**In scope**

- `scripts/native/` shared modules: flag parsing, seeding, SQLite assertions, artifact writing, process control, result validation.
- Rebuilding the Windows smoke on those modules with unchanged behaviour.
- A macOS entry that builds the bundle, launches the packaged binary against a seeded schema-v2 database and proves migration, seeded-row survival and a clean exit.
- A Linux entry that runs the packaged binary under Xvfb and drives the real UI through `tauri-driver` + WebKitWebDriver: Today prayer times, log one prayer, bookmark an ayah, restart, prove both persisted.
- Host detection and a `pnpm native:smoke` dispatcher plus explicit per-OS scripts.
- Two CI jobs on `macos-15-intel` and `ubuntu-latest`, on pull requests and main pushes, with failure-only evidence bundles.
- Self-tests for the new harness code under `pnpm test:native-smoke`.
- A documented manual tray checklist for macOS and Linux.

**Out of scope**

- Automating tray icon, tray menu or OS notification behaviour (stays manual, documented).
- Code signing, notarization, Gatekeeper and AppImage distribution concerns.
- Verifying auto-update or the live recitation CDN.
- Enabling branch protection on `main` (the new jobs cannot be *required* until that exists; recorded as a documented limitation).
- Any product, IPC or database change.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Platform-neutral harness code (flag parsing, database seeding, SQLite assertions, artifact writing, process launch/wait/terminate, result validation) lives in `scripts/native/` and is imported by every OS entry; no behaviour is implemented twice. | must |
| FR-2 | The Windows entry keeps its current behaviour exactly: build the release exe, seed schema v2, drive the UI over CDP, assert migration to v4, log a prayer, write a bookmark, restart, prove persistence, then export/wipe/restore the backup and compare all seven table counts. | must |
| FR-3 | A macOS entry builds the `.app` bundle, seeds a schema-v2 database, launches `Rafiq.app/Contents/MacOS/rafiq` with `TAURI_E2E_APP_DATA_DIR` pointing at a fresh temporary directory, and asserts: the database reaches schema v4, the seeded rows survive migration, a startup log line proves the window/tray initialised, and `SIGTERM` produces exit code 0. | must |
| FR-4 | A Linux entry builds the release binary, launches it under Xvfb with `tauri-driver` and WebKitWebDriver, and asserts through the real UI and IPC: Today renders the five prayer times, one prayer is logged, one Quran bookmark is written, and after a restart both are still present. | must |
| FR-5 | Every entry detects its host: on a non-target platform it exits 0 printing `skipped (<platform> only)`. `pnpm native:smoke` dispatches to the host entry, and `native:smoke:windows`, `native:smoke:macos`, `native:smoke:linux` exist as explicit commands. | must |
| FR-6 | Each entry writes `result.json` (per-check pass/fail with the failing step named), the app log, and copies of the seeded and final database into `.conductor/evidence/native-smoke-<platform>-<timestamp>/`; the Linux entry adds a screenshot on failure. Nothing from that directory is committed. | must |
| FR-7 | CI runs `native-smoke-macos` on `macos-15-intel` and `native-smoke-linux` on `ubuntu-latest` on pull requests and main pushes, installing the Linux Tauri dependencies, `webkit2gtk-driver` and `xvfb`, and uploading the evidence bundle for 7 days when a job fails. | must |
| FR-8 | `pnpm test:native-smoke` covers the new harness code (host gating, flag validation, artifact layout, macOS/Linux result validation) on any host, without launching an app. | must |
| FR-9 | `e2e/README.md` and the release notes template carry a manual tray checklist for macOS and Linux: tray icon present, menu labels correct, countdown text stays fresh, quit exits cleanly. | should |
| FR-10 | No product code changes: no new IPC command (the contract stays at 51), no new runtime dependency, no change to `src-tauri` behaviour. | must |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | macOS job completes in ≤15 minutes and the Linux job in ≤20 minutes on stock GitHub runners, including the Tauri build. |
| NFR-2 | `tauri-driver` is installed as a CI tool (cargo) and is not added to `package.json` or `Cargo.toml` as a project dependency. |
| NFR-3 | Every run uses a fresh temporary app-data directory and a free port; no run depends on the state left by an earlier one, and no check relies on a fixed sleep longer than the polling loop it replaces. |
| NFR-4 | A failing check names the step and leaves enough evidence (log tail, DB copy, screenshot) to diagnose it from the artifact alone. |
| NFR-5 | No secrets are required and no signing identity is used; smoke builds are unsigned local builds. |
| NFR-6 | `pnpm verify` and the existing Windows job keep passing unchanged; the new work does not weaken any gate or skip any existing assertion. |
| NFR-7 | Scripts and evidence stay out of the shipped bundle and outside `src/`, so app coverage and the diff-coverage gate are unaffected. |

## Acceptance Criteria

| ID | Criterion | Verifies |
|---|---|---|
| AC-1 | The `windows-latest` native smoke job passes on the track PR with the rebuilt script. | FR-2, NFR-6 |
| AC-2 | The `macos-15-intel` job passes, and its artifact proves schema v4, seeded rows and exit code 0. | FR-3 |
| AC-3 | The `ubuntu-latest` job passes, and its artifact proves the prayer row and bookmark survived the restart. | FR-4 |
| AC-4 | Running a non-host entry exits 0 with the `skipped (<platform> only)` message, and `pnpm native:smoke` selects the host entry; both covered by a self-test. | FR-5 |
| AC-5 | A failing check produces `result.json` naming the step plus the log and database copies, asserted by a self-test and by the CI upload configuration. | FR-6, NFR-4 |
| AC-6 | Both new jobs appear on the pull request and pass; the spec records that they cannot be marked *required* while `main` has no branch protection. | FR-7 |
| AC-7 | `pnpm test:native-smoke` passes and its new cases fail if host gating or result validation regresses. | FR-8 |
| AC-8 | The tray checklist exists for both OSes and lists the four checks. | FR-9 |
| AC-9 | The track diff contains no `src-tauri` IPC change: `EXPECTED_COMMANDS` still lists 51, and no dependency was added to `package.json` or `Cargo.toml`. | FR-10, NFR-2 |
| AC-10 | The Linux entry re-runs cleanly from an empty temp dir, proven by the job's second invocation in the same run (build once, two launches) or by the self-test exercising the fresh-directory contract. | NFR-3 |

## Edge Cases

- macOS runners have no interactive desktop session for the *user*, but the app can still start under the runner account; if a launch fails for that reason the entry must log the cause and fail loudly rather than skip.
- `SIGTERM` may be ignored while the webview is loading; the entry escalates to `SIGKILL` after a timeout and reports which signal ended the process.
- Linux CI has no display: everything runs under `xvfb-run`, and `webkit2gtk-driver` must be installed explicitly.
- A seeded database at a version newer than `SCHEMA_VERSION` must fail the migration path, not be silently accepted.
- GitHub runner capacity or apt mirror failures are infrastructure, not product failures: the job must surface the failing command rather than retry indefinitely.
- The Windows CDP path must not change behaviour when the shared modules are introduced, including its two-attempt startup retry.

## Dependencies

- **Tracks:** none. Uses completed `20261203-backup-restore` (backup tables), `20261204-accessibility-audit` (untouched), `20261205-command-palette` (untouched).
- **External:** GitHub-hosted `macos-15-intel` and `ubuntu-latest` runners; `tauri-driver` and `webkit2gtk-driver`; `xvfb`.

## Open Questions & Assumptions

- **Assumption:** Tauri 2 still has no WebDriver support on macOS, which is why the macOS proof is launch-based rather than UI-driven. If that changes, the macOS entry can adopt the Linux approach without changing the other requirements.
- **Assumption:** macOS runners permit launching a GUI app binary from a shell step in the runner user session.
- **Open:** the release notes template mentioned by FR-9 must be located during planning; if no template exists, the checklist goes into `e2e/README.md` and the release workflow's notes step only.

## References

- `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`, `scripts/seed-v2-db.mjs`
- `e2e/helpers/tauri-driver.ts`, `e2e/README.md`
- `.github/workflows/ci.yml` (`native-smoke` job), `.github/workflows/release.yml`
- `conductor/workflow.md` (verification layers, `manual_exceptions`)
- `conductor/roadmap.md` RM-12, RM-13

## Amendments

Recorded during implementation and review. No requirement was renumbered; each amendment narrows how an already-agreed clause is *evidenced*, and none weakens a check that the original wording made possible.

| ID | Date | Requirement | Amendment | Why |
| --- | --- | --- | --- | --- |
| A1 | 2026-12-05 | FR-3 (startup log line) | The macOS entry matches a startup line when the bundle prints one, and otherwise records equivalent evidence that the window/tray initialised: schema v4, the seeded baseline row, the seeded settings row and a live process. `validateMacosResult` refuses a result that has neither. | `src-tauri` logs nothing on the success path (only `eprintln!` in scheduler error branches) and FR-10 forbids adding logging. `lib.rs` runs `init_db` → `spawn_scheduler` → `tray::init` in `setup` and returns `Err` on failure, so a live, migrated process cannot have failed tray init. |
| A2 | 2026-12-05 | FR-3, AC-2 (exit code 0) | A clean shutdown is `code === 0` **or** (`code === null` with exit signal `SIGTERM`). Escalation to `SIGKILL` still fails the check. | The app installs no `SIGTERM` handler; adding one is a `src-tauri` change, which FR-10 forbids. Node therefore reports the signal, not a code. |
| A3 | 2026-12-05 | FR-7 (upload on failure) | Both new jobs upload their evidence bundle on every run (`if: always()`), not only on failure. | A passing run's artifact is the only proof available for AC-2 and AC-3. |
| A4 | 2026-12-05 | FR-7 (WebDriver install) | The Linux job installs `webkitgtk-webdriver`, which provides the `WebKitWebDriver` binary on the current `ubuntu-latest` image; `webkit2gtk-driver` no longer has an installation candidate there. | The runner moved to Ubuntu 24.04, where WebKitGTK 2.44 renamed that binary package. The requirement is that the WebDriver binary is available, not the Debian package name. |
| A5 | 2026-12-05 | FR-7 (packages), NFR-1 (budgets) | The Linux job also installs `at-spi2-core` and `dbus-x11` and runs the smoke inside `dbus-run-session`, because WebKitWebDriver attaches to the app through the AT-SPI accessibility bus. NFR-1 is enforced by step timeouts (Linux smoke 20 min, macOS smoke 15 min) rather than only by the job budget. | Round 2 of the CI fix, run 47491239829: `create session failed (unknown error): The operation was aborted due to timeout`, with `AT-SPI: Error retrieving accessibility bus address` in the app log. |

A4 was recorded after the first PR run (job 145581412499). A1–A4 are surfaced for the user's confirmation when the merge is approved; the review record and the pull request both restate them.
