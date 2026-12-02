# Phase R2 Verification — Final Review Fixes

- **Track:** 20261203-release-141 — Release 1.4.1 - Security Baseline
- **Phase:** R2 — Final Review Fixes
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-release-141`
- **Phase base:** `ef6134b`
- **Result:** verified

## Findings

| ID | Severity | Fix |
| --- | --- | --- |
| F3 | Medium | The compatibility driver now requires startup evidence (live child plus the isolated WebView2 profile) before it compares the database. The pure evaluators are unit-tested and run inside `pnpm verify`; the `--wait-ms=0` negative control exits 1. |
| F4 | Low | `plan.md` ends with exactly one newline; the ranged whitespace gate is clean. |

## Changes

- `scripts/schema-compat.mjs` — exports `evaluateStartupEvidence` and `evaluateCompatibility`; guards `main()` behind an `import.meta.url` check. The live run polls every 250 ms up to `--wait-ms` (default 8000) for a live child (`exitCode === null`, no exit event) and an existing `WEBVIEW2_USER_DATA_FOLDER`, allows a 1500 ms settle, rechecks the child, then kills the tree and re-reads the database. The JSON result now includes `startup: { childAlive, webview2Seen, waitedMs }`, `ok`, and `failures`. A non-positive wait budget collects no evidence and fails closed.
- `scripts/schema-compat.test.mjs` — new `node:test`/`node:assert/strict` suite for healthy pass, missing WebView2, early child exit, zero-wait control, schema mismatch, table mismatch, prayer/settings count mismatch, binary version mismatch, and missing snapshots.
- `package.json` — adds `"test:schema-compat": "node --experimental-sqlite --test scripts/schema-compat.test.mjs"` and runs it in `verify` after `test:native-smoke`; no version or dependency change.
- `conductor/tracks/20261203-release-141/plan.md` — one trailing newline; R2 boxes checked after the gate passed.
- This evidence file.

## Startup proof

The pass condition is evidence, not a fixed sleep:

1. Launch the exe detached with `TAURI_E2E_APP_DATA_DIR` and `WEBVIEW2_USER_DATA_FOLDER` pointing into the temp copy.
2. Poll every 250 ms until the isolated WebView2 profile exists or the wait budget expires.
3. Require the child to still be alive; if it exited early, the run fails.
4. After the profile appears, settle 1500 ms and require the child to still be alive.
5. Kill the process tree, wait 1500 ms, and only then read the database.

## Commands

```powershell
pnpm verify
pnpm native:compat
node --experimental-sqlite scripts/schema-compat.mjs --wait-ms=0   # expected exit 1
git diff --check 2b596597f9379ab9e3dec0c7f922c8c894273925..HEAD
```

Logs: `.conductor/evidence/phase-R2-141-verify.log`, `.conductor/evidence/phase-R2-141-native-compat.log`, `.conductor/evidence/phase-R2-141-negative-control.log`.

| Step | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | Biome 161 files; tsc clean; Vitest 36 files / 293 tests; audit 25/25; diff-coverage 21/21; native-smoke 18/18; schema-compat 10/10; rustfmt/Clippy clean; Rust 303 (124 app + 173 core + 6 integration). |
| `pnpm native:compat` | 0 | binary 1.4.1; before/after schema 3; tables `meta`, `prayer_log`, `recitation`, `settings`; 4 prayer / 11 settings rows unchanged; `startup: { childAlive: true, webview2Seen: true, waitedMs: 1777 }`; `ok: true`; `failures: []`. |
| `node --experimental-sqlite scripts/schema-compat.mjs --wait-ms=0` | 1 | `startup: { childAlive: false, webview2Seen: false, waitedMs: 0 }`; `ok: false`; failures: zero wait budget, app process not observed alive, WebView2 profile not created. |
| `git diff --check 2b596597f9379ab9e3dec0c7f922c8c894273925..HEAD` | 0 | clean. |

### Live startup object

```json
"startup": { "childAlive": true, "webview2Seen": true, "waitedMs": 1777 }
```

### Negative control startup object

```json
"startup": { "childAlive": false, "webview2Seen": false, "waitedMs": 0 }
```

The control exits 1 as required; its exit code is the passing outcome for that step.

## Tests

`node --experimental-sqlite --test scripts/schema-compat.test.mjs`: 10 tests, 10 passed, 0 failed. Covered: healthy run, no WebView2, child exited early, zero-wait equivalent, schema mismatch, table mismatch, prayer count mismatch, settings count mismatch, version mismatch, missing snapshots.

## Files changed

- `scripts/schema-compat.mjs`
- `scripts/schema-compat.test.mjs` (new)
- `package.json` (scripts only)
- `conductor/tracks/20261203-release-141/plan.md`
- `conductor/tracks/20261203-release-141/verification/phase-R2.md` (new)
- Code commit: `1ea3ea2`

## Deviations

- `test:schema-compat` uses `node --experimental-sqlite --test` (the brief's example showed bare `node --test`); the flag is required by the driver's `node:sqlite` import and matches the existing native test script.
- `--wait-ms=0` short-circuits before launching the app so the negative control is deterministic and does not start a GUI process; the evaluators and the live path still enforce the same missing-evidence failures.
- No product, schema, command, UI, dependency, or runtime behaviour changed.

## Primary verification

Independently rerun at `02ff95a`:

- `pnpm verify` exit 0. The new `test:schema-compat` suite ran 10 tests, 10 passed, 0 failed inside the gate. Vitest 293, audit 25/25, diff-coverage 21/21, native-smoke 18/18, Rust 303 (173 core + 124 app + 6 integration), Biome/tsc/rustfmt/Clippy clean. Log: `.conductor/evidence/phase-R2-primary-verify.log`.
- `pnpm native:compat` exit 0. Live startup evidence `childAlive: true`, `webview2Seen: true`, `waitedMs: 1770`; binary 1.4.1; schema 3 before/after; tables `meta`, `prayer_log`, `recitation`, `settings`; 4 prayer and 11 settings rows unchanged; `ok: true`; `failures: []`. Log: `.conductor/evidence/phase-R2-primary-compat.log`.
- `node --experimental-sqlite scripts/schema-compat.mjs --wait-ms=0` exited 1 as expected, with failures: zero wait budget, app process not observed alive, WebView2 profile not created; `ok: false`. Log: `.conductor/evidence/phase-R2-primary-negative.log`.
- `git diff --check 2b596597f9379ab9e3dec0c7f922c8c894273925..HEAD` exit 0.
- `plan.md` ends with exactly one LF (`secondLast` is `4`, `endsLF` true).
- Diff `ef6134b..HEAD` was limited to the five allowed files; no product, schema, command, UI, dependency, or runtime behavior changed.
