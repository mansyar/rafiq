# Phase R2 — Final Review Fixes

## Result

`verified`

- Base: `b94fa0d` (`conductor(review): Record round 2 findings and add final review fixes`)
- Fix commits: `367d73f`, `e895e94`, `f7429ad`
- Branch: `chore/20261202-ci-hardening`
- Evidence logs under `.conductor/evidence/` are intentionally left uncommitted.

## Findings addressed

| Finding | File(s) | Fix |
| --- | --- | --- |
| R2-F1 Medium — fail-open on a positive metadata-only total | `scripts/audit-pnpm.mjs`, `scripts/audit-pnpm.test.mjs` | When neither `advisories` nor `vulnerabilities` is present, `evaluatePnpmAudit` now scans every positive `metadata.vulnerabilities` counter (including `total`) and throws `pnpm audit metadata-only report declares N <key> vulnerabilities with no advisory details; refusing to pass`. Zero-only metadata reports still pass, and parsed medium-only reports with `total: 1` still pass. The misleading `METADATA_NON_SEVERITY_KEYS` comment now states that non-severity counters are only ignored when an advisory map exists. |
| R2-F2 Low — native-smoke diagnostics inaccurate | `e2e/README.md` | README now separates pre-attach (startup, migration) failures from post-attach (IPC, validation) failures, states that no failure screenshot exists after attach, lists all four log names (`app.log`/`app-retry.log`, `app-restart.log`/`app-restart-retry.log`), documents the retry seed restore, and only claims initial-load console coverage because R2-F3 makes it true. |
| R2-F3 Low — initial-load console errors missed | `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs` | `attachErrorCollectors(page, errors)` is attached as soon as the app page is found, before `waitForLoadState`. `connectToApp` then reloads the page with those listeners active, replaying the initial document load; entries collected before the reload are dropped so a replayed error is counted once. The caller no longer installs duplicate listeners. The helper is exported and unit-tested through a fake Playwright `on` surface. |
| R2-F4 Low — retry does not re-prove the v2 seed | `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs` | The post-seed v2 database is copied to `seed-v2-backup.db` in the artifact directory. Before a first-phase retry, `prepareRetryDatabase` copies that backup over the live DB, removes `-wal`/`-shm`, and asserts `SEED_SCHEMA_VERSION` (2) before relaunching. The restart retry keeps the migrated v3 database (and the prayer entry). Each attempt records its `seedSchema` in `result.startupAttempts`; `result.seed.backupPath` records the backup. |

## Regression proof

Focused probes (`node $env:TEMP/r2-probe.mjs`, log
`.conductor/evidence/phase-R2-probes.log`):

```text
metadata-only total 5 -> THROW: pnpm audit metadata-only report declares 5 total vulnerabilities with no advisory details; refusing to pass
metadata-only total 1 -> THROW: pnpm audit metadata-only report declares 1 total vulnerabilities with no advisory details; refusing to pass
metadata-only total 0 -> ok=true findings=0
medium-only npm v7 total 1 -> ok=true findings=1
empty vulnerabilities {} -> ok=true findings=0
empty advisories {} -> ok=true findings=0
empty object {} -> THROW: unrecognised pnpm audit report
```

Audit suite: 15/15 pnpm tests pass, including `accepts a metadata-only report
whose counters are all zero`, `fails closed on a positive metadata-only total
with no advisory details`, and the unchanged medium-only `total: 1` test.

Native-smoke harness suite: 18/18 tests pass, including:

- `error collectors record console and page errors emitted after attach` — the
  exported helper records a console error and a page error from the fake event
  surface and ignores non-error console messages.
- `retry preparation restores the v2 seed only for the first phase` — a
  simulated v3 live database plus stale `-wal`/`-shm` files is restored to
  schema 2 (recitation table gone, baseline row kept); the restart phase keeps
  schema 3 and returns `restored: false`.

Real native run (`pnpm native:smoke`, artifacts
`.conductor/evidence/native-smoke-2026-12-02T09-33-06-611Z/`):

```json
{
  "ok": true,
  "seed": { "schemaVersion": 2, "backupPath": ".../seed-v2-backup.db" },
  "startupAttempts": [
    { "phase": "first", "attempt": 1, "ok": true, "seedSchema": 2 },
    { "phase": "restart", "attempt": 1, "ok": true, "seedSchema": 3 }
  ],
  "firstRun": { "db": { "schemaVersion": 3 } },
  "errors": { "console": [], "pageErrors": [] },
  "cleanup": { "killed": true, "dataDirDeleted": true },
  "failure": null
}
```

The seed fact is recorded per attempt: the migration run starts at schema 2 and
the restart run stays at schema 3. Both phases passed on attempt 1, so the retry
path was not exercised by the real run; its restore/no-restore behavior is
covered by the unit test above.

## Gate

Run from the repository root at `f7429ad` on 2026-12-02.

| Command | Exit | Notes |
| --- | --- | --- |
| `pnpm verify` | 0 | versions `1.3.0` ×6; Biome 158 files; `tsc` clean; Vitest 36 files / 293 tests; audit 25/25; diff-coverage 21/21; native-smoke 18/18; Rust 173 core + 124 app + 6 integration |
| `pnpm audit:ci` | 0 | Cargo: 1 medium (`libsqlite3-sys` RUSTSEC-2026-0459), 0 high/critical/unknown; npm: 0 vulnerabilities |
| `pnpm test:ci` | 0 | Vitest coverage 36 files / 293 tests (58.65% lines); diff-coverage 21/21 |
| `pnpm native:smoke` | 0 | release build 54 s; schema 2 → 3; six Today rows; real `log_prayer`; restart read-back; console 0; page errors 0 |
| `git diff --check` | 0 | clean |

Logs: `.conductor/evidence/phase-R2-verify.log`,
`phase-R2-audit-ci.log`, `phase-R2-test-ci.log`,
`phase-R2-native-smoke.log`, `phase-R2-probes.log`,
`phase-R2-diff-check.log`.

Non-blocking output: the existing Tauri `.app` bundle-identifier warning and the
Vite chunk-size warning.

## Files changed

- `367d73f` — `scripts/audit-pnpm.mjs`, `scripts/audit-pnpm.test.mjs`
- `e895e94` — `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`
- `f7429ad` — `e2e/README.md`
- Verification commit — `conductor/tracks/20261202-ci-hardening/verification/phase-R2.md`

No product source, schema, command contract, UI, app version, or dependency
changed; Conductor state files were not modified; LF endings were preserved.

## Primary verification

Independent reproduction on 2026-12-02 at code head `db618eb` (the five R2
touch files are byte-identical to `753597f`):

- Focused Node suites: `node --test scripts/audit-pnpm.test.mjs scripts/native-smoke.test.mjs` -> 33/33 passed, 0 failed. This includes metadata-only positive/zero totals, the medium-only `total: 1` case, error-collector recording, retry restore, and restart no-restore.
- Full gate: `pnpm verify`, `pnpm audit:ci`, `pnpm test:ci`, `pnpm native:smoke`, `git diff --check` -> `SUMMARY verify=0 audit=0 testci=0 native=0 diff=0` in `.conductor/evidence/phase-R2-primary-gate.log`.
- `pnpm verify`: 293 Vitest tests, 303 Rust tests (124 app + 6 integration + 173 core), audit 25/25, diff-coverage 21/21, native-smoke 18/18.
- Native smoke artifact `native-smoke-2026-12-02T09-37-03-052Z/result.json`: seed schema 2 with baseline row; first attempt `seedSchema: 2`, restart attempt `seedSchema: 3`; no console errors; no page errors; killed true; dataDirDeleted true; failure null.
- Diff inspection confirmed only the five Touches files plus this evidence changed; no product, schema, command, UI, version, or dependency edits. `git diff --check` passed.

Accepted with this primary evidence. The live run did not need a retry; retry fidelity is proven by the focused unit test.
