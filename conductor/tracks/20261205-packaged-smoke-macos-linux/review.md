# Review — macOS and Linux Packaged Smoke (`20261205-packaged-smoke-macos-linux`)

**Reviewer:** `conductor-reviewer` subagent (read-only), two rounds
**Range:** `7edb54eb2b86d08377db0a90db27d38e09e392b0..HEAD`
**Code diff:** `git diff 7edb54e..HEAD -- . ':!conductor'` — 17 files, +3228/−336 at round 1; 17 files, +3315/−336 after the fix phases
**Final verdict:** **PASS** (round 2 returned PASS WITH FINDINGS; both Low findings were fixed before the PR)
**Fix rounds used:** 1 of 2 (`## Phase R1`), plus an in-round follow-up for the two Low findings
**Overrides:** none

## Round 1 — BLOCK

| ID | Severity | File | Finding |
| --- | --- | --- | --- |
| F1 | High | `scripts/native-smoke-linux.mjs` | The entry launched the app with `launchApp(...)` and then called `driver.createSession(BINARY_PATH)`. WebDriver launches the app itself from `tauri:options.application`, and `tauri-plugin-single-instance` forwards the second launch to the first and exits, so the session could attach to a different process — or to none. The restart path repeated the mistake. |
| F2 | High | `scripts/native-smoke-macos.mjs` | The exit check required `code === 0`, but the app installs no `SIGTERM` handler: Node reports `code: null, signal: 'SIGTERM'` for a clean shutdown, so a correct run failed. `validateMacosResult` repeated the wrong assertion. |
| F3 | Medium | `scripts/native-smoke-macos.mjs` | `pollSchemaVersion` called `readVersion` without a guard, so a single `SQLITE_BUSY` while the app migrated aborted the run. |
| F4 | Medium | `.github/workflows/ci.yml` | Both new jobs uploaded their evidence with `if: failure()`, so a passing run threw away the artifact that proves AC-2 and AC-3. |
| F5 | Medium | `scripts/native-smoke-linux.mjs`, `.github/workflows/ci.yml` | `xvfb-run` wrapped each child, so teardown signalled the wrapper shell and the real `tauri-driver` could survive. |
| P1 | prose | `verification/phase-4.md` | Claimed `native:smoke:linux` passes `--experimental-sqlite`. |
| P2 | prose | `verification/integrated.md` | NFR table rows mislabelled, NFR-5 missing. |

## Phase R1 — fixes

Commit `4cb753d fix(native): let WebDriver own the app lifecycle and harden both smokes` (9 files, +178/−66), evidence `verification/phase-R1.md`.

| Finding | Fix |
| --- | --- |
| F1 | `launchApp` deleted; `launchDriver` starts only `tauri-driver`; the first session and the restart are `createSession(BINARY_PATH)` calls, each preceded/followed by `deleteSession()`. WebDriver owns the app lifecycle. |
| F2 | `code === 0` **or** (`code === null` with exit signal `SIGTERM`), and `escalated === false`, in both the in-run check and `validateMacosResult`. `SIGKILL` escalation still fails. |
| F3 | `pollSchemaVersion` retries read failures until the deadline and throws `schema poll failed: <last error>` if the deadline passes with a pending error; a newer schema still fails fast. |
| F4 | Both uploads are `if: always()` with `if-no-files-found: ignore`. |
| F5 | `requireDisplay(env)` guard in the entry; CI runs `xvfb-run -a pnpm native:smoke:linux` once. |
| P1/P2 | `phase-4.md` marks the captured P4 block superseded; `integrated.md` NFR rows realigned to the spec. |

## Round 2 — PASS WITH FINDINGS

All five code fixes were verified by reading the current code, not the commit messages: `launchApp`/`xvfbLaunch` appear only in the Windows and macOS entries, `createSession` is the only launch path in the Linux entry, and every seed/migration/Today/Fajr/bookmark/restart assertion is still present. `pollSchemaVersion`, the two upload steps and `requireDisplay()` were re-read and match. Amendments A1–A3 were judged defensible; A2 (exit-code evidence) is the one the user should confirm, because it changes AC-2's literal wording.

| ID | Severity | File | Finding | Resolution |
| --- | --- | --- | --- | --- |
| N1 | Low | `verification/phase-4.md` | The quoted P4 diff still showed `native:smoke:linux` with `--experimental-sqlite`, while the tree has no flag. | A `> Superseded by Phase R1` note now says the block is the captured P4 diff and states the current command. |
| N2 | Low | `scripts/native-smoke-linux.mjs` | `result.cleanup.appStopped = true` was set right after `deleteSession()` without observing the process, so `result.json` claimed more than was proven. | Renamed to `cleanup.sessionDeleted`, with a comment that only the deleted session is observed. |

## Requirement coverage

| Requirement | Status | Evidence |
| --- | --- | --- |
| FR-1 | covered | shared modules in `scripts/native/` imported by all three entries; 74 self-tests |
| FR-2 | partial — pending CI | Windows entry unchanged in sequence; AC-1 is the `windows-latest` job |
| FR-3 | partial — pending CI | macOS entry + `macos.test.mjs`; AC-2 is the `macos-15-intel` job; A1/A2 apply |
| FR-4 | partial — pending CI | Linux entry + `linux.test.mjs`; AC-3 is the `ubuntu-latest` job |
| FR-5 | covered | dispatcher table plus `platformGate` in each entry |
| FR-6 | covered | `result.json`, logs, DB copies, failure screenshot; upload steps |
| FR-7 | partial — pending CI | both jobs in `ci.yml`; AC-6 needs the PR run |
| FR-8 | covered | `pnpm test:native-smoke`, 74 tests |
| FR-9 | covered | `e2e/README.md` manual tray checklist, four checks, both OSes |
| FR-10 | covered | product diff empty; `EXPECTED_COMMANDS` 51; no lockfile change |
| NFR-1 | pending CI | 30/40-minute timeouts against 15/20-minute targets |
| NFR-2 | covered | `tauri-driver` installed with `cargo install`; not a project dependency |
| NFR-3 | covered | fresh temp data dir and free port per run |
| NFR-4 | covered | per-check result plus artifact copies |
| NFR-5 | covered | unsigned local builds; no secrets |
| NFR-6 | covered | `pnpm verify` exit 0; Windows job step list untouched |
| NFR-7 | covered | scripts and evidence only; no `src/` or coverage change |

## Verification after the fixes

| Check | Result |
| --- | --- |
| `pnpm test:native-smoke` | exit 0 — 74 tests, 74 pass, 0 fail |
| `node scripts/native-smoke-linux.mjs` | exit 0 — `native-smoke: skipped (Linux only)` |
| `node scripts/native-smoke-macos.mjs` | exit 0 — `native-smoke: skipped (macOS only)` |
| `pnpm verify` | exit 0 (552 Vitest, 169 + 6 + 260 Rust, fmt/clippy, audit, diff-coverage) |
| `pnpm exec playwright test` | 62 passed |
| Product diff `src-tauri`/`crates`/`src`/lockfiles | empty |

## Accepted evidence limits

- macOS and Linux flows cannot run on this Windows host. Only their skip paths and the shared self-tests execute locally; AC-1, AC-2, AC-3 and AC-6 are proven by the CI jobs and recorded at the pr-open gate.
- `verification/phase-1.md` … `phase-R1.md` record the same limitation per phase.
- Amendments A1 (startup-log clause), A2 (exit-code clause) and A3 (upload timing) are recorded in `spec.md` and restated in the PR for the user's confirmation.

## Doc sync

`metadata.doc_sync: "none"` — no product behaviour changed; `conductor/tech-stack.md` already carries the 2026-12-05 note from Phase 4 and `conductor/product.md` has no affected claim. No `product.md` edit was made, since that needs user approval.
