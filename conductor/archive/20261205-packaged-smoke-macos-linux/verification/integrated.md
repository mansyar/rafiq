# Integrated verification — 20261205-packaged-smoke-macos-linux

Branch `chore/20261205-packaged-smoke-macos-linux`, base `main` at `7edb54e`.
Aggregate diff `7edb54e..HEAD`: 28 files, +3979/−336 (harness split — `native-smoke.mjs`
shrinks from 1153 to 856 lines — three OS entries, dispatcher, self-tests, two CI jobs,
tray checklist, dated tech-stack note, phase evidence).

## Phase checkpoints

| Phase | Scope | Verified at | Gate |
| --- | --- | --- | --- |
| 1 | Shared harness extraction, Windows parity | `6cff04a` | `pnpm test:native-smoke` 32/32, `pnpm check:ui` 0, `pnpm verify` 0 |
| 2 | macOS launch + migration proof | `752f5a9` | `pnpm test:native-smoke` 44/44, macOS entry `skipped (macOS only)`, `pnpm verify` 0 |
| 3 | Linux WebDriver UI proof | `48a6d55` | `pnpm test:native-smoke` 69/69, Linux entry `skipped (Linux only)`, `pnpm verify` 0 |
| 4 | Dispatcher, CI jobs, tray checklist, docs | `4bde66f` | `pnpm test:native-smoke` 73/73, `pnpm verify` 0 |

## Integrated command table (run on this branch at `4bde66f`)

| Layer | Command | Result |
| --- | --- | --- |
| Full gate | `pnpm verify` | **exit 0** — versions, Biome, tsc, 552 Vitest tests, audit, diff-coverage, native-smoke self-tests, schema-compat, rustfmt, Clippy, cargo tests |
| Harness self-tests | `pnpm test:native-smoke` | **exit 0 — 73 tests, 73 pass, 0 fail** (1.0 s) |
| Dispatcher table | `node --test scripts/native/dispatch.test.mjs` | exit 0 — 4 pass, incl. `--experimental-sqlite` only on win32/darwin and `unsupported platform` on others |
| macOS entry on a non-macOS host | `node scripts/native-smoke-macos.mjs` | **exit 0**, `native-smoke: skipped (macOS only)`, no artifacts |
| Linux entry on a non-Linux host | `node scripts/native-smoke-linux.mjs` | **exit 0**, `native-smoke: skipped (Linux only)`, no artifacts |
| Dispatcher on Windows | `pnpm native:smoke` | **exit 1 locally** — see "Windows packaged run" below |
| Browser E2E | `pnpm exec playwright test` | **exit 0 — 62 passed** (2.3 m) |
| Product-change guard | `git diff --name-only 7edb54e..HEAD -- src-tauri crates src` | empty |
| Lockfile guard | `git diff --name-only 7edb54e..HEAD -- pnpm-lock.yaml Cargo.lock` | empty |
| IPC contract | `grep EXPECTED_COMMANDS src-tauri/src/commands.rs` | `const EXPECTED_COMMANDS: [&str; 51] = [` (line 156) |
| package.json guard | `git diff 7edb54e..HEAD -- package.json` | only the `scripts` block |

### Windows packaged run: environment limitation, not a regression

`pnpm native:smoke` built the release exe and relaunched it twice, but the WebView2 CDP
endpoint never opened (`TypeError: fetch failed`, 120 s per attempt), with empty
`app.log`/`app-retry.log`. Root cause is the running app plus single instance:

- `Get-Process rafiq` shows **pid 21880 started 2026-12-04 18:52** — the user's normal
  Rafiq instance has been open throughout.
- `src-tauri/Cargo.toml:25` registers `tauri-plugin-single-instance`, and `lib.rs:19`
  initialises it. A second launch forwards `argv` to the first instance and exits 0.
- Confirmed directly: launching `src-tauri/target/release/rafiq.exe` with a fresh
  `TAURI_E2E_APP_DATA_DIR` exited **code 0 within 12 s**, with nothing listening on the
  configured CDP port `59644` (`Get-NetTCPConnection` count 0, `Invoke-WebRequest`
  "actively refused").
- The generated config was correct: `additionalBrowserArgs` carried
  `--remote-debugging-port=59644` and `createUpdaterArtifacts: false`.

So the smoke could not attach because the process it launched handed off to the already
running app and exited. The user's app was deliberately **not** killed. The Windows job in
CI (`windows-latest`, clean runner, `pnpm native:smoke`) is the authoritative proof of
FR-2/AC-1 on this PR; it is recorded from `gh pr checks` at the pr-open gate.

## CI evidence (green run 47499277961, head `8c5435c`)

All nine checks on PR #27 passed. The three packaged jobs are the proof for AC-1/AC-2/AC-3/AC-6,
and their uploaded artifacts are the primary evidence, not the job colour:

| Job | Result | Artifact evidence |
| --- | --- | --- |
| Windows native smoke (migration + IPC) | `pass` 8m51s | `native-smoke-evidence` |
| macOS native smoke (launch + migration) | `pass` 16m50s | `result.json` `ok: true`; `migration.schemaVersion` 4; seeded baseline row `2026-07-01`; settings preserved; `exit` `{exited: true, code: null, exitSignal: "SIGTERM", escalated: false}`; startup evidence via the A1 fallback (`schemaVersion 4`, `baselineRowPreserved`, `settingsPreserved`, `processAlive`) |
| Linux native smoke (WebDriver, Xvfb) | `pass` 4m56s | `result.json` `ok: true`, `platform: "linux"`, **15/15 checks passed**, `restart.db.bookmarks` `[{"surah_id":2,"ayah_number":255}]`, restart grid label `Fajr - Qada (Nov 29)` |

Reaching that took six CI rounds; each failure was a real defect in the harness or its wiring
(detailed in `phase-R2.md`), which is exactly what a packaged smoke is for. The Linux flow was
never weakened to make it pass: no check was removed, no viewport, impact or threshold touched,
and the three app-facing defects (missing AT-SPI bus, 15 s session budget, pid-only teardown)
were fixed in the harness/CI, not papered over.

## Acceptance criteria

| ID | Verdict | Evidence |
| --- | --- | --- |
| AC-1 | met | Windows `native-smoke` job `pass` 8m51s on run 47499277961; locally blocked by the single-instance handoff above, so CI is the proof |
| AC-2 | met | macOS job `pass` 16m50s; artifact `native-smoke-macos-evidence` shows schema v4, the seeded row, preserved settings and a clean `SIGTERM` exit |
| AC-3 | met | Linux job `pass` 4m56s; artifact `native-smoke-linux-evidence` shows `ok: true` with 15/15 checks, including the logged Fajr and the 2:255 bookmark surviving the restart in both UI and SQLite |
| AC-4 | met | `scripts/native/dispatch.test.mjs` (table, flags, forwarding, unsupported platform) and both entries exiting 0 with `skipped (<platform> only)` |
| AC-5 | met | `result.json` written by all three entries; `scripts/native/{macos,linux}.test.mjs` assert the failure record and artifact names; both new jobs upload `.conductor/evidence/native-smoke-*` with `if: always()` |
| AC-6 | met | both jobs ran on PR #27 and passed; they still cannot be marked *required* because `main` has no branch protection — recorded in the spec and carried as a follow-up |
| AC-7 | met | 79 self-tests; host gating and `validateSmokeResult` / `validateLinuxResult` cases fail if either regresses |
| AC-8 | met | `e2e/README.md` `### Manual tray checklist (macOS and Linux)` lists the four checks for both OSes |
| AC-9 | met | no `src-tauri`/`crates`/`src` diff, `EXPECTED_COMMANDS` 51, no lockfile or dependency change |
| AC-10 | met | Linux self-tests cover the fresh-directory contract; the entry seeds a new temp dir per run |

## NFRs

| ID | Verdict | Evidence |
| --- | --- | --- |
| NFR-1 (job runtimes) | partial | Linux `4m56s` against the 20-minute target; macOS `16m50s` against a 15-minute target — **missed by 1m50s** on a cold cache, where the job installs pnpm/npm deps and builds the whole Rust app in release. Both stay inside their 20/30-minute job budgets. The target assumed a warm build; the measurement is recorded rather than the target moved |
| NFR-2 (`tauri-driver` is CI-only) | met | installed with `cargo install`; absent from `package.json` and `Cargo.toml` |
| NFR-3 (fresh dir, free port, no fixed sleeps) | met | every entry creates and deletes its own temp app-data dir and asks the OS for a free port; `--keep-data` opts out |
| NFR-4 (diagnosable failures) | met | per-check `result.json`, app/driver logs, DB copies, failure screenshot on Linux |
| NFR-5 (no secrets or signing) | met | unsigned local builds; no signing config or secret added |
| NFR-6 (`pnpm verify` and the Windows job unchanged) | met | `pnpm verify` exit 0; the Windows job's step list is untouched |
| NFR-7 (scripts stay out of the bundle and `src/`) | met | diff touches only `scripts/`, `e2e/README.md` and CI; product diff empty |

## Defects found and fixed during the track

1. `scripts/native/webdriver.test.mjs` queued only an element response before
   `createSession`, so the client threw `response did not include a session id`. Test
   fixture fixed; no production change.
2. The spec's FR-3 expected a startup log line proving window/tray init, but `src-tauri`
   logs nothing on the success path. Phase 2 records equivalent evidence (schema v4,
   baseline row, settings, liveness) and `validateMacosResult` refuses a result with
   neither; flagged for review as a spec/reality mismatch rather than hidden.

## Limitations carried to the PR gate

- The macOS and Linux jobs first execute on this branch's pull request; AC-1/AC-2/AC-3/AC-6
  are read from `gh pr checks` after the PR opens.
- The Windows packaged run cannot execute locally while the user's app is open
  (single-instance handoff). CI covers it.
- Tray behaviour stays manual for both OSes by design.
