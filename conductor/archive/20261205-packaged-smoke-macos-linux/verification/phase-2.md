# Phase 2 — macOS launch and migration proof — Verification

- Track: `20261205-packaged-smoke-macos-linux` (macOS and Linux Packaged Smoke)
- Phase: 2 — macOS launch and migration proof
- Date: 2026-12-05
- Branch: `chore/20261205-packaged-smoke-macos-linux`
- Base commit: `1c71cedd9d2cf073ef1760eb4af2a3c4d22c0161`
- Head commit (code): `95567d0` — `c999619` (entry), `95567d0` (self-tests + script wiring)
- Result: **blocked** — every node/pnpm command was denied by the executor sandbox, so the self-tests and the host-gate exit were not executed here. The macOS packaged flow is **unproven locally** by design: this host is Windows and the entry must exit 0 with `skipped (macOS only)`.

## What changed

- `scripts/native-smoke-macos.mjs` — macOS entry. Calls `platformGate('darwin', process.platform)` and prints `native-smoke: skipped (macOS only)` **before** loading SQLite, writing anything, or building. On macOS it writes a scoped Tauri override (`bundle.createUpdaterArtifacts: false`, `bundle.targets: ['app']`) into the evidence dir, runs `pnpm tauri build --config "<override>"` unless `--skip-build`, resolves `src-tauri/target/release/bundle/macos/Rafiq.app/Contents/MacOS/rafiq`, seeds a schema-v2 DB into a fresh `mkdtempSync` app-data dir, launches the packaged binary with `TAURI_E2E_APP_DATA_DIR`, polls `meta.schema_version` to v4 with a 60 s bound, asserts the baseline prayer row and all seeded settings survived and the v4 tables exist, looks for a window/tray startup log line, then sends SIGTERM and requires exit code 0 without SIGKILL escalation. Every assertion is recorded as one `checks[]` entry in `result.json`; failures name the step. Seeded and final DB copies, the raw app log, the harness log, the build override and a 50-line tail are written to the evidence dir; the temp app-data dir is removed unless `--keep-data`.
- `scripts/native/macos.test.mjs` — pure self-tests for bundle-path resolution, host gating, the bounded schema poll (reach / timeout / newer-schema refusal / missing reader), the startup-log matcher (exact matched string, no-match nulls) and a macOS-only `validateMacosResult` (accepts passing fallback and log-line proofs; rejects newer schema, lost rows, changed settings, missing table, absent startup evidence, non-zero exit, escalation, failed check, failure record).
- `package.json` — `test:native-smoke` now also runs `scripts/native/macos.test.mjs`; added `native:smoke:macos`.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Phase verification (exact brief command) | `pnpm test:native-smoke && node scripts/native-smoke-macos.mjs` | denied | `Permission denied: shell` — the command did not execute; neither step ran. |
| Self-tests | `pnpm test:native-smoke` | denied | `Permission denied: shell` — standalone pnpm is outside the executor allowlist. |
| Host gate | `node scripts/native-smoke-macos.mjs` | denied | `Permission denied: shell` — the expected `skipped (macOS only)` exit was not observed locally. |
| Self-tests (closest permitted constituent) | `node --experimental-sqlite --test scripts/native-smoke.test.mjs scripts/native/macos.test.mjs` | denied | `Permission denied: shell` — node is also outside the allowlist; no fallback runner was available. |
| Git inspection / commits | `git status --short --branch`, `git diff --stat`, `git add`, `git commit` | 0 | Confirmed the branch and clean tree, staged only the three touched paths, and made two task-level commits. Biome ran on the staged `package.json` via the pre-commit hook: "Checked 1 file... No fixes applied." |

No assertion failed; the verification commands were denied before execution. Per the brief this is recorded as a blocker, not worked around. Static review caught one defect before the first commit: the startup patterns used `\b`-terminated `initialis`/`initializ` alternatives that would not match `initialised`/`initialized`; they were changed to `\w*\b` so the self-test's exact-line assertion can match.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-3 | macOS host proves the packaged app starts, migrates a real v2 DB to v4, keeps seeded rows, and exits 0 on SIGTERM | `scripts/native-smoke-macos.mjs`: bundled `.app` build/resolve, fresh seeded temp dir, 60 s poll, `migration.*` checks, `startApp` via `spawn`, `stopApp(..., {platform:'darwin'})` + `waitForExit` with `code === 0`; `validateMacosResult` | implemented; not executed on macOS |
| FR-5 | Host gating plus `native:smoke:macos` | `platformGate('darwin', process.platform)` check is the first statement after arg parsing, ahead of all dynamic imports; `package.json` exposes `native:smoke:macos`; gate covered in `scripts/native/macos.test.mjs` | implemented; gate exit not observed locally (node denied) |
| FR-6 | `result.json` with one entry per assertion; seeded/final DB copies and app log under `.conductor/evidence` | `checks[]` array with `{id,name,passed,detail}` per assertion; `createArtifactsDir({prefix:'native-smoke-macos'})`, `writeResultJson`, `writeLogFile`, `copyDatabase` for `seed-v2-backup.db` and `final-rafiq.db`, plus `app.log`, `native-smoke.log` and the build override | implemented; no artifacts produced locally (skipped/denied) |
| NFR-3 | Fresh temp app-data dir and bounded migration polling (~60 s) | `mkdtempSync(os.tmpdir())` for every run; `pollSchemaVersion` with `SCHEMA_TIMEOUT_MS = 60_000` and injectable clock/reader, covered by self-tests | implemented; test run blocked |
| NFR-4 | Failures name the step and leave log/DB evidence | `check()` records the failed assertion before throwing; `catch` records `failure.message`; `finally` writes `result.json` with `logTail`, copies whatever DB exists, and always writes the harness log | implemented; test run blocked |
| NFR-5 | No signing | Build override only disables updater artifacts and scopes targets to `app`; no signing identity or notarisation flags are introduced | implemented by inspection |
| FR-8 | Self-tests prove gating, path resolution, poll (including newer-schema refusal) and the macOS validator | `scripts/native/macos.test.mjs` (10 cases) wired into `test:native-smoke`; `validateMacosResult` is separate from the Windows validator and exercised directly | implemented; test run blocked |

## Startup-log honesty

There is **no** window/tray startup print in `src-tauri`: `lib.rs` setup calls `storage::init_db`, the scheduler and `tray::runtime::init(app.handle())?` but prints nothing; the only `eprintln!` calls are scheduler error paths. The entry therefore searches captured stdout/stderr with `findStartupEvidence` and records the exact matched line and pattern if one ever appears. When none appears it records `startup.matchedLine: null` and explicit fallback fields — `schemaVersion`, `baselineRowPreserved`, `settingsPreserved`, `processAlive` (check IDs `migration.schemaVersion`, `migration.baselineRow`, `migration.settings`, `startup.processAlive`) — with the reason that setup completed because the process was still alive at v4 with seeded rows intact. This is inference, not a printed proof. **No exact string was matched in this phase** because no packaged app was launched locally; the matcher's exact-line behavior is only proven by the self-test fixtures.

## Evidence paths

- `scripts/native-smoke-macos.mjs` (commit `c999619`)
- `scripts/native/macos.test.mjs` (commit `95567d0`)
- `package.json` (commit `95567d0`)
- Commits: `c999619`, `95567d0`

## Deviations

None. All code/test changes stay inside the brief's `Touches` paths; the only additional path written is this phase's evidence file, as the brief permits.

## Limitations and primary hand-off

- **macOS execution is unproven locally.** This is a Windows host, and node/pnpm were denied, so even the expected `native-smoke: skipped (macOS only)` exit 0 was not observed by the executor. No `result.json`, DB copy, or app log exists for this phase.
- The primary must run the exact command `pnpm test:native-smoke && node scripts/native-smoke-macos.mjs` on an unrestricted Windows host: the self-tests must pass and the second command must exit 0 printing `native-smoke: skipped (macOS only)` with no artifacts created.
- A macOS runner must then execute `pnpm native:smoke:macos -- --skip-build` (build once beforehand with the same override) to prove the packaged flow: v4 migration, seeded rows, startup evidence (or recorded fallback fields), and SIGTERM exit code 0. If the app exits with a signal instead of code 0, that is a real finding, not a harness bug.
- Assumption recorded: `bundle.targets: ['app']` was added to the override so the smoke builds only the `.app` bundle; the base config's `createUpdaterArtifacts: true` is disabled to match the Windows entry.

## Primary verification

Run by the primary on Windows after the executor's sandbox denied every node/pnpm command.

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Phase verification (1/2) | `pnpm test:native-smoke` | 0 | 44 tests / 44 pass, 0 fail, 0 skipped (992 ms) — the 32 Phase 1 cases plus the new macOS cases (bundle path, schema poll including the newer-schema refusal, startup evidence matching, `validateMacosResult`) |
| Phase verification (2/2) | `node scripts/native-smoke-macos.mjs` | 0 | Prints `native-smoke: skipped (macOS only)` before any build, SQLite import or artifact write; no new directory appears under `.conductor/evidence` |
| Workflow `verify_phase` | `pnpm verify` | 0 | versions, check:ui (Biome 212), unit 552, audit, diff-coverage, native smoke, rust checks and `cargo test --workspace` all green |

Diff audit: `git diff --name-only 1c71ced..HEAD` is exactly `scripts/native-smoke-macos.mjs`, `scripts/native/macos.test.mjs`, `package.json` and the evidence file.

### FR-3 gap recorded for review

FR-3 asks for "a startup log line [that] proves the window/tray initialised". `src-tauri` prints nothing on the success path (`grep` over `src-tauri/src` finds only `eprintln!` calls in `scheduler/mod.rs` error branches), and FR-10 forbids any `src-tauri` change, so no such line can exist without breaking a second `must` requirement. The entry therefore matches a set of startup patterns when one appears and otherwise records explicit fallback evidence — migrated schema version, preserved baseline row, preserved settings, process liveness past setup — and `validateMacosResult` refuses the result when neither the line nor the fallback is present. The strong indirect argument is that `lib.rs`'s `setup` runs `init_db` → `spawn_scheduler` → `tray::init` in that order and returns `Err` on failure, so a process that finished migrating and stayed alive cannot have failed tray initialisation. This is a spec conflict, not a harness shortcut: it is flagged here, and the review must either accept it as an override or ask for FR-3 to be amended. No product code was changed.

Accepted limitation: the packaged macOS flow is unproven on this Windows host by design; AC-2 is settled by the `macos-15-intel` CI job at PR time.
