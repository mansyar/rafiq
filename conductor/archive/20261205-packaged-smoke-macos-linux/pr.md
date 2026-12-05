## Summary

Adds packaged-app smoke coverage for macOS and Linux alongside the existing Windows one, so
a release can no longer claim cross-platform support on unverified installs. The Windows
harness was split into shared, platform-neutral modules first (so seed/assert/artifact logic
exists once), then macOS got a launch-and-migrate proof and Linux a real WebDriver UI proof
under Xvfb. Both run on every pull request, and the tray — which no driver can reach — is
recorded as a manual checklist.

## Track

- **ID:** `20261205-packaged-smoke-macos-linux`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261205-packaged-smoke-macos-linux/spec.md`](conductor/archive/20261205-packaged-smoke-macos-linux/spec.md)
- **Plan:** [`conductor/archive/20261205-packaged-smoke-macos-linux/plan.md`](conductor/archive/20261205-packaged-smoke-macos-linux/plan.md)
- **Review:** [`conductor/archive/20261205-packaged-smoke-macos-linux/review.md`](conductor/archive/20261205-packaged-smoke-macos-linux/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shared harness extraction | Move seed/SQLite/artifact/process logic into `scripts/native/`, keep Windows behaviour | verified | `6cff04a` | `native-smoke.mjs` 1153 → 856 lines; self-tests 32 |
| 2: macOS launch proof | Build the `.app`, migrate a seeded v2 db, verify rows and a clean SIGTERM exit | verified | `752f5a9` | launch-only: Tauri 2 has no macOS WebDriver and WKWebView has no CDP |
| 3: Linux WebDriver proof | Drive the real UI through `tauri-driver` under Xvfb, log a prayer, bookmark 2:255, restart | verified | `48a6d55` | one primary fix: a `webdriver.test.mjs` fixture queued the wrong response |
| 4: CI, tray checklist, docs | Both jobs on every PR, manual tray checks, dated tech-stack note | verified | `4bde66f` | `pnpm native:smoke` now dispatches by host |
| R1: Review fixes | Close the five round-1 findings | verified | `4cb753d` | WebDriver owns the app lifecycle; SIGTERM accepted; transient-lock retry; artifacts kept on success; one `xvfb-run` wrap |
| R2: CI bring-up | Make both new jobs actually pass on the PR | verified | `8c5435c` | six rounds: apt package rename, AT-SPI bus, session budget, group teardown, WebDriver row text, `click` body, restart-bookmark wiring, validator precondition |

## Requirements

- [x] `FR-1` - One shared harness with no duplicated seed/assert/artifact logic (`scripts/native/`)
- [x] `FR-2` - Windows smoke keeps its CDP sequence, retry and assertions (CI `native-smoke` job)
- [x] `FR-3` - macOS job proves schema v4, seeded rows and exit 0 (`scripts/native-smoke-macos.mjs`; startup-log evidence falls back to migration + liveness, see deviations)
- [x] `FR-4` - Linux job proves a logged prayer and a bookmark across a restart (`scripts/native-smoke-linux.mjs`)
- [x] `FR-5` - `pnpm native:smoke` dispatches to the host entry and forwards arguments (`scripts/native-smoke-dispatch.mjs`)
- [x] `FR-6` - Every run writes `result.json`, logs, DB copies and a failure screenshot
- [x] `FR-7` - Both smokes run on every pull request and on `main`
- [x] `FR-8` - `pnpm test:native-smoke` covers gating, validation and the WebDriver client
- [x] `FR-9` - Tray checks documented as a manual per-OS checklist (`e2e/README.md`)
- [x] `FR-10` - No product surface changed: 51 IPC commands, no new dependency
- [ ] `NFR-1` - Job runtimes inside the 15/20-minute targets: Linux 4m56s is inside; macOS 16m50s is 1m50s over on a cold runner (inside its 30-minute budget) - see deviations
- [x] `NFR-2` - `tauri-driver` is a CI-only tool, never a project dependency
- [x] `NFR-3` - Every entry re-runs from an empty temp app-data dir
- [x] `NFR-4` - Failures are diagnosable from the uploaded artifacts
- [x] `NFR-5` - No secrets and no signing identity; smoke builds are unsigned local builds
- [x] `NFR-6` - `pnpm verify` and the Windows job keep passing unchanged
- [x] `NFR-7` - Scripts and evidence stay outside `src/`, so coverage is unaffected
- [x] `AC-1` - Windows job passes on the PR
- [x] `AC-2` - macOS job passes with a v4/row/exit-0 artifact
- [x] `AC-3` - Linux job passes with prayer + bookmark proven after restart
- [x] `AC-4` - Non-host entries exit 0 with `skipped (<platform> only)`; dispatcher picks the host
- [x] `AC-5` - `result.json` names the failing step; both jobs upload their evidence on every run
- [x] `AC-6` - Both new jobs appear on the PR (cannot be *required*: `main` has no branch protection)
- [x] `AC-7` - The extended self-test suite passes (79 tests)
- [x] `AC-8` - The tray checklist exists for both OSes with the four checks
- [x] `AC-9` - Diff contains no `src-tauri`/`crates`/`src` change and no lockfile change
- [x] `AC-10` - The Linux entry's fresh-directory contract is self-tested

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `pnpm verify` | pass (exit 0) | `conductor/archive/20261205-packaged-smoke-macos-linux/verification/integrated.md` |
| unit | `pnpm test:native-smoke` | pass - 79 tests | same |
| unit | `pnpm test` | pass - 552 Vitest tests (inside `pnpm verify`) | same |
| rust | `cargo test --workspace` | pass (inside `pnpm verify`) | same |
| e2e | `pnpm exec playwright test` | pass - 62 specs | same |
| packaged (CI) | `Windows native smoke` / `macOS native smoke` / `Linux native smoke` jobs | pass - 8m51s / 16m50s / 4m56s, Linux 15/15 checks | `gh pr checks 27` (run 47499277961) plus the uploaded `result.json` artifacts |

## Review

- **Verdict:** `PASS` (recorded in `review.md`)
- **Rounds:** 2 (round 1 `BLOCK` with 2 High + 3 Medium, round 2 `PASS WITH FINDINGS` with 2 Low)
- **Fixed:** all nine findings — WebDriver now owns the app lifecycle, a clean `SIGTERM` is accepted, the schema poll survives a transient lock, artifacts are kept on passing runs, one `xvfb-run` wrap, prose corrected, `cleanup.sessionDeleted` records only what was observed
- **Accepted/deferred:** the macOS/Linux flows can only be *executed* in CI; recorded per phase and in `integrated.md`
- **Post-review:** Phase R2 closed the CI-round defects before the completion commit; `review.md` records them

## Deviations and risks

- **FR-3's startup log line does not exist.** `src-tauri` logs nothing on the success path and
  this track may not change it, so the macOS entry matches a startup line when one appears and
  otherwise requires schema v4 + the seeded baseline row + settings + process liveness;
  `validateMacosResult` refuses a result that has neither. Flagged for review rather than hidden.
- **Phase 4 `Touches` amended** to add `scripts/native-smoke-dispatch.mjs` and
  `scripts/native/dispatch.test.mjs`, which the dispatcher task needs.
- **Windows packaged run could not execute locally** while a normal Rafiq instance was open
  (single-instance plugin hands the second launch's argv to the first and exits 0). The
  `windows-latest` job is the authoritative run; the local symptom and its proof are recorded
  in `integrated.md`.
- The two new jobs first execute on this PR, so `AC-1`/`AC-2`/`AC-3`/`AC-6` are read from
  `gh pr checks` rather than from a phase gate.
- **Spec amendments A1–A5** (`spec.md`) narrow how clauses are evidenced rather than dropping
  them: A1 startup-log fallback, A2 "exit code 0 or a clean `SIGTERM`", A3 uploads on every run,
  A4 the `webkitgtk-webdriver` package name on Ubuntu 24.04, A5 the AT-SPI/D-Bus requirement for
  WebKitWebDriver sessions. A2 changes the literal wording of `AC-2` and is flagged for your
  confirmation when the merge is approved.
- **NFR-1 is partial:** the macOS job takes 16m50s against a 15-minute target because a cold
  runner installs dependencies and builds the Rust app in release. The job budget (30 min) holds;
  the number is recorded rather than the target restated.

## Follow-ups

- Enable branch protection on `main` so the packaged-smoke jobs can be required checks.
- none otherwise

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

Pure verification change: no migration, no data, no feature flag. Reverting removes the two CI
jobs and the macOS/Linux entries and leaves the Windows smoke as it was before the harness split.
