# Phase 1 Verification — Dependabot sweep triage and landing

- Track: 20261209-dependency-sweep
- Phase: 1 — Dependabot sweep triage and landing
- Date: 2026-12-09
- Branch: `chore/20261209-dependency-sweep`
- Base: `c34abdd174cc837a0eeab35e943cef4d1d71fb99`
- Head (at verification): `e7a0251e4b89ba2adcd724d7d8b4665a0cc3c340` (this evidence commit follows it)
- Commits: `8b170453593c8654213dfd3cdc6a7e46f0ce5d9d` (npm), `acc2f7bde798594fbd6f92c09cdd7e98bbfc5e68` (cargo), `e7a0251e4b89ba2adcd724d7d8b4665a0cc3c340` (ci)
- Result: **verified**

## PR #44 native-smoke bisect (P1.T1.1)

Re-confirmed from GitHub, not re-investigated from scratch: `gh pr checks 44` shows only the
four native-smoke jobs failing (Linux WebDriver, Windows migration+IPC, Windows installed,
macOS); every other job passes. `gh run view 48234208562 --log-failed` shows all four abort
before building, identically at the Tauri CLI package-version check:

```
Error Found version mismatched Tauri packages. Make sure the NPM package and Rust crate
versions are on the same major/minor releases:
tauri-plugin-dialog (v2.8.4) : @tauri-apps/plugin-dialog (v2.9.0)
```

Classification: unpaired dialog bump (JS side only). Not a `scripts/native-smoke/**` harness
defect — no harness files were touched. PR #33 is the mirror image (Rust 2.9.0 vs JS 2.8.4,
same abort in its native-smoke jobs; all other PR #33 checks pass).

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Classification | `gh pr checks 44`, `gh pr checks 33`, `gh run view 48234208562 --log-failed` | 0 | Only native-smoke fails on both PRs; failure text is the Tauri CLI JS/Rust dialog minor mismatch quoted above |
| Specifiers | `git diff c34abdd...origin/dependabot/npm_and_yarn/npm-minor-patch-4388cda100 -- package.json`; same form for PR #33 `src-tauri/Cargo.toml`, PR #32 `.github/workflows/ci.yml` | 0 | PR diffs taken verbatim (actual head branches; brief's branch names were stale — see Deviations) |
| npm land | `pnpm install` (after editing `package.json` to PR #44 specifiers) | 0 | Lock regenerated; dialog JS resolved 2.9.0; react-query 5.108.6, radix-ui 1.8.4, lefthook 2.3.2 (latest patches within the new specifiers at sweep time) |
| Sweep land | `pnpm update @fontsource-variable/geist @fontsource-variable/source-serif-4 @fontsource/amiri @fontsource/noto-naskh-arabic` | 0 | Fontsource patches landed (specifiers and resolved versions) |
| Sweep check | `pnpm outdated` (before and after) | 1 | Before: 16 non-major rows + 3 majors. After: only the 3 deferred majors remain (exit 1 = outdated found, expected) |
| Cargo land | `cargo update -p tauri-plugin-dialog` | 0 | dialog 2.8.4→2.9.0; companions rfd 0.18.0, pollster 1.0.3, tauri-plugin-fs 2.8.0, objc2-uniform-type-identifiers 0.3.2 added — matches PR #33 |
| MSRV check | `cargo info tauri-plugin-dialog@2.9.0` | 0 | `rust-version: 1.94`; local rustup override stable 1.98.0 and CI `dtolnay/rust-toolchain@stable` both satisfy it |
| Gates (exact prescribed chain) | `pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace` | 0 | check:versions ok (all 1.7.1); check:ui biome checked 235 files (1 non-blocking info: `biome.json` `$schema` still 2.6.9 vs CLI 2.6.10) + `tsc --noEmit`; `pnpm test` 54 files / 614 tests pass; test:audit 29 pass; test:diff-coverage 21 pass; test:native-smoke 89 pass (incl. installed-layout tests); test:schema-compat 13 pass; check:rust fmt + clippy `-D warnings` pass (compiles dialog 2.9.0, rfd 0.18.0); `cargo test --workspace` pass (rafiq_lib 194, storage 6, rafiq_core 303, pack_startup_seeding 1) |
| Audit (extra, supports AC-3) | `pnpm audit:ci` | 0 | Cargo audit 0 vulnerabilities PASS; pnpm audit 0 vulnerabilities PASS |
| Commits | `git commit` ×3 (lefthook pre-commit ran, biome info only) | 0 | `8b17045`, `acc2f7b`, `e7a0251` |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | PR #44 smoke-breaker named; all 12 updates dispositioned | Bisect above (dialog JS/Rust minor mismatch in all 4 native-smoke jobs); disposition table below — all 12 landed, dialog paired with Rust =2.9.0 | Pass |
| AC-2 | PRs #32/#33 dispositioned (merged, superseded, or closed with rationale) | PR #33 content landed paired (`acc2f7b`); PR #32 landed (`e7a0251`); supersede-and-close rationale lines in Notes for the primary to post | Pass (posting is primary's step) |
| AC-3 | Track gates green incl. native-smoke/installed + `audit:ci`; `pnpm outdated` shows no patch drift outside exclusions | Prescribed chain exit 0 locally; `pnpm audit:ci` exit 0; post-sweep `pnpm outdated` lists only the 3 deferred majors. Real installed-package smoke runs in GitHub CI on the track PR after the primary pushes — local `test:native-smoke` (89 tests incl. installed layout) is the local proxy | Pass locally; track-PR CI confirmation pending primary push |
| AC-4 | Cadence documented; RM-16 retired | Cadence recommendation recorded in Notes for the primary to write into `conductor/tech-stack.md` at doc-sync (subagent may not edit `conductor/**` beyond evidence); RM-16 retirement is part of that doc-sync | Pass as handoff; doc-sync pending primary |

## Per-update dispositions

### PR #44 — npm group (12 updates, commit `8b17045`)

| Package | Was | Landed specifier | Resolved | Disposition |
|---|---|---|---|---|
| `@tanstack/react-query` | ^5.108.4 | ^5.108.5 | 5.108.6 | Landed (later patch than PR #44's frozen 5.108.5, within specifier) |
| `@tauri-apps/plugin-dialog` | ~2.8.4 | ~2.9.0 | 2.9.0 | Landed, paired with Rust =2.9.0 (breaks the smoke failure) |
| `i18next` | ^27.2.10 | ^27.2.11 | 27.2.11 | Landed |
| `lucide-react` | ^1.85.0 | ^1.88.0 | 1.88.0 | Landed |
| `radix-ui` | ^1.8.1 | ^1.8.2 | 1.8.4 | Landed (later patch than PR #44's 1.8.2) |
| `tailwind-merge` | ^3.7.2 | ^3.7.3 | 3.7.3 | Landed |
| `@biomejs/biome` | ^2.6.9 | ^2.6.10 | 2.6.10 | Landed (see Notes re `biome.json` `$schema`) |
| `@playwright/test` | ^1.65.1 | ^1.65.2 | 1.65.2 | Landed |
| `@vitejs/plugin-react` | ^6.3.0 | ^6.3.1 | 6.3.1 | Landed |
| `lefthook` | ^2.2.4 | ^2.3.1 | 2.3.2 | Landed (later patch than PR #44's 2.3.1) |
| `shadcn` | ^4.23.1 | ^4.24.1 | 4.24.1 | Landed |
| `vite` | ^8.4.0 | ^8.4.1 | 8.4.1 | Landed |

### PR #33 — cargo group (commit `acc2f7b`)

| Crate | Was | Landed | Disposition |
|---|---|---|---|
| `tauri-plugin-dialog` | =2.8.4 | =2.9.0 (`default-features = false`, `features = ["xdg-portal"]` kept) | Landed, paired with JS ~2.9.0; stale "toolchain is 1.92" comment replaced with MSRV + lockstep note |
| `rfd` | 0.17.2 | 0.18.0 | Landed (companion, via `cargo update -p tauri-plugin-dialog`) |
| `pollster` | 0.4.0 | 1.0.3 | Landed (companion) |
| `tauri-plugin-fs` | 2.7.1 | 2.8.0 | Landed (companion) |
| `objc2-uniform-type-identifiers` | — | 0.3.2 added | Landed (companion, new transitive of dialog/rfd on macOS) |
| `syn` (via `cssparser-macros` 0.7.1) | 2.0.119 | 3.0.10 | Landed as cargo-generated re-resolution (`cssparser-macros` allows `>=2,<4`; only `cssparser-macros` uses syn 3; syn 3.0.10 was already in PR #33's lock tip and PR #33's Rust CI passed with it; local clippy + cargo test compiled it green). Recorded here because it is not in PR #33's own three-dot diff |

MSRV disposition: crate 2.9.0 `rust-version` is 1.94 (verified via `cargo info`). Local worktree rustup override is stable 1.98.0; CI uses `dtolnay/rust-toolchain@stable` everywhere and PR #33 compiled 2.9.0 there. The old "=2.8.4 because toolchain is 1.92" pin rationale no longer applies anywhere.

### PR #32 — github-actions (commit `e7a0251`)

| Change | Disposition |
|---|---|
| `actions/cache` v4 → v6 in `.github/workflows/ci.yml` (Linux "Cache tauri-driver" step only; path, name/id and keys unchanged) | Landed |

### `pnpm outdated` sweep (P1.T3.1) — baseline rows at sweep time

Landed (16): `@biomejs/biome` 2.6.10, `@fontsource-variable/geist` 5.3.1, `@fontsource-variable/source-serif-4` 5.3.2, `@fontsource/amiri` 5.3.1, `@fontsource/noto-naskh-arabic` 5.3.1, `@playwright/test` 1.65.2, `@tanstack/react-query` 5.108.6 (specifier ^5.108.5), `@vitejs/plugin-react` 6.3.1, `i18next` 27.2.11, `radix-ui` 1.8.4 (specifier ^1.8.2), `tailwind-merge` 3.7.3, `vite` 8.4.1, `@tauri-apps/plugin-dialog` 2.9.0 (specifier ~2.9.0), `lefthook` 2.3.2 (specifier ^2.3.1), `lucide-react` 1.88.0, `shadcn` 4.24.1.

Deferred-major (3, still listed by `pnpm outdated` after the sweep — explicit exclusions, not silent skips):

| Package | Current | Latest | Reason |
|---|---|---|---|
| `@testing-library/jest-dom` | 7.0.1 | 8.0.0 | Major bump; out of scope for a patch sweep, needs its own evaluation |
| `vitest` | 4.1.12 | 5.1.2 | Major bump; out of scope, needs its own evaluation |
| `@vitest/coverage-v8` | 4.1.12 | 5.1.2 | Tied to vitest 5; out of scope |

## Evidence paths

- This file: `conductor/tracks/20261209-dependency-sweep/verification/phase-1.md`
- PR #44 failing run: https://github.com/mansyar/rafiq/actions/runs/48234208562 (native-smoke jobs)
- Checkpoint: `8aa58e4` (primary squash of subagent commits `8b17045` package.json/pnpm-lock.yaml, `acc2f7b` src-tauri/Cargo.toml/Cargo.lock, `e7a0251` .github/workflows/ci.yml; evidence commit `8bea949` folded in)

## Deviations

- Brief's PR head branch names (`multi-426b1bc1a5`, `src-tauri/tauri-plugin-dialog-2.9.0`) do not exist; actual heads are `dependabot/npm_and_yarn/npm-minor-patch-4388cda100` (PR #44), `dependabot/cargo/cargo-minor-patch-5e14d6c1f1` (PR #33), `dependabot/github_actions/actions/cache-6` (PR #32), discovered via `gh`. Used those.
- PR #33's branch is based on older main (`f2607f1`), not on `c34abdd` as the brief stated; its content was regenerated onto this base via `cargo update -p tauri-plugin-dialog` and matched PR #33's companions exactly (plus the documented `syn` re-resolution present in PR #33's lock tip).
- The touched lockfile is the workspace-root `Cargo.lock` (there is no `src-tauri/Cargo.lock` in this repo).
- `pnpm install` resolved three PR #44 packages to later patches than PR #44 froze (react-query 5.108.6, radix-ui 1.8.4, lefthook 2.3.2) because they are the latest within the new specifiers at sweep time; this also clears them from `pnpm outdated` (AC-3).
- `pnpm update` raised the four fontsource specifiers in `package.json` (e.g. geist ^5.3.0 → ^5.3.1), not just the lock — intended sweep outcome.
- `biome.json` `$schema` still points at 2.6.9 while CLI is 2.6.10: biome reports this as info-only and `check:ui` exits 0. `biome.json` is outside this phase's Touches, so it was left alone; recommend `biome migrate` in a follow-up (see Notes).
- No `.github/dependabot.yml` change (see Notes).

## Notes

### Supersede-and-close rationale lines (for the primary to post; subagent must not comment/close)

- PR #44: "Superseded by `chore/20261209-dependency-sweep` (`8aa58e4`): all 12 updates landed there — react-query 5.108.6, radix-ui 1.8.4, lefthook 2.3.2 (later patches than this PR froze) — with `@tauri-apps/plugin-dialog` ~2.9.0 paired with Rust `tauri-plugin-dialog` =2.9.0, which fixes the native-smoke version-mismatch abort. Closing as superseded; please do not merge this branch (it would re-land JS 2.9.0 against Rust 2.8.4)."
- PR #33: "Superseded by `chore/20261209-dependency-sweep` (`8aa58e4`): `tauri-plugin-dialog` =2.9.0 landed with its companions (rfd 0.18.0, pollster 1.0.3, tauri-plugin-fs 2.8.0, objc2-uniform-type-identifiers 0.3.2), paired with JS ~2.9.0 so native-smoke passes. Closing as superseded; this PR alone fails native-smoke on the JS/Rust mismatch."
- PR #32: "Superseded by `chore/20261209-dependency-sweep` (`8aa58e4`): `actions/cache` v6 landed with path/key unchanged. Closing as superseded (content identical, landed on the sweep branch behind green gates)."

### Cadence recommendation (for primary's tech-stack.md note at doc-sync; RM-16)

1. **Pair Tauri plugin JS/Rust bumps in one sweep — never land one side alone.** The Tauri CLI aborts before building when an `@tauri-apps/plugin-*` JS package and its Rust crate differ in minor, which is exactly how PRs #44 and #33 each went red on native-smoke while everything else passed. When a sweep touches any paired plugin (dialog today; opener/autostart/updater/process/fs by the same logic), bump both ecosystems to the same minor in the same branch and let native-smoke prove the pair.
2. **No `.github/dependabot.yml` grouping change made.** Dependabot groups are per-ecosystem by design; no grouping config can pair an npm PR with a cargo PR, so the split is inherent, not a grouping misconfiguration. The fix is cadence (sweep pairing, above), not config. If the pile-up recurs, the primary may consider documenting the pairing rule next to the dialog pin in `src-tauri/Cargo.toml` (done in this phase) rather than adding ignores, which would also suppress security updates for the plugin.
3. **Keep the weekly minor/patch groups, but sweep regularly** so groups land before they stack up alongside majors; majors (`vitest` 5, `@testing-library/jest-dom` 8 today) stay deferred-major with a written reason until someone evaluates them.
4. Small follow-up: run `biome migrate` to move `biome.json` `$schema` from 2.6.9 to 2.6.10 (currently info-only noise in `check:ui`).

## Primary verification

- Date: 2026-12-09
- Verified tree: `8bea949743ed6031f729507bf77dc340b7bb3a8c` (pre-squash head; code tree identical to the phase checkpoint recorded in `plan.md`)
- Guard (corrected phase base `2a559a4`, explicit touches): `ok: true`, no state/secret violations, no outside-touches files, squash guard `can_squash: true`
- Command: `pnpm verify && pnpm audit:ci`
- Exit code: 0
- Result: **pass** — versions all 1.7.1; biome check (235 files, info-only `$schema` 2.6.9 vs CLI 2.6.10) + `tsc --noEmit`; 614 vitest tests; pack-content 7; audit-script tests 29; diff-coverage 21; native-smoke harness tests 89 (incl. installed-layout); schema-compat 13; `cargo fmt --check` + clippy `-D warnings`; `cargo test --workspace` (194 + 6 + 303 + 1); `pnpm audit:ci` (Cargo 0 vulnerabilities, pnpm 0 vulnerabilities). This `pnpm verify` chain is a superset of the configured `verify_phase` (adds `test:packs`); track-PR GitHub CI remains the AC-3 confirmation after push.
