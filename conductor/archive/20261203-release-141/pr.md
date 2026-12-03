# Release 1.4.1 — Security Baseline

## Summary

Packages the already-merged dependency security baseline as Rafiq 1.4.1. No product, schema, command, UI, or feature changes: the six shipped version values move to 1.4.1 and the changelog records the dependency baseline, the deferred `jiff` 1.0 and `tauri-action` v1 majors, and the unchanged schema/command contracts. OS binaries remain unsigned; updater artifacts are signed by the existing tag-driven release workflow.

## Track

- Track: `20261203-release-141` — Release 1.4.1 - Security Baseline
- Type: chore
- Specification: [spec.md](conductor/archive/20261203-release-141/spec.md)
- Plan: [plan.md](conductor/archive/20261203-release-141/plan.md)
- Review: [review.md](conductor/archive/20261203-release-141/review.md)

## What happened

| Phase | Outcome |
| --- | --- |
| 1 — Version metadata and changelog | Six values at 1.4.1; dated `[1.4.1] - 2026-12-03` Security Baseline notes. |
| 2 — Pre-release verification | Full gate, build, E2E, audit, unsigned packaging, native smoke, and real 1.4.0 data compatibility passed. |
| R1/R2 — Review fixes | Evidence provenance and tracked compatibility driver hardened; the driver now fails closed without startup evidence. |
| 3 — Archive and release PR | This PR. |
| 4 — Merge, publish, evidence | Post-merge: tag `v1.4.1`, verify three-OS assets/signatures, smoke the published installer, record archive evidence. |

## Requirements

- [x] FR-1 / AC-1 — all six shipped version sources are 1.4.1.
- [x] FR-2 / AC-2 — dated 1.4.1 changelog with an accurate dependency-security summary and no stale version claim.
- [x] FR-3 — `jiff` 1.0 and `tauri-action` v1 deferrals documented with reasons.
- [x] FR-4 / AC-3 — release-notes extraction boundary reproduced; tag guard runs on publication.
- [x] FR-5 / AC-4 — full pre-release gate and packaging chain exit 0.
- [x] FR-6 / AC-5 — archive, registry `[x]`, metadata complete with this PR URL (Phase 3 completion commit).
- [ ] FR-7 / AC-3 — tag `v1.4.1` and version match (Phase 4, after merge).
- [ ] FR-8 / AC-7 — NSIS, DMG, AppImage/deb/rpm, `latest.json`, and `.sig` assets (Phase 4).
- [x] FR-9 — local unsigned binaries and absence of local updater signatures proven; signed artifacts are produced by the release workflow.
- [ ] FR-10 / AC-8 — published Windows installer reports `Rafiq v1.4.1` (Phase 4).
- [x] FR-11 / AC-9 — schema 3; a real 1.4.0 data directory opens unchanged.
- [ ] FR-12 / AC-10 — archived release evidence with release URL, tag, assets, merge SHA (Phase 4).
- [x] NFR-1..NFR-7 — no product behavior change, reproducible tracked checks, no secrets, accurate notes, merge-commit ordering, and rollback documented.

## Verification

| Layer | Command | Result |
| --- | --- | --- |
| versions | `node scripts/version-check.mjs` | six values 1.4.1, `ok:true`. |
| gate | `pnpm verify` | exit 0 — 161 Biome files, tsc clean, 293 Vitest, audit 25/25, diff-coverage 21/21, native-smoke 18/18, schema-compat 10/10, Rust 303 (173 core + 124 app + 6 integration), rustfmt/Clippy clean. |
| build | `pnpm build` | exit 0. |
| e2e | `pnpm e2e` | 46 Playwright tests passed. |
| audit | `pnpm audit:ci` | 0 Cargo and 0 npm vulnerabilities. |
| packaging | `pnpm tauri build --config scripts/tauri-unsigned.json` | MSI 10,547,200 bytes; NSIS 7,872,610 bytes; no updater artifacts. |
| native smoke | `pnpm native:smoke` | schema 2→3, real IPC, `Rafiq v1.4.1`, prayer log write, restart read-back, zero console/page errors. |
| compatibility | `pnpm native:compat` | schema 3 before/after; 4 prayer and 11 settings rows unchanged; startup evidence present; `ok:true`. |
| negative control | `node --experimental-sqlite scripts/schema-compat.mjs --wait-ms=0` | exit 1 with missing startup evidence, proving the compatibility gate fails closed. |
| whitespace | `git diff --check 2b59659..HEAD` | exit 0. |

## Review

- Verdict: **PASS** across 4 rounds.
- Findings: 5 fixed, 0 deferred — F1 stale evidence commits, F2 untracked compatibility driver, F3 fail-open driver, F4 plan EOF whitespace, F5 metadata progress counters.
- No overrides.

## Deviations and risks

- OS binaries are unsigned by design; SmartScreen/Gatekeeper warnings may appear. Updater artifacts are signed by the release workflow.
- `jiff` remains 0.2.46 because `adhaan` 0.3.0 requires it; `Cargo.lock` retains an inactive optional `jiff 1.1.0` entry that no workspace crate resolves.
- `tauri-action` remains v0; v1 is deferred to the next release preparation because its release-only input/asset/`latest.json` changes need a tagged workflow.
- `native:compat` is Windows-only and needs local 1.4.0 app data plus a built release executable; it is not part of CI.
- Phases 3–4 are post-review/post-merge release operations by design. Their evidence is recorded after publication.

## Follow-ups

- Run Phase 4 after merge: tag `v1.4.1`, verify all release assets and signatures, install the published NSIS, confirm `Rafiq v1.4.1`, and commit release evidence to the archive.
- Adopt `tauri-action` v1 during the next release preparation.
- Revisit `jiff` 1.x when `adhaan` supports it.

## Rollback

Before merge:

```bash
git checkout main
git branch -D chore/20261203-release-141
```

After merge but before tagging:

```bash
git revert -m 1 <merge-sha>
```

If `v1.4.1` is published, prefer a follow-up patch release; deleting a published tag or clamping update metadata can strand installed clients. The schema is unchanged (v3), so database rollback is not required.
