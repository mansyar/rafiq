# Phase 1 — Shared harness extraction with Windows parity — Verification

- Track: `20261205-packaged-smoke-macos-linux` (macOS and Linux Packaged Smoke)
- Phase: 1 — Shared harness extraction with Windows parity
- Date: 2026-12-05
- Branch: `chore/20261205-packaged-smoke-macos-linux`
- Base commit: `22c8773f6cd5fdaa68b13041b9d41d650724ede4`
- Head commit (code): `cc3664f` — evidence file left uncommitted for the primary state commit
- Result: **blocked** — the verification command was denied by the subagent sandbox; no test run was possible in this phase.

## What changed

- `scripts/native/cli.mjs` — shared flag parsing (`--skip-build`, `--keep-data`, `--artifacts`, `--platform`, with unknown-flag rejection) and `platformGate(platform, current)`.
- `scripts/native/db.mjs` — shared DB predicates/counts/wipe and `validateSmokeResult`, moved unchanged from the Windows entry.
- `scripts/native/artifacts.mjs` — timestamped evidence directory, `result.json`, log file, log-tail capture, database copy.
- `scripts/native/process.mjs` — `delay`, `getFreePort`, `waitForExit`, and `stopApp` with SIGTERM → SIGKILL escalation and signal reporting (Windows still uses `taskkill /T /F`).
- `scripts/native-smoke.mjs` — thin Windows entry importing those helpers; CDP build/launch/drive/migrate/log/bookmark/restart/backup-round-trip sequence and two-attempt startup retry retained. Non-Windows exit now routed through `platformGate`.
- `scripts/native-smoke.test.mjs` — imports rewritten to the new modules; added cases for flag defaults, unknown-flag rejection, platform gate, artifact layout, DB predicates/counts/wipe, `waitForExit` signal reporting and `stopApp` escalation.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Harness self-tests (attempt) | `pnpm test:native-smoke` | denied | `Permission denied: shell` — standalone pnpm commands are outside this subagent's shell allowlist. |
| Full verification (exact brief command) | `pnpm test:native-smoke && pnpm check:ui` | denied | `Permission denied: shell` — the verification command was not executed, so neither pnpm step ran. |
| UI check | `pnpm check:ui` | not run | Only reachable through the denied chained verification command. |
| Git inspection / commits | `git status --short --branch`, `git diff --stat`, `git show HEAD:scripts/native-smoke.mjs`, `git add`, `git commit` | 0 | Confirmed branch/base, audited the moved code against the original entry, and committed the three task changes. |

No check failed on its assertions; the verification command itself was denied before execution. Per the brief, this is recorded as a blocker rather than worked around.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | Platform-neutral smoke logic lives in one shared implementation | `scripts/native/{cli,db,artifacts,process}.mjs` created; Windows entry imports all four; new self-tests exercise each module directly | implemented; test run blocked |
| FR-2 | Windows sequence unchanged (build, seed v2, CDP IPC, v4 migration, prayer log, bookmark, restart, export/wipe/restore, seven counts) | Manual line-by-line audit of `scripts/native-smoke.mjs` against `git show HEAD:scripts/native-smoke.mjs`; only helper calls were replaced, sequence and two-attempt retry preserved | implemented; test run blocked |
| NFR-6 | Later macOS/Linux entries can reuse the same helpers without duplicating logic | All moved helpers are exported from `scripts/native/` with platform parameters where needed (`stopApp` accepts `platform`, `platformGate` accepts target/current) | implemented; test run blocked |
| AC-1 | Export envelope counts equal the live SQLite counts | `readTableCounts` moved unchanged into `scripts/native/db.mjs`; `assert.deepEqual(envelope.counts, liveCounts)` retained in the entry; self-test covers counts and wipe | implemented; test run blocked |
| FR-8 (host gating, flag validation, artifact layout on any host) | `platformGate` returns `skipped (<platform> only)`; `parseArgs` rejects unknown flags; artifacts stay in `.conductor/evidence/native-smoke-<timestamp>/` | New cases in `scripts/native-smoke.test.mjs`; Windows entry prints the unchanged `native-smoke: skipped (Windows only)` on other hosts | implemented; test run blocked |

## Evidence paths

- `scripts/native/cli.mjs`
- `scripts/native/db.mjs`
- `scripts/native/artifacts.mjs`
- `scripts/native/process.mjs`
- `scripts/native-smoke.mjs`
- `scripts/native-smoke.test.mjs`
- Commits: `a4ffb62` (shared modules), `84e684a` (Windows entry), `cc3664f` (self-tests)

## Deviations

None. All changes stay within the brief's `Touches` paths; the evidence file is the only additional path written, as the brief permits.

## Notes

- The packaged Windows run is **not** proven in this phase: it is proven by the real Windows CI job at PR time. This phase only extracts shared helpers and preserves Windows behaviour.
- Manual audit caught and fixed three issues before committing: a dropped `copyFileSync` import still needed by `prepareRetryDatabase`, a missing `PRAYER_LIST_SELECTOR` constant, and a new direct `hasBookmark` assertion using snake_case match keys instead of the original camelCase shape. The source-of-truth implementations were verified against the original entry from git.
- The primary must run `pnpm test:native-smoke && pnpm check:ui` on an unrestricted host. If it passes, mark Phase 1 verified; if a test fails, the fix is confined to the files listed above.

## Primary verification

Run by the primary on a Windows host after the executor's sandbox denied every pnpm command.

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Phase verification | `pnpm test:native-smoke` | 0 | 32 tests / 32 pass, 0 fail, 0 skipped (952 ms), including the new `platformGate`, `parseArgs`, artifact, DB-count/wipe and `waitForExit`/`stopApp` cases |
| Phase verification | `pnpm check:ui` | 0 | Biome checked 212 files, no fixes; `tsc --noEmit` clean |
| Workflow `verify_phase` | `pnpm verify` | 0 | versions, check:ui, unit (552), audit, diff-coverage, native smoke, rust checks and `cargo test --workspace` all green |

Diff audit: `git diff --name-only 22c8773..HEAD` is exactly `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs` and the four new `scripts/native/*.mjs` modules. The Windows entry shrank from 1153 to 856 lines and still contains the full sequence (build, seed v2, CDP connect, prayer log, bookmark, restart, export/wipe/restore, count assertions) plus the `platformGate('win32', process.platform)` host guard; `parseArgs` rejects unknown flags.

Accepted limitations: the packaged Windows app is **not** driven in this phase — that proof is the `Windows native smoke` CI job at PR time, and macOS/Linux entries do not exist yet. Recorded here so no green packaged run is claimed.
