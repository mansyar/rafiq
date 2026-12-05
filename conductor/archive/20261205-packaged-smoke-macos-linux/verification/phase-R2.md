# Phase R2 verification — CI package fix

Trigger: the `Linux native smoke (WebDriver, Xvfb)` job on PR #27 failed in 43 s, before the
smoke ran, at `Install WebKitGTK, WebDriver and Xvfb`:

```
E: Package 'webkit2gtk-driver' has no installation candidate
However the following packages replace it:
  webkitgtk-webdriver
```

`ubuntu-latest` now resolves to Ubuntu 24.04, where WebKitGTK 2.44 renamed the source package
and the WebDriver binary package is `webkitgtk-webdriver`; `webkit2gtk-driver` survives only as
a replaced name with no candidate. The 24.04 image already has `libwebkit2gtk-4.1-dev`, and the
install step failed on that single package name, so nothing else in the list was wrong.

## Fix

`.github/workflows/ci.yml`, Linux job install step:

```
- ... libgtk-3-dev webkit2gtk-driver xvfb
+ ... libgtk-3-dev webkitgtk-webdriver xvfb
```

No script change: `tauri-driver` discovers `WebKitWebDriver` on `PATH`, and the package installs
`/usr/bin/WebKitWebDriver`.

## Evidence

| Item | Before | After |
| --- | --- | --- |
| Linux job | run 47490346113 / job 145581412499 — `fail` 43 s, exit 100 at the apt step | recorded from `gh pr checks` after the fix push |
| Same workflow, other jobs | Windows `pass` 7m32s, macOS `pass` 9m16s, Rust/Frontend/Accessibility/coverage/audit/E2E all `pass` | unchanged |

The `## Amendments` section of `spec.md` gains A4: FR-7's "install the WebKit WebDriver" is
satisfied by `webkitgtk-webdriver`, the package that provides that binary on the runner image;
the requirement is about the binary being present, not the Debian package name.

## CI round 2: WebKitWebDriver never got a session (run 47491239829)

The Linux job now installed cleanly but failed after `4m19s` of smoke time and then hung
until the 40-minute job timeout cancelled it (`40m16s`, step 12 "cancelled"). The uploaded
artifact names the cause:

```text
"failure": { "step": "first-session",
  "message": "create session failed (unknown error): The operation was aborted due to timeout" }
06:54:46 Launched tauri-driver pid 15085 / ready on port 40157
06:59:05 FAILED at first-session
```

`native-smoke-linux.log` shows three app launches (pids 15093, 15132, 15147) each preceded by

```text
(rafiq:15093): dbind-WARNING **: AT-SPI: Error retrieving accessibility bus address:
org.freedesktop.DBus.Error.ServiceUnknown: The name org.a11y.Bus was not provided by any .service files
```

Three separate defects, one symptom chain:

| # | Defect | Effect |
| --- | --- | --- |
| 1 | WebKitWebDriver attaches to the app through the AT-SPI accessibility bus, and the job ran with neither `at-spi2-core` nor a D-Bus session | session creation never completed |
| 2 | `createSession` used the generic 15 s command budget, so it aborted and retried | the app was launched three times per run |
| 3 | `stopApp` signalled only the driver pid; the app children it spawned kept the X display open (and the driver was not spawned `detached`) | `xvfb-run` never exited, so a 4-minute failure consumed a 40-minute job |

### Fixes

| Fix | File |
| --- | --- |
| Install `at-spi2-core` and `dbus-x11`; run the smoke as `dbus-run-session -- xvfb-run -a pnpm native:smoke:linux` | `.github/workflows/ci.yml` |
| Step timeouts enforce the NFR-1 budgets: Linux smoke 20 min, macOS smoke 15 min | `.github/workflows/ci.yml` |
| `SESSION_TIMEOUT_MS = 90_000` used only by `createSession`; other commands keep 15 s | `scripts/native/webdriver.mjs` |
| Driver spawned `detached: true` and stopped with `stopApp(..., { group: true })`, which signals `-pid` (SIGTERM, then SIGKILL) so the app tree dies with it | `scripts/native-smoke-linux.mjs`, `scripts/native/process.mjs` |

### Evidence for this round

| Command | Result |
| --- | --- |
| `node --test` (five self-test files) | 77 tests, 77 passed, 0 failed |
| `node scripts/native-smoke-linux.mjs` | exit 0, `native-smoke: skipped (Linux only)` |
| `node scripts/native-smoke-macos.mjs` | exit 0, `native-smoke: skipped (macOS only)` |
| `pnpm verify` | exit 0 |

New self-tests: `stopApp` signals the whole driver process group (and the group id is the
negated driver pid), `stopApp` still signals the single pid when no group is requested, and
the session timeout is at least 60 s and abortable.

The packaged Linux flow itself is still unproven on this host: the only place it can execute
is the `ubuntu-latest` job.

## CI rounds 3–5: the packaged run reaches the app and exposes client defects

With the bus and the budget fixed, the job attached a real session and walked into the app, then
failed three more times — each time one step further along, each time inside the harness:

| Run | Job time | Failing step | Cause | Fix |
| --- | --- | --- | --- | --- |
| 47495303877 | 5m50s | `today-prayer-times` | `getText` joins a row's inline children without a separator, so every row parsed as `name: "Fajr03:59"`, `time: ""` | `splitPrayerRowText()` starts the time at the first digit run (`Fajr03:59`, `Fajr 03:59`, `Subuh04:12`, bare `Isha`) |
| 47496174840 | 5m39s | `fajr-logged-ui` | `POST …/element/<id>/click` was sent with no body; WebKitWebDriver answers `invalid argument: Invalid JSON in request body` | `click()` sends `{}` |
| 47497006720 | 4m57s | `restart-bookmark-db` | the check read `afterRestart.bookmarks`, but `readDatabaseSnapshot` does not return bookmarks — the value lived in `result.restart.db.bookmarks` | check reads `result.restart.db.bookmarks` |

Run 47497006720 is the meaningful one: **14 of 15 checks passed**, proving the packaged app
started, migrated the seed to v4, rendered the five prayer times, logged Fajr through the weekly
grid, wrote the 2:255 bookmark, restarted on the same data dir and still showed both. Only the
SQLite re-read of the bookmark failed, and that was a wiring error in the check, not the app.

```text
PASS bookmark-written-db: the 2:255 bookmark is present in SQLite ([{"surah_id":2,"ayah_number":255,"note":null}])
PASS restart-prayer-ui: the logged Fajr is visible after restart ({"gridLabel":"Fajr - Qada (Nov 29)"})
PASS restart-bookmark-ui: the 2:255 bookmark is visible after restart ({"label":"Remove bookmark for ayah 255","pressed":"true"})
PASS restart-prayer-db: the Fajr row survives the restart in SQLite
FAIL restart-bookmark-db: the 2:255 bookmark survives the restart in SQLite
```

Fixes: `639b91c` (row text), `c0c04a0` (click body), `53bebee` (restart bookmark). Self-tests grew
to 78 with the row parser table and the empty-body assertion.

| Command | Result |
| --- | --- |
| `node --test` (five self-test files) | 78 tests, 78 passed, 0 failed |
| `node --check scripts/native-smoke-linux.mjs` | exit 0 |

## CI round 6: all checks pass, then the validator rejected its own success (run 47498250744 → green 47499277961)

Run 47498250744 finished the whole flow — **15 of 15 checks passed** — and then failed at the
last step:

```text
PASS restart-bookmark-db: the 2:255 bookmark survives the restart in SQLite ([{"surah_id":2,"ayah_number":255,"note":null}])
FAILED at validate: result validation failed: result.ok is not true
```

`validateLinuxResult` required `result.ok === true`, but `main()` sets that flag only after the
validator returns no problems: a circular precondition that made every successful run fail. Fixed
by dropping that requirement (any recorded `failure` is still rejected), setting `result.ok = false`
in the catch so a late throw cannot leave the flag set, and adding the self-test
`validateLinuxResult does not require the flag the caller sets after validation`.

### Green run

| Job | Result | Proof |
| --- | --- | --- |
| Linux native smoke (WebDriver, Xvfb) | `pass` 4m56s | `result.json` `ok: true`, `platform: linux`, 15/15 checks, `restart.db.bookmarks` = `[{"surah_id":2,"ayah_number":255,"note":null}]`, restart grid `Fajr - Qada (Nov 29)` |
| macOS native smoke (launch + migration) | `pass` 16m50s | `result.json` `ok: true`, schema v4, seeded baseline `2026-07-01`, settings preserved, `exitSignal: SIGTERM` with `escalated: false` |
| Windows native smoke (migration + IPC) | `pass` 8m51s | `native-smoke-evidence` |

NFR-1: Linux 4m56s is inside its 20-minute target; macOS 16m50s is **1m50s over** the 15-minute
target on a cold runner that installs dependencies and builds the Rust app in release. Recorded
as a partial against the target in `integrated.md` rather than restated.

| Command | Result |
| --- | --- |
| `node --test` (five self-test files) | 79 tests, 79 passed, 0 failed |
| `node scripts/native-smoke-linux.mjs` | exit 0, `native-smoke: skipped (Linux only)` |
| `gh pr checks 27` | all nine checks `pass` on head `8c5435c` |

