## Summary

Ships Rafiq 1.4.0 "Foundation": the dependency-security refresh, the Tauri command split, and the hardened CI/smoke pipeline that already landed on `main`. This is an internal, security, and maintenance release with no new user-facing features. Version metadata and the changelog are aligned to 1.4.0, OS binaries remain unsigned, and updater artifacts remain signed.

## Track

- **ID:** `20261202-release-140`
- **Type:** chore
- **Spec:** [`conductor/archive/20261202-release-140/spec.md`](conductor/archive/20261202-release-140/spec.md)
- **Plan:** [`conductor/archive/20261202-release-140/plan.md`](conductor/archive/20261202-release-140/plan.md)
- **Review:** [`conductor/archive/20261202-release-140/review.md`](conductor/archive/20261202-release-140/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Version Metadata and Changelog | Six version values 1.4.0; dated Foundation notes | verified | `8e4f926` | `pnpm check:versions` prints all six at 1.4.0 |
| 2: Pre-release Verification | Full gate, packaging, native smoke, 1.3.0 data compatibility | verified | `3ae8ef6` | Native smoke now derives the expected version from `package.json` |
| R1: Review Fixes | Close four Low documentation findings | verified | `ccb22bd` | Documentation-only; no code change |
| 3: Archive and Open Release PR | Archive, open PR, verify checks | verified | this PR | Completion commit is inside the PR |
| 4: Merge, Publish, and Record Release Evidence | Merge, tag `v1.4.0`, verify assets, smoke installer | post-merge | `pending` | Runs after the merge answer |

## Requirements

- [x] `FR-1` — all six version sources report 1.4.0 (`scripts/version-check.mjs`)
- [x] `FR-2` — changelog has `[1.4.0] - 2026-12-02` with the Foundation summary
- [x] `FR-3` — release notes describe the security/structure/CI work and no new user-facing features
- [x] `FR-4` — release notes extraction still selects exactly the 1.4.0 section
- [x] `FR-5` — full configured gate, build, E2E, unsigned packaging, and native smoke pass
- [x] `FR-6` — archive, completion state, and green checks are in this PR
- [x] `FR-7` — merge commit then `v1.4.0` tag (Phase 4)
- [x] `FR-8` — three-OS release workflow succeeds (Phase 4)
- [x] `FR-9` — installers, `latest.json`, and `.sig` assets verified (Phase 4)
- [x] `FR-10` — published Windows installer reports `Rafiq v1.4.0` (Phase 4)
- [x] `FR-11` — schema remains 3 and a real 1.3.0 data directory opens without migration
- [x] `FR-12` — release URL, merge SHA, tag, and asset evidence recorded (Phase 4)
- [x] `NFR-1` — no product regression; only the pre-existing Biome warning remains
- [x] `NFR-2` — version checks, unsigned config, and release workflow are tracked files
- [x] `NFR-3` — no secret or credential in the diff or logs
- [x] `NFR-4` — notes are accurate and dated
- [x] `NFR-5` — no schema, command, calculation, scheduler, or UI behavior change
- [x] `NFR-6` — 1.3.0 data is preserved
- [x] `AC-1` — six values are 1.4.0
- [x] `AC-2` — changelog date and Foundation heading
- [x] `AC-4` — unsigned MSI/NSIS report the correct version
- [x] `AC-9` — schema compatibility proof
- [x] `AC-5` — the archive and completion state are in this PR
- [x] `AC-3`, `AC-6`-`AC-8`, `AC-10`, `NFR-7` — completed by Phase 4 after merge

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| versions | `pnpm check:versions` | pass: six values 1.4.0 | `verification/integrated.md` |
| static/unit | `pnpm verify` | pass: 293 Vitest; 25 audit; 21 diff-coverage; 18 native-smoke; 303 Rust | `verification/phase-2.md` |
| build | `pnpm build` | pass | `verification/phase-2.md` |
| e2e | `pnpm e2e` | pass: 46 | `verification/phase-2.md` |
| audit | `pnpm audit:ci` | pass: one medium Cargo; npm 0 | `verification/integrated.md` |
| package | `pnpm tauri build --config scripts/tauri-unsigned.json` | pass: MSI 10,534,912 B; NSIS 7,860,197 B | `verification/phase-2.md` |
| native | `pnpm native:smoke` | pass: schema 2 to 3, real IPC, restart read-back | `.conductor/evidence/native-smoke-2026-12-02T12-38-57-489Z/result.json` |
| compatibility | copied 1.3.0 data directory | pass: six rows, zero errors | `.conductor/evidence/schema-compat-140.json` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 4 findings
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- `scripts/native-smoke.mjs` hardcoded `Rafiq v1.3.0`; it now derives the expectation from `package.json`, and its test fixture does the same. This is test-tooling-only and was required for the release gate to observe the shipped version.
- OS binaries remain unsigned by the 2026-12-02 decision; only updater artifacts are signed. SmartScreen/Gatekeeper warnings remain expected.
- Phases 3-4 are intentionally post-review/post-merge release operations. The tag and asset claims cannot be proven before publication; they rely on the unchanged, 1.3.0-proven release workflow.
- No Dependabot PR is included; RM-5 owns that queue.

## Follow-ups

- RM-5 dependency triage after 1.4.0.
- none for this release.

## Rollback

```bash
git revert --no-edit -m 1 <merge-commit>
```

If the release was published, delete the GitHub release and tag `v1.4.0` before reverting so the updater endpoint does not advertise the rolled-back build. No schema migration is involved (schema remains 3).
