# Release 1.5.0 — Quran and Prayer

## Summary

Packages the already-merged Quran bookmarks/notes/progress and prayer-preferences work as Rafiq 1.5.0, together with the merged `react-i18next` 18 baseline and the deferred `tauri-action` v1 upgrade. All six shipped version values move to 1.5.0; the changelog is finalized; the release workflow now uses `tauri-action@v1` and explicitly passes the extracted notes as `releaseBody`, preserving the pre-created release notes. Schema stays v4 and the Tauri contract stays at 46 commands. OS binaries remain unsigned; updater artifacts are signed by the existing tag-driven release workflow.

## Track

- Track: `20261203-release-150` — Release 1.5.0 - Quran and Prayer
- Type: chore
- Specification: [spec.md](conductor/archive/20261203-release-150/spec.md)
- Plan: [plan.md](conductor/archive/20261203-release-150/plan.md)
- Review: [review.md](conductor/archive/20261203-release-150/review.md)

## What happened

| Phase | Outcome |
| --- | --- |
| 1 — Release baseline | Six versions at 1.5.0; dated `[1.5.0] - 2026-12-03` notes; `react-i18next` 18.0.3 baseline; `tauri-action@v1`. |
| 2 — Release gate | Full gate, changed-line coverage, unsigned MSI/NSIS packaging, native smoke, schema v3→v4 compatibility, and 46-command contract passed. |
| R1 — Review fixes | Preserved extracted release notes through `releaseBody`; fixed evidence labels and tech-stack wording. |
| R2 — Review fixes | Guarded the output redirection/action placement; refreshed integrated evidence to the fixed head. |
| 3 — Archive and PR | This PR; track archived with `pr_url` and registry `[x]`. |
| 4 — Merge, publish, evidence | Post-merge: tag `v1.5.0`, verify three-OS assets/signatures, smoke the published installer, record archive evidence. |

## Requirements

- [x] FR-1 / AC-3 — `react-i18next` 18.0.3 with `i18next` 27.2.10; settings language-switch E2E passes.
- [x] FR-2 / AC-1 — all six shipped version values are 1.5.0.
- [x] FR-3 / FR-4 / AC-2 — dated 1.5.0 changelog with Quran, prayer, adhan, timezone, high-latitude, dependency, and unsigned-binary notes.
- [x] FR-5 / FR-6 / AC-4 — `tauri-action@v1`, no removed inputs, extracted notes passed as `releaseBody`, tag guard intact.
- [x] FR-7 / AC-5 — `verify`, audit, build, E2E, unsigned packaging, and native smoke exit 0.
- [x] FR-8 / AC-6 — changed-line coverage PASS; no coverage-relevant production lines changed.
- [x] FR-14 / AC-11 — schema v4; 46-command contract; v2→v4 and v3→v4 compatibility proven.
- [x] FR-15 — PR #18 merged at `e15b968`; no duplicate upgrade PR open.
- [ ] FR-9 / AC-7 — archive, registry `[x]`, and PR URL are completed by this PR; merge follows approval.
- [ ] FR-10 / AC-8 — tag `v1.5.0` and three-OS release workflow (Phase 4, after merge).
- [ ] FR-11 / FR-12 / AC-9 — installers, `latest.json`, and `.sig` assets (Phase 4).
- [ ] FR-13 / AC-10 — published Windows installer reports `Rafiq v1.5.0` (Phase 4).
- [ ] FR-16 / AC-12 — archived release URL, merge SHA, tag, and asset evidence (Phase 4).

## Verification

| Layer | Command | Result |
| --- | --- | --- |
| versions | `pnpm check:versions` | six 1.5.0 values, `ok:true`. |
| static | `pnpm check:ui` | Biome 179 files, 0 fixes; TypeScript clean. |
| unit | `pnpm test` | 429 Vitest across 43 files. |
| harnesses | `pnpm verify` | audit 28, diff-coverage 21, native-smoke 23, schema-compat 13. |
| Rust | `cargo test --workspace` | 154 app + 6 integration + 223 core; fmt/clippy clean. |
| audit | `pnpm audit:ci` | 0 Cargo, 0 npm advisories. |
| build | `pnpm build` | one adhan asset, 2,465.16 kB. |
| e2e | `pnpm e2e` | 58/58 across 11 specs. |
| packaging | `pnpm tauri build --config scripts/tauri-unsigned.json` | MSI 11.07 MiB; NSIS 8.52 MiB. |
| native smoke | `pnpm native:smoke` | `Rafiq v1.5.0`, v2→v4, six Today rows, real IPC log/bookmark, restart read-back. |
| compatibility | `pnpm native:compat` | v3→v4; 4 prayers and 11 settings preserved. |
| coverage diff | `pnpm coverage:diff --base e15b968...` | PASS; no coverage-relevant changes. |

## Review

- Verdict: **PASS** after 3 rounds
- Findings: 1 High + 3 Low, all fixed; 0 open
- Overrides: none
- Round 1 found that v1 would blank the pre-created notes; R1 fixed it and added a guard. Round 2 closed the remaining Low test-rigor and evidence-head gaps in R2.

## Deviations and risks

- OS binaries are unsigned by design; SmartScreen/Gatekeeper warnings may appear. Updater artifacts are signed by the release workflow.
- One render-heavy log test uses a 15 s timeout because V8 coverage instrumentation exceeded the 5 s default on this machine; assertions are unchanged.
- Phases 3–4 are post-review/post-merge release operations by design. Their evidence is recorded after publication.
- `tauri-action@v1` asset and `latest.json` naming can only be fully validated by the tagged release; a failure is fixed forward by deleting the failed tag/release and rerunning.

## Follow-ups

- Run Phase 4 after merge: tag `v1.5.0`, verify all release assets and signatures, install the published NSIS, confirm `Rafiq v1.5.0`, and commit release evidence to the archive.
- Future work: backup/restore, accessibility, command palette, macOS/Linux packaged smoke, and the deferred test-stack majors.

## Rollback

Before merge:

```bash
git checkout main
git branch -D chore/20261203-release-150
```

After merge but before tagging:

```bash
git revert -m 1 <merge-sha>
```

If `v1.5.0` is published, prefer a follow-up patch release; deleting a published tag or clamping update metadata can strand installed clients. The schema is unchanged (v4), so database rollback is not required.
