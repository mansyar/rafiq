# Phase 3 Verification — Prove the Baseline, Document It, and Close the Queue

- **Track:** `20261203-dependency-baseline` — Triage the Dependabot Queue and Pin the Dependency Baseline
- **Phase:** 3 — Prove the Baseline, Document It, and Close the Queue
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-dependency-baseline`
- **Base commit:** `cbf064c1c406832c678ea70813bb5e9261e34e44`
- **Head commit:** `f9ee0697376f01648ee4e41762cf3c376ad4916b` (docs); this evidence is committed with the phase state
- **Result:** verified

## Task to commit mapping

| Task | Scope | Commit / evidence |
| --- | --- | --- |
| P3.T1 | Full final gate (`verify`, `build`, `e2e`, `audit:ci`, unsigned Tauri build, native smoke, `git diff --check`) | No production commit; output in `.conductor/evidence/dependency-baseline-2026-12-03/phase-3-final-gate.log` |
| P3.T2 | Baseline documentation in `conductor/tech-stack.md` and `CHANGELOG.md` | `f9ee0697376f01648ee4e41762cf3c376ad4916b` |
| P3.T3 | Close Dependabot #8–#14 with baseline/deferral comments | GitHub API; table below |
| P3.T4 | Version/schema/command proof | Commands below; recorded in this file |

## Final gate

Command, run once from the repository root against base `cbf064c1c406832c678ea70813bb5e9261e34e44`:

```text
pnpm verify && pnpm build && pnpm e2e && pnpm audit:ci && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke && git diff --check
```

Overall exit code: **0**. Log: `.conductor/evidence/dependency-baseline-2026-12-03/phase-3-final-gate.log`.

| Step | Exit | Totals |
| --- | --- | --- |
| `pnpm verify` | 0 | `check:versions` ok; Biome 160 files, no fixes; `tsc --noEmit` clean; Vitest 36 files / 293 tests passed; audit self-tests 25 passed; diff-coverage self-tests 21 passed; native-smoke self-tests 18 passed; `cargo fmt --all --check` + workspace Clippy `-D warnings` clean; Cargo 303 tests passed (124 app unit + 6 integration + 173 `rafiq-core`), 0 failed |
| `pnpm build` | 0 | 2445 modules; `dist/assets/index-*.js` 531.64 kB (gzip 162.15 kB); `dist/assets/index-*.css` 65.82 kB (gzip 12.22 kB); existing chunk-size warning only |
| `pnpm e2e` | 0 | 46 passed (1.7m), chromium, 1 worker, 9 specs, Vite web server on `localhost:1420` |
| `pnpm audit:ci` | 0 | Cargo audit: 0 vulnerabilities (critical 0, high 0, medium 0, low 0, none 0, unknown 0); pnpm audit: 0 vulnerabilities (all severities 0); both gates PASS |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Release build 1m 43s; MSI `src-tauri/target/release/bundle/msi/Rafiq_1.4.0_x64_en-US.msi` (10.05 MiB / 10,543,104 bytes); NSIS `src-tauri/target/release/bundle/nsis/Rafiq_1.4.0_x64-setup.exe` (7.51 MiB / 7,875,500 bytes); no `.sig` or `latest.json` produced in the bundle tree |
| `pnpm native:smoke` | 0 | 80.7 s; packaged exe `src-tauri/target/release/rafiq.exe`; seeded schema v2 (`meta`, `prayer_log`, `settings`) migrated to v3; Today UI showed `Rafiq v1.4.0` and the six prayer rows; real IPC `log_prayer` persisted `2026-12-03 fajr (qada)`; direct DB read `v3, 2 prayer_log rows`; restart read-back found the entry; `All native smoke assertions passed`; teardown killed the process tree and deleted the temp app-data dir; console/page error arrays empty |
| `git diff --check` | 0 | No whitespace errors |

### Native smoke artifact

Artifact directory: `D:\Projects\muslim-companion\.conductor\evidence\native-smoke-2026-12-02T15-39-16-591Z`

Contents: `result.json` (`ok: true`), `native-smoke.log`, `today.png`, `restart-today.png`, `seed-v2-backup.db`, `tauri-native-smoke.json`, `app.log`, `app-restart.log`.

## Version, schema, and contract proof

| Check | Command | Output / result |
| --- | --- | --- |
| Six version sources | `pnpm check:versions` | `{"package":"1.4.0","tauri":"1.4.0","app":"1.4.0","core":"1.4.0","lock":["1.4.0","1.4.0"],"ok":true}` |
| Command contract | `cargo test -p rafiq registration_list_matches_the_command_contract` | `1 passed; 0 failed` (123 filtered out) |
| Command count | `src-tauri/src/commands.rs:108` | `const EXPECTED_COMMANDS: [&str; 34]` |
| Schema version | `crates/rafiq-core/src/storage/db.rs:8` | `pub const SCHEMA_VERSION: i64 = 3;` (asserted by tests at lines 154, 237, 292) |
| Active jiff resolution | `cargo tree -i jiff@1.1.0` | `warning: nothing to print` (exit 0); `Cargo.lock` retains only the known inactive `jiff 1.1.0` metadata entry; active workspace jiff is `0.2.46` |
| Release action | `.github/workflows/release.yml:102` | `uses: tauri-apps/tauri-action@v0` |
| Artifact action | `.github/workflows/ci.yml:128,133` | `uses: actions/download-artifact@v8` |
| Tracked artifacts | `git ls-files` filtered for `*.sig`, `latest.json`, `*.db`, `*.msi`, `*setup.exe` | No matches |
| Whitespace | `git diff --check` | Exit 0 |

Adopted versions in the baseline: `i18next` 27.2.10, `wait-on` 9.5.1, `jsdom` 31.0.1 (pnpm lockfile); `rusqlite` 0.43.0 with `libsqlite3-sys` 0.40.0 (Cargo.lock); `actions/download-artifact@v8` (ci.yml). Deferred: `jiff` 0.2.46 and `tauri-apps/tauri-action@v0`.

## Dependabot closure

Every PR was verified open (`gh pr view`) immediately before closing.

| PR | Title | Prior state | Final state | Comment basis |
| --- | --- | --- | --- | --- |
| #8 | ci: bump tauri-apps/tauri-action from 0 to 1 | open | closed | Deferred; v1 release-input/asset/`latest.json` changes need a tagged release; 1.5.0 track; major ignored in Phase 2 |
| #9 | ci: bump actions/download-artifact from 7 to 8 | open | closed | Superseded; v8 adopted in `ci.yml:128,133`; gate passed |
| #10 | deps: bump jiff from 0.2.46 to 1.0.3 | open | closed | Deferred; `adhaan` 0.3.0 needs jiff 0.2; `jiff::Zoned` removed in 1.x; major ignored in Phase 2 |
| #11 | deps: bump rusqlite from 0.40.2 to 0.43.0 | open | closed | Superseded; 0.43.0 / `libsqlite3-sys` 0.40.0 adopted; gate passed |
| #12 | deps: bump wait-on from 8.0.5 to 9.5.1 | open | closed | Superseded; 9.5.1 adopted and locked; gate passed |
| #13 | deps: bump i18next from 26.7.2 to 27.2.10 | open | closed | Superseded; 27.2.10 adopted and locked; gate passed |
| #14 | deps: bump jsdom from 30.1.3 to 31.0.1 | open | closed | Superseded; 31.0.1 adopted and locked; gate passed |

After closure, `gh pr list --state open --search "author:app/dependabot"` returned `[]`.

## Documentation changes

- `CHANGELOG.md`: new `## [Unreleased]` `### Changed` block above `## [1.4.0]`, recording the adopted versions and both deferrals, plus the statement that the app stays 1.4.0, schema 3, and 34 commands. No version bump, release date, or user-facing feature claim.
- `conductor/tech-stack.md`: dated `2026-12-03` note immediately after the `2026-12-02` CI-hardening note, recording the adopted versions, the jiff and tauri-action deferrals, both Dependabot major ignores, and the unchanged version/schema/command contract.
- Both files remain LF-only (`CRLF` absent) and `git diff --check` passes.
- Commit: `f9ee0697376f01648ee4e41762cf3c376ad4916b` — `docs(conductor): record the consolidated dependency baseline` (2 files, 22 insertions).

## Deviations and notes

- The brief's consolidated baseline SHA `755c166e202cc37a822df24d59714d1a74713b38` is the Phase 2 CI-ignore commit; the dependency adoption itself is `254f8eaf227eb0e7f8794a061466a979ac554791`. The superseded-PR comments cite both so the reference is accurate.
- `pnpm audit:ci` reported **zero** Cargo advisories, including zero medium, rather than the one allowed medium `libsqlite3-sys` advisory recorded in the 2026-12-02 note. This is a clean report, not a weakened gate: the audit scripts and their fail-closed self-tests are unchanged.
- The `jiff 1.1.0` entry remains in `Cargo.lock` as inactive metadata (known from Phase 2); `cargo tree -i jiff@1.1.0` prints nothing.
- The native smoke build used the generated config under its own evidence directory and rebuilt `rafiq.exe`; no source or manifest change is involved.
- This evidence file was prepared by the subagent and committed by the primary after independent verification.

## Primary verification

Parent re-ran the phase gate independently after the subagent completed. Because the first
parent shell was capped at 180 seconds, the chain was verified in two consecutive segments
with no code changes in between:

| Segment | HEAD | Result | Log |
| --- | --- | --- | --- |
| `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci` | `cbf064c` | `VERIFY=0 BUILD=0 E2E=0 AUDIT=0` | `.conductor/evidence/phase-3-primary-gate.log` |
| `pnpm tauri build --config scripts/tauri-unsigned.json`, `pnpm native:smoke`, `git diff --check` | `f9ee069` (docs only) | `TAURI=0 NATIVE=0 DIFF=0` | `.conductor/evidence/phase-3-primary-gate-2.log` |

Independent totals: 160 Biome files; `tsc` clean; 293 Vitest tests; 25 audit tests; 21
diff-coverage tests; 18 native-smoke tests; Rust 303 tests (124 app + 6 integration + 173
core), 0 failed; 46 Playwright tests; MSI `Rafiq_1.4.0_x64_en-US.msi` 10,543,104 bytes and
NSIS `Rafiq_1.4.0_x64-setup.exe` 7,875,500 bytes, no `.sig`; native smoke artifact
`.conductor/evidence/native-smoke-2026-12-02T15-47-55-895Z` with `ok: true`, schema 2→3,
`Rafiq v1.4.0`, real IPC, persisted prayer log, restart read-back, and deleted temp data.
`git diff --check` exit 0.

Independent contract proof:

- `pnpm check:versions` → all six values `1.4.0`, `ok: true`.
- `cargo test -p rafiq registration_list_matches_the_command_contract` → 1 passed, 0 failed
  (123 filtered); `EXPECTED_COMMANDS` remains `[&str; 34]`.
- `crates/rafiq-core/src/storage/db.rs:8` remains `pub const SCHEMA_VERSION: i64 = 3;`.
- `cargo tree -i jiff@1.1.0` → `warning: nothing to print`.
- `gh pr list --state open` → 0 open PRs; every PR #8–#14 is `CLOSED` with its comment.

The only change between the two segments is `f9ee069`, which commits the two documentation
files; it contains no production, workflow, manifest, or lockfile change. After normalizing
this evidence file to one trailing newline, `git diff --check a1f19a6..HEAD` exits 0.
