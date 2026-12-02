# Review: Release 1.4.0 - Foundation

- **Track:** `20261202-release-140`
- **Type:** chore
- **Branch:** `chore/20261202-release-140`
- **Range:** `5c4627f4abd28db55faf38bed1eae391ccd580db..acc9a66`
- **Date:** 2026-12-02
- **Verdict:** PASS

## Summary

The pre-release scope, six-way version alignment, changelog boundaries, 1.3.0 data compatibility, and release-workflow contract are correct. The code diff is limited to manifests, the changelog, smoke tooling, and Conductor documentation; no product, command, schema, or UI source changed. All four round-1 Low documentation findings are closed by Phase R1, and round 2 found no new defect. The track may proceed to the archive/PR and post-merge release phases.

## Verification

| Check | Result | Evidence |
| --- | --- | --- |
| `pnpm check:versions` | pass: all six values 1.4.0 | `{"package":"1.4.0","tauri":"1.4.0","app":"1.4.0","core":"1.4.0","lock":["1.4.0","1.4.0"],"ok":true}` |
| `pnpm verify` | pass: 293 Vitest; 25 audit; 21 diff-coverage; 18 native-smoke; 303 Rust | `verification/phase-2.md`, `verification/integrated.md` |
| `pnpm build` | pass | `verification/phase-2.md` |
| `pnpm e2e` | pass: 46 tests | `verification/phase-2.md` |
| unsigned `pnpm tauri build` | pass: MSI 10,534,912 B; NSIS 7,860,197 B | `verification/phase-2.md` |
| `pnpm audit:ci` | pass: one medium Cargo advisory; npm 0 | `verification/integrated.md` |
| `pnpm native:smoke` | pass: schema 2 to 3, six rows, real IPC, restart read-back | `.conductor/evidence/native-smoke-2026-12-02T12-38-57-489Z/result.json` |
| `git diff --check` | pass | review run |
| Diff scope | 8 files, 18 insertions, 11 deletions | review run |
| Product source diff | empty | review run |
| Storage diff versus `v1.3.0` | empty | review run |

## Requirements

| Requirement | Status | Evidence |
| --- | --- | --- |
| FR-1 six versions 1.4.0 | covered | `pnpm check:versions`; `version-check.mjs` |
| FR-2 dated 1.4.0 changelog | covered | `CHANGELOG.md:8-18` |
| FR-3 Foundation notes, no new user features | covered | `CHANGELOG.md:10-18` |
| FR-4 release notes extraction | covered | release workflow boundary logic exercised locally |
| FR-5 full pre-release gate | covered | `phase-2.md`, `integrated.md` |
| FR-6 archive/open PR | partial: Phase 3 by design | plan |
| FR-7 merge and tag | partial: Phase 4 by design | plan; `release.yml:50-65` |
| FR-8 three-OS release | partial: Phase 4 by design | `release.yml:101-117` |
| FR-9 asset/signature set | partial: Phase 4 by design | `release.yml:105-106` |
| FR-10 published installer smoke | partial: Phase 4 by design | `phase-2.md:35` |
| FR-11 1.3.0 data compatibility | covered | `phase-2.md:36,50-72`; empty storage diff |
| FR-12 release evidence | partial: Phase 4 by design | plan |
| NFR-1 no regression | covered | `pnpm verify` |
| NFR-2 version/tag parity | covered | `version-check.mjs`; `release.yml` |
| NFR-3 no secrets | covered | diff review |
| NFR-4 accurate notes | covered | changelog review |
| NFR-5 no schema/command change | covered | empty source diff; schema 3 |
| NFR-6 no 1.3.0 data loss | covered | compatibility artifact |
| NFR-7 release ordering | partial: Phase 4 by design | plan; 1.3.0 precedent |
| AC-1 versions 1.4.0 | covered | `pnpm check:versions` |
| AC-2 changelog date/Foundation | covered | `CHANGELOG.md` |
| AC-3 tag/version guard | partial: runs at tag push | `release.yml:50-83` |
| AC-4 unsigned correct-version bundles | covered | `phase-2.md:35` |
| AC-5 archive in PR | partial: Phase 3 | plan |
| AC-6 PR green | partial: Phase 3 | plan |
| AC-7 release assets | partial: Phase 4 | plan |
| AC-8 published installer version | partial: Phase 4 | plan |
| AC-9 schema compatibility | covered | `phase-2.md` |
| AC-10 release evidence | partial: Phase 4 | plan |

## Findings (round 1, all closed in Phase R1)

### F1 - Low - historical tech-stack note changed to 1.4.0

`conductor/tech-stack.md:169` now says the app "stays 1.4.0" inside the dated 2026-12-02 CI-hardening note. That note described the state during CI hardening, before this release track.

**Fix:** Restore 1.3.0 and attribute the bump to this track.

### F2 - Low - changelog omits CI permission, cancellation, and timeout work

The 1.4.0 CI bullet omits read-only workflow permissions, cancellation of superseded PR runs, and per-job timeouts, all of which shipped and are documented in `conductor/tech-stack.md:164-166`.

**Fix:** Append those three items to the CI bullet.

### F3 - Low - phase evidence cites pre-squash SHAs

`verification/phase-1.md:8,82,90` cites `6f73091`, `599d5c0`, `548d71c`, and `fedb59f`, which are not in `5c4627f..acc9a66`. `verification/phase-2.md:8,21` cites `fcf3f05`, also absent.

**Fix:** Cite the branch-visible squashed checkpoints (`8e4f926`, `3ae8ef6`) and note the pre-squash commits folded into them.

### F4 - Low - Phase 2 `Touches` omits the smoke-script fix

`plan.md:38` lists only `verification/phase-2.md`, but the phase also changed `scripts/native-smoke.mjs` and `scripts/native-smoke.test.mjs` after the version expectation was found hardcoded.

**Fix:** Add both paths to Phase 2 `Touches` and label them as the recorded deviation.

**Round 2 status:** F1-F4 are closed. The fix delta is documentation-only and introduced no new finding.

## Overrides

None.

## Plan Compliance

- Phases 1-2: verified.
- Phase R1: verified (F1-F4 closed).
- Phases 3-4: pending by approved design (post-review archive/PR, post-merge tag/publish).
- Tasks before Phase 3: 9/18 done.
- No scope expansion into Dependabot PRs, OS signing, features, schema, or UI.

## Out of Scope

- Dependabot upgrade queue (RM-5).
- OS code signing and notarization.
- 1.5.0 features.
- Changes to the release architecture.

## Debt

None recorded. Fix F1-F4 in Phase R1.

## Documentation Sync

`doc_sync: updated` at `acc9a66`.

## History

1. Round 1, 2026-12-02: PASS WITH FINDINGS, 0 Critical / 0 High / 0 Medium / 4 Low, completion permitted; F1-F4 required fixes under strict mode.
2. Round 2, 2026-12-02: PASS, 0 findings. F1-F4 closed; fix delta `fa1abb5..497e6e7` is documentation-only and no new defect was found.
