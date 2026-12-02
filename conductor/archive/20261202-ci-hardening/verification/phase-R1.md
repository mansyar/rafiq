# Phase R1 — Review Fixes

## Result

`verified`

- Base: `2b919b5` (`conductor(review): Record round 1 review`)
- Fix commits: `31076a6`, `57c2733`, `a2e2a44`
- Branch: `chore/20261202-ci-hardening`
- Evidence file intentionally left uncommitted.

## Findings addressed

| Finding | File(s) | Fix |
| --- | --- | --- |
| F1 High — test-module parser swallows production lines | `scripts/diff-coverage.mjs`, `scripts/diff-coverage.test.mjs` | `rustTestLines` no longer searches forward for the next `mod`. It skips whitespace, comments, and further attributes, then classifies the attributed item: `mod <ident> { ... }` is the only module form; `use`/`type`/`const`/`static`/`extern crate` end at the depth-zero `;`; `fn`/`impl`/`trait`/`struct`/`enum`/`union` end at the depth-zero body brace or `;`. Unknown shapes are skipped (fail closed, nothing marked). `pub`/`pub(...)`, `unsafe`, `async`, `default`, `const fn`, and `extern crate` modifiers are handled. |
| F2 — unrecognised audit JSON passed | `scripts/audit-pnpm.mjs`, `scripts/audit-pnpm.test.mjs` | `evaluatePnpmAudit` throws `unrecognised pnpm audit report` unless the report has `advisories`, `vulnerabilities`, or a non-empty `metadata.vulnerabilities` record. `{ error }` envelopes still throw their own message. |
| F3 — no startup retry | `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs` | Extracted `launchAndConnect`/`startApp`; a failed first attempt kills its process tree, closes any browser, and retries once on a fresh port with `app-retry.log` (restart uses `app-restart-retry.log`). `result.startupAttempts` records every attempt; after two failures the error lists both messages and the retained log paths and states that a screenshot is only possible after CDP attaches. |
| F4 — console errors unasserted, README overstated | `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`, `e2e/README.md` | `validateSmokeResult` now requires zero `errors.console` as well as zero page errors. README says console and page errors both fail the run, documents the single startup retry, and replaces the screenshot promise with the real pre-CDP limitation and retained logs. |
| F5 — npm v7 `total` false positive | `scripts/audit-pnpm.mjs`, `scripts/audit-pnpm.test.mjs` | `metadataGapCount` skips known non-severity counters (`total`, dependency counts) before severity normalization. A medium-only npm v7 report with `metadata.vulnerabilities.total = 1` now passes, while declared high/critical counts above the parsed findings still fail. |

## F1 regression proof

Added tests in `scripts/diff-coverage.test.mjs`:

- `excludes a test-only use without swallowing live production lines` — synthetic
  source with `#[cfg(test)] use`, a live `pub fn`, and a later
  `#[cfg(test)] mod tests { ... }`: the `use` and module lines are test-only,
  the live function on line 3 is not, and `collectChangedLines` keeps line 3
  while dropping line 2.
- `excludes only an attributed helper body, including pub(crate) items` — an
  attributed `pub(crate) fn` whose body contains a brace inside a string plus a
  following live function: only the helper lines are test-only, the live
  function is counted.

Real-file probes at fix head `a2e2a44`:

```text
$ node $env:TEMP\r1-probe.mjs
crates/rafiq-core/src/storage/db.rs line 100: testOnly=false text="let version = (index + 1) as i64;" testOnlyLines=178 first=67 last=301
src-tauri/src/commands/quran.rs line 50: testOnly=false text="rafiq_core::quran::QuranTranslation::Kemenag => \"kemenag\"," testOnlyLines=197 first=4 last=317
```

Both production lines the review called out are no longer test-only. The
test-only ranges are the attributed helpers/module at the top and the real
`mod tests` bodies, not the production code between them.

## F2/F5 regression proof

New audit tests (13/13 pnpm tests pass):

- `fails closed on an unrecognised audit report` — `evaluatePnpmAudit({})` throws
  `/unrecognised pnpm audit report/`.
- `accepts recognised empty report shapes` — `{ advisories: {} }`,
  `{ vulnerabilities: {} }`, and `{ metadata: { vulnerabilities: { total: 0 } } }`
  are recognised.
- `ignores the npm v7 total count on a medium-only report` — one `moderate`
  vulnerability with `metadata.vulnerabilities.total = 1` yields `ok: true`,
  `counts.medium = 1`.

`pnpm audit --json` from this repository is still recognised: `pnpm audit:ci`
parsed it as 0 vulnerabilities.

## F3/F4 proof

New native-smoke tests (16/16 pass):

- `validation fails when the app logs console errors`.
- `startup retries once when the first attempt fails` — a single failure asks
  for the retry, a recovered second attempt reports no error.
- `startup reports both failures and the retained logs after the retry` — the
  message contains both attempt messages, `app.log`, `app-retry.log`, and the
  pre-CDP screenshot limitation.

Real run at `.conductor/evidence/native-smoke-2026-12-02T09-00-09-573Z`
(`result.json`):

```json
{
  "ok": true,
  "startupAttempts": [
    { "phase": "first", "attempt": 1, "ok": true, "port": 58657 },
    { "phase": "restart", "attempt": 1, "ok": true, "port": 64203 }
  ],
  "consoleErrors": 0,
  "pageErrors": 0,
  "failure": null,
  "cleanup": { "killed": true, "dataDirDeleted": true }
}
```

The happy path succeeded on attempt 1 for both phases, so no retry log was
created; the retry and dual-failure wording are covered by the unit tests.
The console-error assertion is live: the run passed only with zero console
errors.

## Gate

Run from the repository root at `a2e2a44` on 2026-12-02.

| Command | Exit | Notes |
| --- | --- | --- |
| `pnpm verify` | 0 | versions `1.3.0` ×6; Biome 158 files; `tsc` clean; Vitest 36 files / 293 tests; audit 23/23; diff-coverage 21/21; native-smoke 16/16; Rust 173 core + 124 app + 6 integration |
| `pnpm audit:ci` | 0 | Cargo: 1 medium (`libsqlite3-sys` RUSTSEC-2026-0459), 0 high/critical/unknown; npm: 0 vulnerabilities |
| `pnpm test:ci` | 0 | Vitest coverage 36 files / 293 tests (58.65% lines); diff-coverage 21/21 |
| `pnpm native:smoke` | 0 | release build 2m13s; schema 2 → 3; six Today rows; real `log_prayer`; restart read-back; artifacts above |
| `git diff --check` | 0 | clean |

Non-blocking output: the existing Tauri `.app` bundle-identifier warning and the
Vite chunk-size warning.

## Files changed

- `31076a6` — `scripts/diff-coverage.mjs`, `scripts/diff-coverage.test.mjs`
- `57c2733` — `scripts/audit-pnpm.mjs`, `scripts/audit-pnpm.test.mjs`
- `a2e2a44` — `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`, `e2e/README.md`

Uncommitted (evidence only):

- `conductor/tracks/20261202-ci-hardening/verification/phase-R1.md`

No product source, schema, command contract, UI, or version change was made; no
dependency was added; Conductor state files were not modified; LF endings were
preserved.

## Summary

All five round-1 findings are fixed and regression-tested. The Rust coverage
parser now excludes only the attributed item, the audit gate fails closed on
unknown JSON and ignores npm v7 `total`, native startup retries once with
recorded attempts and retained logs, console errors now fail the native smoke,
and the E2E README matches the real behavior.

## Primary verification

Conductor primary reran the exact Phase R1 gate independently at code head
`a2e2a44` after inspecting the full diff (`2b919b5..HEAD`, seven files, no
product or Conductor-state changes).

```text
pnpm verify      exit 0  (293 Vitest; audit 23/23; diff-coverage 21/21;
                          native-smoke 16/16; Rust 173 + 124 + 6;
                          Biome 158 files, one pre-existing warning)
pnpm audit:ci    exit 0  (Cargo 1 medium libsqlite3-sys; npm 0)
pnpm test:ci     exit 0  (293 Vitest with coverage; 21/21 parser tests)
pnpm native:smoke exit 0 (first and restart attempt 1; seed v2 -> v3;
                          console 0; page errors 0; cleanup deleted=true)
git diff --check exit 0
```

Focused probes at the accepted head:

```text
db.rs line 100 testOnly: false
quran.rs line 50 testOnly: false
evaluatePnpmAudit({}) -> THROW
medium-only npm v7 report with metadata.total -> ok: true
```

Primary evidence log:
`.conductor/evidence/phase-R1-primary-gate.log`.
Native artifacts:
`.conductor/evidence/native-smoke-2026-12-02T09-06-16-912Z/`.

The fixes stay inside Phase R1 Touches, introduce no dependency, and preserve
the 34-command, schema-v3, version-1.3.0 contract.
