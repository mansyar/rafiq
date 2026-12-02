# Phase 4 — Windows Native IPC and Migration Smoke

- Track: 20261202-ci-hardening — Harden CI, Security Gates, and Native Smoke
- Phase: 4 — Windows Native IPC and Migration Smoke
- Date: 2026-12-02
- Branch: `chore/20261202-ci-hardening`
- Base: `3ca31b5cba81d35e993d7288bc859ec165fc158c`
- Head: `ccd3b2f` (gate run); this evidence file is intentionally uncommitted
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Self-tests | `pnpm test:native-smoke` | 0 | 13/13 pass (`node --experimental-sqlite --test`) |
| Full gate | `pnpm verify` | 0 | Versions 1.3.0, Biome + `tsc` clean, Vitest 36 files / 293 tests, audit 20/20, diff-coverage 19/19, native-smoke 13/13, clippy `-D warnings`, Rust 173 + 6 + 124 tests |
| Native smoke (clean) | `pnpm native:smoke` | 0 | Release build 1m03s, then seed → migrate → Today → IPC → log → restart in ~75s |
| Negative control | `pnpm native:smoke` with the persisted insert suppressed | 1 | `FAILED: get_prayer_log must return the newly logged entry` |
| Restored | `pnpm native:smoke` (regression reverted, rebuilt) | 0 | `All native smoke assertions passed` |
| Workflow parse | `python -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml', encoding='utf-8')); print('yaml-ok')"` | 0 | `yaml-ok` |
| Whitespace | `git diff --check` | 0 | clean |

Logs: `.conductor/evidence/verify-phase-4.log`,
`.conductor/evidence/native-smoke-negative-control.log`,
`.conductor/evidence/native-smoke-restored.log`.

## Seed and migration proof

The seed is written with Node's built-in `node:sqlite` from
`scripts/fixtures/schema-v2.sql` (v2 DDL copied from tag `v1.2.0`: `meta`,
`settings`, `prayer_log`, no `recitation`).

Before launch (`result.json` → `seed`):

```json
{
  "schemaVersion": 2,
  "tables": ["meta", "prayer_log", "settings"],
  "baselineRow": { "logDate": "2026-07-01", "prayer": "fajr" },
  "rows": [
    { "log_date": "2026-07-01", "prayer": "fajr", "logged_at": "2026-07-01T05:12:00Z", "status": "on_time" }
  ]
}
```

Seeded settings: `onboarding_complete=true`, `locale=en`,
`prayer_location={"city_id":"melbourne-au-119","latitude":null,"longitude":null}`.

After the packaged app started and migrated:

```json
{
  "schemaVersion": 3,
  "tables": ["meta", "prayer_log", "recitation", "settings"],
  "rows": [
    { "log_date": "2026-07-01", "prayer": "fajr", "logged_at": "2026-07-01T05:12:00Z", "status": "on_time" },
    { "log_date": "2026-12-02", "prayer": "fajr", "logged_at": "2026-12-02T08:07:09.738Z", "status": "qada" }
  ]
}
```

The baseline row survived the migration and the new row was written by the real
`log_prayer` command. The seed never contains `recitation`; the table appears
only after migration.

## Today UI (packaged WebView2)

`result.json` → `firstRun.ui`:

- Sidebar version: `Rafiq v1.3.0`
- Rows: `Fajr 04:00`, `Sunrise 05:51`, `Dhuhr 13:10`, `Asr 17:03`,
  `Maghrib 20:27`, `Isha 22:11`, each with an ISO `dateTime`
- Timezone line: `Timezone: Australia/Melbourne` (location-local presentation,
  not UTC and not the device zone)
- Console errors: none; page errors: none

Screenshots (final passing run, `.conductor/evidence/native-smoke-2026-12-02T08-05-53-625Z/`):

- `today.png` — first launch after migration: `Rafiq v1.3.0`, Today sidebar
  item, all six rows, `Timezone: Australia/Melbourne`, `Australia/Melbourne •
  2026-12-02`
- `restart-today.png` — same UI after restart against the same data dir

## Real IPC (no mocks)

Invoked through the packaged app's own bridge
(`window.__TAURI__.core.invoke`, falling back to
`window.__TAURI_INTERNALS__.invoke`).

`get_resolved_location`:

```json
{
  "city": { "id": "melbourne-au-119", "name": "Melbourne", "country": "Australia", "country_code": "AU", "timezone": "Australia/Melbourne" },
  "latitude": -37.8136,
  "longitude": 144.9631,
  "timezone": "Australia/Melbourne",
  "timezone_source": "city"
}
```

`db_status` (computed location-local date `2026-12-02`):

```json
{ "path": "<temp>/rafiq.db", "version": 3 }
```

`get_prayer_times(date=2026-12-02)` — five prayer timestamps plus sunrise:

```json
{
  "fajr": "2026-12-01T17:00:00Z",
  "sunrise": "2026-12-01T18:51:00Z",
  "dhuhr": "2026-12-02T02:10:00Z",
  "asr": "2026-12-02T06:03:00Z",
  "maghrib": "2026-12-02T09:27:00Z",
  "isha": "2026-12-02T11:11:00Z"
}
```

`log_prayer(prayer=fajr, log_date=2026-12-02, logged_at=<real now>)`:

```json
{ "log_date": "2026-12-02", "prayer": "fajr", "logged_at": "2026-12-02T08:07:09.738Z", "status": "qada" }
```

`get_prayer_log(from=2026-07-01, to=2026-12-02)` returned both the seeded
baseline and the new entry.

## Restart proof

The app process tree was killed, the same exe relaunched with the same
`TAURI_E2E_APP_DATA_DIR`, CDP reattached to a new port, and `get_prayer_log`
returned both rows again; `db_status` still reported `version: 3`.

## Negative control (P4.T5)

Temporary change in `src-tauri/src/commands/log.rs::log_prayer_impl` (never
committed): the `PrayerLogRepo::insert(...)` call was replaced by
`let _ = PrayerLogRepo::new(conn);` so the command still returned success but
persisted nothing. Rebuilt and ran `pnpm native:smoke`:

- exit **1**
- `FAILED: get_prayer_log must return the newly logged entry`
- artifacts: `.conductor/evidence/native-smoke-2026-12-02T08-04-13-019Z/`,
  `result.json` → `"ok": false`, `failure.message` as above
- cleanup still ran: `{ "killed": true, "dataDirDeleted": true }`

The insert was restored exactly, `git diff -- src-tauri/src/commands/log.rs` is
empty at Head, the app was rebuilt, and `pnpm native:smoke` passed again
(`.conductor/evidence/native-smoke-2026-12-02T08-05-53-625Z/result.json`,
`"ok": true`).

## Cleanup proof

`result.json` → `"cleanup": { "killed": true, "dataDirDeleted": true }` on both
the clean and the failing run. No `rafiq-native-smoke-*` directories remain in
`%TEMP%`; no app data was written inside the repository (the data dir and the
WebView2 profile live in the temp dir).

## CI job

`native-smoke` in `.github/workflows/ci.yml`: `windows-latest`,
`timeout-minutes: 30`, inherited `contents: read`, pnpm/Node 24 with pnpm cache,
Rust stable with the same `Swatinem/rust-cache@v2` settings as the rust job
(`cache-targets: "false"`), `pnpm install --frozen-lockfile`,
`pnpm test:native-smoke`, `pnpm native:smoke`, then
`actions/upload-artifact@v7` with `if: always()`, path
`.conductor/evidence/native-smoke-*`, retention 7.

Boundary: tray close-to-tray / notification-area behaviour is **not** automated —
it needs a real notification-area interaction on a desktop session, so it stays a
manual check (stated in the job comment).

## Tasks

| ID | Task | Status | Evidence |
| --- | --- | --- | --- |
| P4.T1 | Build the schema-v2 fixture and seeding helper | done | `scripts/fixtures/schema-v2.sql`, `scripts/seed-v2-db.mjs`; seed snapshot v2 with no `recitation` |
| P4.T2 | Implement the native smoke harness | done | `--no-bundle` build, temp `TAURI_E2E_APP_DATA_DIR`, CDP, migration v2→v3, Today rows, real IPC |
| P4.T3 | Prove prayer-log persistence across restart | done | restart `get_prayer_log` returned the entry; `db_status` still 3 |
| P4.T4 | Add the Windows native CI job | done | `native-smoke` job, 30-minute timeout, always-uploaded artifacts, tray boundary comment |
| P4.T5 | Prove the seeded persistence regression fails | done | insert suppressed → exit 1 at `get_prayer_log`; reverted, rebuilt, exit 0 |

## Acceptance criteria

| ID | Criterion (phase scope) | Evidence | Status |
| --- | --- | --- | --- |
| AC-6 | Seeded v2 migrates to v3, city resolves, prayer times render through real IPC, log entry writes, restart reads it back | `result.json` seed/migration/IPC/restart sections; `today.png`, `restart-today.png` | passed |
| AC-7 | A seeded persistence regression fails the smoke; removing it restores a pass | negative-control run exit 1, restored run exit 0 | passed |
| AC-8 | New job parses and is bounded | PyYAML `yaml-ok`; `windows-latest`, `timeout-minutes: 30`, artifact upload `if: always()` | passed |
| FR-8 | Real packaged-app Windows smoke, no mocks | exe launched from `src-tauri/target/release/rafiq.exe`, CDP-driven WebView2, real Tauri commands | passed |
| FR-11 | Negative-control evidence recorded | policy differs (persisted insert suppressed); failure and restored pass both logged | passed |
| NFR-4 | Windows-only, unsigned config, cleans up, no repo data | non-Windows early `skipped (Windows only)`; `scripts/tauri-unsigned.json`; `cleanup` all true; temp dirs deleted | passed |
| NFR-8 | Native smoke under 20 minutes | local run 75s after a 1m03s build; CI timeout 30 min | passed |
| NFR-9 | No new runtime dependency | `node:sqlite` + Playwright only (both existing/dev); no manifest dependency added | passed |

## Files changed

- `scripts/fixtures/schema-v2.sql` (new)
- `scripts/seed-v2-db.mjs` (new)
- `scripts/native-smoke.mjs` (new)
- `scripts/native-smoke.test.mjs` (new)
- `package.json` (`native:smoke`, `test:native-smoke`, `verify` chain)
- `.github/workflows/ci.yml` (`native-smoke` job)
- `conductor/tracks/20261202-ci-hardening/verification/phase-4.md` (this file,
  uncommitted)

Commits: `f051925` fixture + seeder, `af018f6` smoke + self-tests + scripts,
`ccd3b2f` CI job. The transient `log.rs` regression was never committed.

## Primary verification

Independent primary run on 2026-12-02 at phase head `ccd3b2f`:

- `pnpm verify` exited 0. It covered versions 1.3.0, Biome/tsc, Vitest
  36 files / 293 tests, audit 20/20, diff-coverage 19/19, native-smoke 13/13,
  Clippy `-D warnings`, and Rust 173 core + 6 integration + 124 app tests.
- `node --experimental-sqlite scripts/native-smoke.mjs --skip-build` exited 0.
  It launched the real packaged `rafiq.exe`, migrated a freshly seeded v2
  database to v3, rendered `Rafiq v1.3.0` with all six prayer rows and
  `Australia/Melbourne`, wrote `2026-12-02 fajr (qada)` through real IPC,
  restarted, and read both the baseline and new rows back. Result:
  `ok=true`, no console or page errors, `killed=true`,
  `dataDirDeleted=true`.
- Independent result artifacts:
  `.conductor/evidence/native-smoke-2026-12-02T08-09-56-524Z/result.json`
  and `today.png` / `restart-today.png`; log
  `.conductor/evidence/phase-4-primary.log`.
- The negative-control result was re-read directly:
  `.conductor/evidence/native-smoke-2026-12-02T08-04-13-019Z/result.json`
  has `ok=false`, failure `get_prayer_log must return the newly logged entry`,
  and successful cleanup.
- `git diff 3ca31b5..HEAD -- src-tauri/src/commands/log.rs` is empty.
- `python -c "import yaml; yaml.safe_load(...)"` printed `yaml-ok`;
  `git diff --check` exited 0; no `rafiq` process remained after the run.

One invocation note: `pnpm native:smoke -- --skip-build` forwards a literal
`--`, so the supported direct form is
`node --experimental-sqlite scripts/native-smoke.mjs --skip-build`. This is a CLI
argument-forwarding nuance, not an app or gate defect.
