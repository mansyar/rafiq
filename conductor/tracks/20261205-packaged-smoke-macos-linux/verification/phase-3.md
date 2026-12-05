# Phase 3 — Linux WebDriver packaged smoke — Verification

- Track: `20261205-packaged-smoke-macos-linux` (macOS and Linux Packaged Smoke)
- Phase: 3 — Linux WebDriver packaged smoke
- Date: 2026-12-05
- Branch: `chore/20261205-packaged-smoke-macos-linux`
- Base commit: `6a699d8a78ea89cd400bc3a8ad9d5ac3c33b7f04`
- Head commit (code): `768081f` — `6c017b0` (WebDriver client + tests), `8ffe8ad` (Linux entry), `768081f` (Linux self-tests + script wiring)
- Result: **blocked** — every node/pnpm command was denied by the executor sandbox, so the new self-tests and the plain-`node` host-gate exit were not executed here. The real Linux flow is **unproven locally** by design: this host is Windows and the entry must exit 0 with `skipped (Linux only)`.

## What changed

- `scripts/native/webdriver.mjs` — minimal W3C WebDriver client for `tauri-driver` over global `fetch`. Pure builders `buildDriverUrl`, `buildSessionPayload` (capabilities `tauri:options.application` + `browserName: 'wry'`), `buildFindPayload`, `elementIdFrom` (W3C and legacy element keys) and `mapWebDriverError` are exported for tests. `createWebDriverClient` implements create/delete session, `findElement`/`findElements`, click, send keys, get text, get attribute and screenshot; `no such element` becomes `null`/`[]`, transient failures (network errors, 5xx, `stale element reference`, `no such window`, `timeout`, `unknown error`) get a bounded two-retry budget, and every failed command raises a `WebDriverError` whose name/message identify the command and W3C error code.
- `scripts/native-smoke-linux.mjs` — Linux entry. Its only `scripts/native/*` static imports are `cli.mjs` and `process.mjs`; `platformGate('linux', process.platform)` prints `native-smoke: skipped (Linux only)` and returns **before** any dynamic import, so plain `node` works with no `--experimental-sqlite`. On Linux it dynamic-imports artifacts, seed-v2-db, db and webdriver modules; honours `TAURI_DRIVER_PATH` / `TAURI_DRIVER_PORT`; builds with `pnpm tauri build --no-bundle` unless `--skip-build`; seeds `scripts/seed-v2-db.mjs` into a fresh `mkdtempSync` app-data dir; starts `tauri-driver` and the packaged binary under `xvfb-run -a` (or the caller's existing `DISPLAY`) with `TAURI_E2E_APP_DATA_DIR`; polls the SQLite schema to v4; reads Today through the real WebView (`Fajr`, `Dhuhr`, `Asr`, `Maghrib`, `Isha`); logs Fajr through an enabled weekly-grid cell on a past day; opens `/quran` → Al-Baqara and bookmarks 2:255; deletes the session and stops the app with the shared `stopApp`/`waitForExit`; relaunches the **same** data dir and re-asserts the prayer and bookmark in the UI and in SQLite. All SQLite assertions are source of truth (`hasPrayerRow`, `hasBookmark` with the UI's null/empty note, plus a Linux-specific result validator).
- `scripts/native/webdriver.test.mjs` — 14 self-tests: pure URL/payload/error mapping, session payload, element key parsing, all six command endpoints, missing session id, no-such-element semantics, retry exhaustion and named errors, with a stubbed `fetch` and injected sleep.
- `scripts/native/linux.test.mjs` — 11 self-tests: fresh-directory contract (AC-10), driver path/port overrides, Xvfb wrapping, grid aria-label parsing, bookmark row matching, and `validateLinuxResult` (passing fixture plus targeted failures for missing checks, failed run, wrong schema, lost UI/DB rows, changed bookmark label, non-logged grid status and bad seed preconditions).
- `package.json` — `test:native-smoke` now also runs `scripts/native/webdriver.test.mjs` and `scripts/native/linux.test.mjs`; added `native:smoke:linux` (plain `node`, deliberately no `--experimental-sqlite`). The Windows/macOS scripts are unchanged.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Phase verification (exact brief command) | `pnpm test:native-smoke && node scripts/native-smoke-linux.mjs` | denied | `Permission denied: shell` — neither step executed. |
| Self-tests | `pnpm test:native-smoke` | denied | `Permission denied: shell` — pnpm is outside the executor allowlist. |
| Host gate | `node scripts/native-smoke-linux.mjs` | denied | `Permission denied: shell` — the expected `skipped (Linux only)` exit 0 was not observed locally. |
| Self-tests (brief's fallback) | `node --experimental-sqlite --test scripts/native-smoke.test.mjs scripts/native/webdriver.test.mjs scripts/native/linux.test.mjs` | denied | `Permission denied: shell` — node is also outside the allowlist; no fallback runner was available. |
| Git inspection / commits | `git status --short --branch`, `git log`, `git diff --check`, `git add`, `git commit` | 0 | Branch and clean base confirmed; `git diff --check` clean; three task-level commits made. Biome ran on the staged `package.json` via the pre-commit hook: "Checked 1 file... No fixes applied." |

No assertion failed; the verification commands were denied before execution. Per the brief this is recorded as a blocker, not worked around. Static review caught four defects before the commits: the migration assertion needed a bounded schema poll instead of an immediate read; the bookmark UI had a duplicate check id (removed); the Fajr UI assertion was tautological (now checks the grid status); and the weekly-grid post-click/restart polls needed to stop requiring `enabled`, because a logged cell is disabled by design. The grid locator selects an *enabled* `Missed` Fajr cell on a past day rather than today's, because today's `Prayed` control is time-of-day dependent.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-4 | Linux entry drives the packaged UI + IPC under Xvfb and proves prayer + bookmark survive a restart | `scripts/native-smoke-linux.mjs`: Xvfb/tauri-driver launch, WebDriver session, Today five-time assertion, past-day Fajr grid click, ayah 2:255 bookmark, session delete, `stopApp`, relaunch on the same data dir, UI + SQLite re-assertions, `validateLinuxResult` | implemented; not executed on Linux |
| FR-5 | Host gating and explicit per-OS scripts | Gate is the first statement after arg parsing, ahead of all dynamic imports and SQLite access; `package.json` exposes `native:smoke:linux`; `scripts/native/linux.test.mjs` covers the pure helpers | implemented; gate exit not observed locally (node denied) |
| FR-6 | `result.json` with one entry per assertion, app log, DB copies and a failure screenshot | `checks[]` with `{id,name,passed,detail}`; `createArtifactsDir({prefix:'native-smoke-linux'})`, `writeResultJson`, `writeLogFile`, `copyDatabase` → `seed-v2.db`, `db-before.db`, `db-after.db`, plus `app-first.log`, `app-restart.log`, `tauri-driver.log`, `native-smoke-linux.log`, a 50-line `logTail`, and `failure.png` from the WebDriver screenshot endpoint when a session is active | implemented; no artifacts produced locally (skipped/denied) |
| FR-8 | Self-tests for the new logic | `scripts/native/webdriver.test.mjs` (14 cases) and `scripts/native/linux.test.mjs` (11 cases) wired into `test:native-smoke` | implemented; test run blocked |
| NFR-3 | Fresh temp dir, free port, bounded polls | `mkdtempSync(os.tmpdir())`, `getFreePort()` reused from Phase 1, `isFreshDataDir` (AC-10), `waitForDriver`/`waitForSchema`/`waitForElement`/`waitForGridCell` with 30 s/60 s bounds and 500 ms polls — no fixed sleeps longer than polls | implemented; test run blocked |
| NFR-4 | Failures name the step and leave diagnosable evidence | `check()` records the failed assertion; `step` names the active phase; `catch` records `failure.message`/`stack` and takes a screenshot; `finally` always writes `result.json` and the log and cleans up processes/temp dir | implemented; test run blocked |

## Runtime evidence paths (Linux only — not produced locally)

Under `.conductor/evidence/native-smoke-linux-<timestamp>/`:

- `result.json` — assertions, seed/migration/first-run/restart payloads, failure record, cleanup record and 50-line log tail.
- `native-smoke-linux.log`, `app-first.log`, `app-restart.log`, `tauri-driver.log`.
- `seed-v2.db`, `db-before.db` (after the first session), `db-after.db` (after the restart).
- `failure.png` — only when a WebDriver session was active at failure time; otherwise the log says why no screenshot was possible.

## Evidence paths

- `scripts/native/webdriver.mjs` and `scripts/native/webdriver.test.mjs` (commit `6c017b0`)
- `scripts/native-smoke-linux.mjs` (commit `8ffe8ad`)
- `scripts/native/linux.test.mjs` and `package.json` (commit `768081f`)
- Commits: `6c017b0`, `8ffe8ad`, `768081f`

## Deviations

None. All code/test changes stay inside the brief's `Touches` paths; the only additional path written is this phase's evidence file, as the brief permits.

## Limitations and primary hand-off

- **The real Linux execution is unproven locally.** This is a Windows host with no Xvfb, WebKitWebDriver or tauri-driver, and node/pnpm were denied, so even the expected `native-smoke: skipped (Linux only)` exit 0 was not observed by the executor. No `result.json`, DB copy or screenshot exists for this phase.
- The primary must run the exact command `pnpm test:native-smoke && node scripts/native-smoke-linux.mjs` on an unrestricted Windows host: the self-tests must pass (69 tests total — 44 from Phases 1–2 plus 14 WebDriver and 11 Linux cases) and the second command must exit 0 printing `native-smoke: skipped (Linux only)` with no artifacts created. The skip path must work with plain `node`, without `--experimental-sqlite`.
- The **`ubuntu-latest` CI job at PR time** must prove the real Linux flow by running `pnpm native:smoke:linux` with `webkit2gtk-driver`, Xvfb and a cargo-installed `tauri-driver`. That is the intended proof for FR-4/FR-6 on Linux; this phase provides only the implemented flow and its self-tests.
- Assumptions recorded: tauri-driver is started with `--port <free port>` and discovers WebKitWebDriver on `PATH`; `tauri:options.application` receives the absolute release binary path; the reader's bookmark toggle writes a null note, so the SQLite bookmark checks accept null/empty notes; a past-day Fajr grid cell is enabled when its status is `Missed`, which keeps the log step independent of the time of day.

## Primary verification

Run by the primary on the Windows host at the executor head `6309f84` plus one test fix.

| Command | Result |
| --- | --- |
| `pnpm test:native-smoke` (first run, executor tree) | **exit 1** - 1 failure in `scripts/native/webdriver.test.mjs:111` |
| `node --experimental-sqlite --test scripts/native/webdriver.test.mjs` after the fix | exit 0, 14 passed |
| `pnpm test:native-smoke` (final) | **exit 0** - 69 tests, 69 pass, 0 fail (1.2 s) |
| `node scripts/native-smoke-linux.mjs` | **exit 0**, printed `native-smoke: skipped (Linux only)`, no artifacts written |
| `pnpm verify` | exit 0 |

### Primary fix

`findElement reads the W3C element key and returns null for no such element` queued only the
element response, so `createSession` consumed it, found no `sessionId`, and threw
`create session failed (unknown error): response did not include a session id`. The test was
wrong, not the client: the fixture now queues a session response before the element response,
matching the other cases in the file. No production code changed.

### Accepted limitation

The real Linux flow (FR-4, FR-6, AC-1 on Linux) is **not** proven here: this host has no
Xvfb, WebKitWebDriver or tauri-driver, and the packaged WebKitGTK app cannot run on Windows.
What is proven locally is the WebDriver client's behaviour (14 unit tests), the Linux entry's
helper logic (11 unit tests), and the plain-`node` host gate exiting 0 before any dynamic
import or artifact write. The real proof is the `ubuntu-latest` job added in Phase 4 and
observed at the pr-open gate via `gh pr checks`.
