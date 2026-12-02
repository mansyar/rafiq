# Integrated Verification - CI Hardening

- Track: `20261202-ci-hardening`
- Branch: `chore/20261202-ci-hardening`
- Base: `a3eb47d634f905edbe0a5e5ea519f96844142677`
- Verified code/documentation HEAD: `5693f48`
- Accepted state HEAD: `276bce4`
- Final reviewed code HEAD: `db618eb`
- Post-review verification HEAD: `bd75703`
- Date: 2026-12-02
- Result: **passed**

## Final gate

Run from the repository root on 2026-12-02. The final gate log is
`.conductor/evidence/phase-5-primary.log`; phase 5's original run is
`.conductor/evidence/phase-5-gate.log`.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | six versions `1.3.0`; Biome 158 files; `tsc` clean; Vitest 36 files / 293 tests; audit 20/20; diff-coverage 19/19; native-smoke 13/13; Clippy `-D warnings`; Rust 173 core + 124 app + 6 integration |
| `pnpm test:ci` | 0 | Vitest coverage 293 tests; 19/19 parser tests |
| `pnpm build` | 0 | `tsc` + Vite production build |
| `pnpm e2e` | 0 | Playwright 46 tests in 9 specs |
| `pnpm audit:ci` | 0 | Cargo 1 medium (`libsqlite3-sys`, RUSTSEC-2026-0459), 0 high/critical/unknown; npm 0 advisories |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | `Rafiq_1.3.0_x64_en-US.msi` 10.04 MiB; `Rafiq_1.3.0_x64-setup.exe` 7.50 MiB; unsigned |
| `pnpm native:smoke` | 0 | schema v2 -> v3; six Today rows; real IPC; prayer-log write; restart read-back; cleanup true |
| `git diff --check` | 0 | clean |

Version proof:

```text
$ node -e "const p=require('./package.json'),t=require('./src-tauri/tauri.conf.json'); console.log(p.version, t.version)"
1.3.0 1.3.0
```

No `[1.4.0]` changelog or release metadata was added.

## Native boundary proof

At `.conductor/evidence/native-smoke-2026-12-02T08-30-00-929Z`:

- Seed: schema version 2, tables `meta`, `prayer_log`, `settings`, no
  `recitation`; one baseline prayer-log row.
- First run: `Rafiq v1.3.0`, Fajr/Sunrise/Dhuhr/Asr/Maghrib/Isha rows for
  `Australia/Melbourne`, schema version 3 with `recitation` present, and a new
  `log_prayer` row written through real Tauri IPC.
- Restart: same exe and data directory; `get_prayer_log` returned both rows;
  schema remained 3.
- No console or page errors. `killed=true`, `dataDirDeleted=true`.
- The seeded persistence regression (temporary suppression of the insert in
  `log_prayer_impl`) failed with
  `get_prayer_log must return the newly logged entry`; the regression was
  reverted and never committed.

## Verification coverage matrix

| Requirement | Evidence | Status |
| --- | --- | --- |
| FR-1 Rust advisories | `pnpm audit:ci` exit 0; only medium `libsqlite3-sys` | passed |
| FR-2 npm advisories | npm audit 0; `pnpm audit --json` 0 in every band | passed |
| FR-3 Cargo gate | `scripts/audit-cargo.mjs` + 20 audit tests; high/unknown fixtures exit 1 | passed |
| FR-4 npm gate | `scripts/audit-pnpm.mjs`; high fixture exits 1; `audit:ci` exit 0 | passed |
| FR-5 Dependabot | `.github/dependabot.yml` parses, npm + cargo + github-actions weekly | passed |
| FR-6 TS diff coverage | lcov parser + 19 parser tests; uncovered `src/coverage-probe.ts` 0/1 exit 1 | passed |
| FR-7 Rust diff coverage | Cobertura parser; uncovered probe 0/3 exit 1 | passed |
| FR-8 Native smoke | v2 seed -> v3, real IPC, Today rows, restart persistence | passed |
| FR-9 Workflow hygiene | `contents: read`, PR-only cancel-in-progress, per-job timeouts; release keeps write | passed |
| FR-10 Local commands | `test:audit`, `audit:ci`, `test:ci`, `test:diff-coverage`, `coverage:diff`, `test:native-smoke`, `native:smoke` | passed |
| FR-11 Negative controls | Phase 2 audit fixtures; Phase 3 TS/Rust probes; Phase 4 persistence regression | passed |
| FR-12 Documentation | README/workflow/tech-stack/E2E/changelog updated; no mock-only claim | passed |
| NFR-1 No behavior change | 34-command contract tests, schema v3 tests, native UI/IPC/persistence all pass | passed |
| NFR-2 Deterministic clean path | repository wrappers and parsers, pinned actions, no floating local installs | passed |
| NFR-3 Refresh full gate | full gate above at `5693f48` | passed |
| NFR-4 Native cleanup | Windows-only; unsigned config; process tree killed; temp data deleted; no repo data | passed |
| NFR-5 No silent skips | deleted/pure-rename/test/non-code ignored intentionally; new uncovered file fails closed; tray exclusion printed | passed |
| NFR-6 Diagnostics | actionable parser output; artifacts uploaded on failure; no secrets committed | passed |
| NFR-7 Read-only CI | `ci.yml` and `e2e.yml` `contents: read`; only release writes | passed |
| NFR-8 Time budget | local native smoke ~79 s; CI timeouts 30/15/5 min | passed |
| NFR-9 No runtime dependency | only dev/CI scripts; `node:sqlite` built in; Playwright already present | passed |
| AC-1 Cargo high fails | Phase 2 high and unknown fixtures exit 1; clean exits 0 | passed |
| AC-2 npm high fails | Phase 2 high fixture exits 1; clean exits 0 | passed |
| AC-3 Dependabot | valid version 2 config with all three ecosystems | passed |
| AC-4 TS uncovered fails | Phase 3 probe 0/1 exit 1; parser covered case passes | passed |
| AC-5 Rust uncovered fails | Phase 3 probe 0/3 exit 1; parser covered case passes | passed |
| AC-6 Migration/IPC/restart | native result artifacts above | passed |
| AC-7 Seeded regression fails | Phase 4 negative-control artifact `ok=false`; restored `ok=true` | passed |
| AC-8 Workflow policy | YAML parses; permissions/concurrency/timeouts asserted | passed |
| AC-9 Full gate | all eight commands exit 0 | passed |
| AC-10 Local reproducibility | commands and parser/decision tests in `verify` | passed |
| AC-11 Documentation | five documents updated; stale counts/matrix removed | passed |
| AC-12 No 1.4.0 | version proof `1.3.0 1.3.0`; no 1.4.0 release metadata | passed |

## Notes and non-blocking observations

- Global frontend coverage is 56.12% statements / 58.65% lines. That is not the
  gate: the enforced rule is 80% of changed executable lines, and this track
  changes no product TypeScript. The global number is reported for transparency.
- The one known Rust advisory is medium and is printed without failing.
- `src-tauri/src/tray/runtime.rs` is the documented policy exclusion for the
  manual tray boundary; the gate prints it.
- CI job behavior is proven by local YAML parsing and structural assertions.
  Hosted GitHub Actions execution begins with the PR.

## Post-review verification

The full final gate was rerun after the review fixes at code HEAD `db618eb`
(review/docs HEAD `bd75703`). Log:
`.conductor/evidence/post-review-ci-hardening.log`.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | 293 Vitest; 303 Rust (124 app + 6 integration + 173 core); audit 25/25; diff-coverage 21/21; native-smoke 18/18 |
| `pnpm build` | 0 | production bundle built |
| `pnpm e2e` | 0 | 46 Playwright tests |
| `pnpm audit:ci` | 0 | Cargo 0 high/critical, one medium `libsqlite3-sys`; npm 0 |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | MSI 10,530,816 bytes; NSIS 7,863,943 bytes; no `.sig` |
| `pnpm native:smoke` | 0 | seed v2 -> v3; real IPC; prayer log survived restart; console 0; page errors 0; cleanup true |
| `git diff --check` | 0 | clean |

Native artifacts:
`.conductor/evidence/native-smoke-2026-12-02T09-47-19-762Z`.

Hosted action tags checked through the GitHub API: `actions/checkout@v7`,
`actions/upload-artifact@v7`, `actions/download-artifact@v7`,
`pnpm/action-setup@v6`, and `actions/setup-node@v7` all resolve.

Review verdict at the post-review state: **PASS**, 3 rounds, 9 findings fixed,
no overrides.
