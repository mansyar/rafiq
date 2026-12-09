# Phase 1 Verification — Versions, changelog, baseline docs

- **Track:** `20261209-release-170` — Ship v1.7.0 "Signed Content Packs and Mihrab" release
- **Phase:** 1 — Versions, changelog, baseline docs
- **Date:** 2026-12-09
- **Branch:** `t3/6c770d31`
- **Base commit:** `f76ea723ae718719c16a40215c67ce3cdc0659fc`
- **Head commit (task commits):** `bfbe47fda3213bc25748afb9b35be5036615d4a5`
  - `85c6aff` — `chore(release): bump all version surfaces to 1.7.0` (P1.T1)
  - `3a4e66c` — `docs(changelog): promote Unreleased to 1.7.0 Signed Content Packs and Mihrab` (P1.T2)
  - `bfbe47f` — `docs(conductor): record 1.7.0 shipped baseline in tech-stack.md` (P1.T3)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Gate (static + unit + audit + native + Rust) | `pnpm verify` | 0 | `check:versions` printed `{"package":"1.7.0","tauri":"1.7.0","app":"1.7.0","core":"1.7.0","lock":["1.7.0","1.7.0"],"ok":true}`; Biome checked 231 files clean; `tsc --noEmit` clean; Vitest 54 files / 614 tests passed; `test:packs` 7 passed; `test:audit` 29 passed (incl. the release-workflow `releaseBody` / tauri-action v1 guards); `test:diff-coverage` 21 passed; `test:native-smoke` 79 passed; `test:schema-compat` 13 passed; `cargo fmt --all --check` and workspace Clippy `-D warnings` clean (compiled as `rafiq-core v1.7.0` / `rafiq v1.7.0`); `cargo test --workspace`: 194 app + 0 main + 6 storage integration + 299 `rafiq-core` tests passed, doc-tests 0. |
| Changelog extraction (read-only simulation of `release.yml` lines 81–103) | `node -e '<indexOf ## [1.7.0] slice to next \n## [ check>'` | 0 | `HAS_170=true`, `LINES=15`, `HAS_CODENAME=true`, `HAS_161=false` (no leak from the `[1.6.1]` section), `HAS_PR35/HAS_PR3637/HAS_PR38/HAS_PR39=true`, schema-v4/56-command restatement present, `RELEASE_NOTES_EXISTS=false` (no file written). |
| Lockfile scope check | `git diff -- Cargo.lock package.json src-tauri/Cargo.toml crates/rafiq-core/Cargo.toml src-tauri/tauri.conf.json` (before commit) | 0 | Exactly six version lines changed `1.6.1 → 1.7.0`; in `Cargo.lock` only the `rafiq` and `rafiq-core` version lines changed, no cargo command was run to rewrite the lock. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | All six version values read `1.7.0`; `pnpm verify` (incl. version-check) passes. | `check:versions` output in the commands table (`ok: true`, all `1.7.0`); manifests `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `Cargo.lock` entries; full `pnpm verify` exit 0. | verified |
| AC-2 | `CHANGELOG.md` has a dated `[1.7.0]` section with the **Signed Content Packs and Mihrab** codename, PR #35–#39 summaries, and the schema/contract/signing restatement; `[Unreleased]` is empty. | `CHANGELOG.md`: fresh empty `## [Unreleased]` directly above `## [1.7.0] - 2026-12-09`; summary line carries the codename; PR #35 signed packs entry (kept/expanded from the former Unreleased entry), PR #36/#37 `daily-hijri` pack + `names.daily_hijri` EN/ID labels, PR #38 fail-closed `min_app_version` in `verify_contents` for quran/cities/daily-hijri, PR #39 Mihrab redesign (frozen shell, Today hero with live prayer countdown, harmonized Log/Calendar/Quran); closing paragraph restates SQLite schema v4, 56-command contract, unsigned OS binaries / signed updater artifacts. Release-body extraction confirmed by reading `.github/workflows/release.yml` lines 77–131 (slices between `## [<version>]` markers, exports `body`, passed as `releaseBody` to `tauri-apps/tauri-action@v1`) and by the read-only extraction simulation above; `release.yml` not edited. | verified |
| FR-3 | Dated v1.7.0 baseline note in `conductor/tech-stack.md` (version, 56 commands, schema v4, Mihrab shell/hero, signed packs quran/cities/daily-hijri), following the 1.6.0/1.6.1 release-note pattern. | `conductor/tech-stack.md`: `Note (2026-12-09)` for release `20261209-release-170` placed immediately after the 1.6.1 note in the Updates/release area, recording version 1.7.0, schema v4, 56 commands, signed packs `quran`/`cities`/`daily-hijri` with PR #38 `min_app_version` enforcement, and the PR #39 Mihrab shell/Today hero; document not restructured. | verified |

## Evidence paths

- `conductor/tracks/20261209-release-170/verification/phase-1.md` (this file)
- `CHANGELOG.md` — `[1.7.0] - 2026-12-09` section (lines 10–24 after the edit)
- `conductor/tech-stack.md` — dated 2026-12-09 baseline note after the 1.6.1 note

## Deviations

None. Only the files listed under the phase `Touches` were changed, plus this evidence file. No application code, schema, IPC, or signing-configuration changes (NFR-1); `release.yml` was read but not edited.

## Notes

- `pnpm verify` was run synchronously in the foreground exactly as written, before the task commits were grouped; the commits contain the identical file contents that were verified.
- The signed baseline packs carry `min_app_version` `1.6.1`, which remains ≤ `1.7.0`; the pack `verify` tests that use 1.6.1 equal-version fixtures pass at 1.7.0 (equal becomes lower), as their comments anticipate.
- Commits were not pushed, per the phase brief.

## Primary verification

- **Verifier:** primary agent (independent re-run, 2026-12-09T11:06+11:00)
- **Guard:** `.conductor/scripts/phase_guard.py` is absent from this repository (skill-referenced path does not exist); manual equivalent applied — `git status --short` clean, phase commits `85c6aff`, `3a4e66c`, `bfbe47f`, `4b3edc2` confined to the phase `Touches` list plus this evidence file.
- **Command:** `pnpm verify` — exit 0 (identical results: version-check all `1.7.0` `ok:true`; Biome 231 files; Vitest 54 files / 614 tests; packs 7; audit 29; diff-coverage 21; native-smoke 79; schema-compat 13; cargo fmt/clippy clean; cargo tests 194 + 6 + 299).
- **Checkpoint:** task commits recorded as-is under a git note on `4b3edc2` (squash-or-record); not pushed.
