# Phase 2 — Audit Gates, Dependabot, and Workflow Hygiene

- Track: 20261202-ci-hardening — Harden CI, Security Gates, and Native Smoke
- Phase: 2 — Audit Gates, Dependabot, and Workflow Hygiene
- Date: 2026-12-02
- Branch: `chore/20261202-ci-hardening`
- Base: `149657cec059e83fae52d7fbf7b402a35e120373`
- Head: `445f7c8` (gate run); evidence file intentionally uncommitted
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Unit tests (direct) | `node --test scripts/audit-cargo.test.mjs scripts/audit-pnpm.test.mjs` | 0 | 20/20 pass |
| Gate | `pnpm verify` | 0 | Versions 1.3.0, Biome clean, `tsc` clean, vitest 36 files / 293 tests, audit gate tests 20/20, clippy `-D warnings`, Rust 173 + 6 + 124 tests |
| Audit tests | `pnpm test:audit` | 0 | 20/20 pass |
| Audit gate | `pnpm audit:ci` | 0 | Cargo: 1 medium (`libsqlite3-sys`, RUSTSEC-2026-0459), 0 high/critical/unknown; pnpm: 0 vulnerabilities |
| Workflow parse | `python %TEMP%\opencode\phase2-workflow-check.py <repo>` | 0 | PyYAML assertions for `ci.yml`, `e2e.yml`, `release.yml`, `dependabot.yml` all pass |

`cargo audit --json` itself still exits 1 for the accepted medium advisory; the
wrapper maps that result to exit 0 because it is below the blocking threshold.
That is the AC-1 contract (0 high/critical), not a suppressed failure.

## Tasks

| ID | Task | Status | Evidence |
| --- | --- | --- | --- |
| P2.T1 | Cargo audit severity gate | done | `scripts/audit-cargo.mjs`; severity from `advisory.severity` or CVSS v3.1/v4.0 vector; unknown blocks |
| P2.T2 | npm/pnpm audit severity gate | done | `scripts/audit-pnpm.mjs`; legacy `advisories` and npm v7 `vulnerabilities` shapes; metadata cross-check |
| P2.T3 | Dependabot for npm, Cargo, Actions | done | `.github/dependabot.yml`; weekly, `applies-to: version-updates` groups for minor/patch, limit 5 |
| P2.T4 | Workflow permissions, concurrency, timeouts | done | both workflows: `contents: read`, PR-only `cancel-in-progress`, job timeouts, blocking `audit` job |
| P2.T5 | Clean path and seeded failures | done | table below |

## Acceptance criteria

| ID | Criterion (phase scope) | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Refreshed lockfile exits 0 with 0 high/critical; high fixture fails | `pnpm audit:ci` exit 0 with 1 medium; `cargo-high.json` fixture exit 1 | passed |
| AC-2 | `pnpm audit --audit-level high` exits 0 on refreshed graph; high fixture fails | live run 0 advisories; `pnpm-high.json` fixture exit 1 | passed |
| AC-3 | Dependabot parses and declares npm, cargo, github-actions | PyYAML: version 2, all three ecosystems, weekly, grouped minor/patch | passed |
| AC-8 | Workflows parse; read-only permissions; cancel superseded PR runs; timeouts | PyYAML output below; release still `contents: write` | passed |
| FR-3 | Cargo gate fails high/critical, reports medium/low, unknown as high | live medium pass + negative fixtures | passed |
| FR-4 | Blocking npm audit CI check | `audit` job runs `pnpm test:audit` then `pnpm audit:ci`, no `continue-on-error` | passed |
| FR-5 | Dependabot npm/cargo/actions with grouped minor/patch | `.github/dependabot.yml` | passed |
| FR-9 | Least privilege, PR concurrency, timeouts | see Parsed workflow config | passed |
| NFR-6 | Actionable output, no secrets or local paths | findings print package, advisory id, severity, title (and URL for npm) | passed |
| NFR-7 | Read-only by default; only release holds `contents: write` | PyYAML: CI/E2E `contents: read`, release `contents: write` | passed |

## Negative controls

Fixtures live under the OS temp directory, are not committed, and are passed as
the optional fixture argument so the real audit tools are not invoked.

| Fixture | Injected condition | Command | Exit | Observed |
| --- | --- | --- | --- | --- |
| `cargo-high.json` | `severity: "high"` | `node scripts/audit-cargo.mjs <fixture>` | 1 | `[high] demo-crate RUSTSEC-9999-0001`; gate FAIL |
| `cargo-unknown.json` | no `severity`, no `cvss` | `node scripts/audit-cargo.mjs <fixture>` | 1 | `[unknown]`; gate FAIL (fail closed) |
| `pnpm-high.json` | high advisory in `advisories` map | `node scripts/audit-pnpm.mjs <fixture>` | 1 | `[high] demo-package 9001`; gate FAIL |

Test suite additionally covers critical severity in both evaluators, missing
report shapes, npm v7 shape with high and moderate, metadata/advisory mismatch,
and an error envelope from the package manager.

## Parsed workflow config

```text
ci.yml   permissions {"contents":"read"}  group ci-${{ github.workflow }}-${{ github.ref }}
         cancel-in-progress ${{ github.event_name == 'pull_request' }}
         timeouts rust 45, frontend 20, audit 15
e2e.yml  permissions {"contents":"read"}  group e2e-${{ github.workflow }}-${{ github.ref }}
         cancel-in-progress ${{ github.event_name == 'pull_request' }}
         timeouts e2e 30 (per matrix entry)
release  permissions {"contents":"write"} (unchanged)
dependabot version 2, weekly, npm + cargo + github-actions, limit 5, grouped minor/patch
```

The CI `audit` job installs `cargo-audit` through `taiki-e/install-action` (no
committed binaries) with `dtolnay/rust-toolchain@stable` and runs the gate tests
before the audits.

## Files changed

- `scripts/audit-cargo.mjs` (new)
- `scripts/audit-cargo.test.mjs` (new)
- `scripts/audit-pnpm.mjs` (new)
- `scripts/audit-pnpm.test.mjs` (new)
- `package.json` (`audit:ci`, `test:audit`, `verify`)
- `.github/dependabot.yml` (new)
- `.github/workflows/ci.yml`
- `.github/workflows/e2e.yml`
- `conductor/tracks/20261202-ci-hardening/verification/phase-2.md` (this file)

Commits: `8915bb3` (audit gates), `445f7c8` (Dependabot + workflow hygiene).

## Notes

- The plan's verification block lists `pnpm test:ci`; the Phase 2 brief is
  authoritative and specifies `pnpm test:audit` (the `test:ci` script arrives in
  Phase 3/5). Both the script name and the gate above follow the brief.
- Severity is derived from the CVSS vector only when RustSec omits `severity`.
  The live `RUSTSEC-2026-0459` advisory has a CVSS 4.0 vector and no severity
  field; it maps to medium (5.5) and is reported, not silently dropped.
- No app code, command contract, schema, version, runtime dependency, or signing
  configuration was touched.

## Primary verification

Independent rerun at HEAD `445f7c8` on 2026-12-02:

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | Biome clean, tsc clean, Vitest 36 files / 293 tests, audit tests 20/20, fmt/Clippy clean, Rust 124 + 6 + 173 |
| `pnpm test:audit` | 0 | 20/20 Node tests |
| `pnpm audit:ci` | 0 | Cargo 1 medium (`libsqlite3-sys RUSTSEC-2026-0459`, CVSS 4.0), 0 high/critical/unknown; pnpm 0 |
| PyYAML parse | 0 | `ci.yml`, `e2e.yml`, `release.yml` parse; permissions `contents: read`; PR-only cancellation; timeouts rust 45 / frontend 20 / audit 15, e2e 30 |
| `git diff --check` | 0 | clean |

Primary negative controls used fresh ignored fixtures under
`.conductor/evidence/neg-*.json`:

| Case | Exit | Observed |
| --- | --- | --- |
| Cargo high/CVSS-critical | 1 | `[critical] demo TEST-HIGH`; gate FAIL |
| Cargo missing severity and CVSS | 1 | `[unknown] demo TEST-UNK`; gate FAIL closed |
| pnpm high | 1 | `[high] demo 1`; gate FAIL |

Full log: `.conductor/evidence/phase-2-primary-gate.log`.
The primary squashes the phase commits into the checkpoint recorded in `plan.md`.
