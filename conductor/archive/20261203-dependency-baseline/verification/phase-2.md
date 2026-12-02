# Phase 2 Verification — Record the Deferrals in Dependabot

- **Track:** `20261203-dependency-baseline` — Triage the Dependabot Queue and Pin the Dependency Baseline
- **Phase:** 2 — Record the Deferrals in Dependabot
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-dependency-baseline`
- **Base commit:** `1d9a84756a04e516848896073cb046ea3345a071`
- **Head commit:** `8e7240496771e62f434799bcf832bed6c48bd9a4`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `python .conductor/evidence/dependency-baseline-2026-12-03/phase-2-check-dependabot.py` | 0 | PyYAML 6.0.2 parsed `.github/dependabot.yml`; assertions confirmed both ignore rules and every preserved field |
| static | `cargo tree -i jiff@1.1.0` | 0 | `warning: nothing to print` — no workspace crate selects jiff 1.x |
| static | `rg -n "tauri-apps/tauri-action" .github/workflows/release.yml` | 0 | Single match at `release.yml:102`: `uses: tauri-apps/tauri-action@v0` |
| static | `rg -n "download-artifact@v7" .github/workflows` | 1 | No matches (expected; v7 remains absent) |
| gate | `pnpm verify` | 0 | Full chain passed: versions, Biome, tsc, Vitest 36/293, audit 25, diff-coverage 21, native-smoke 18, Rust fmt/Clippy, Cargo 303 tests |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | `.github/dependabot.yml` contains documented ignore entries for `jiff` major and `tauri-apps/tauri-action` major | PyYAML parse plus assertions passed. The Cargo entry carries `jiff` `>=1.0.0`; the GitHub Actions entry carries `tauri-apps/tauri-action` `>=1`. Each rule has an adjacent comment naming the blocker/revisit condition. | pass |
| AC-6 | No workspace crate resolves `jiff 1.x`; `release.yml` still uses `tauri-action@v0` | `cargo tree -i jiff@1.1.0` printed `warning: nothing to print`. `release.yml:102` still uses `tauri-apps/tauri-action@v0`. The pre-existing inactive `Cargo.lock` metadata entry is unchanged. | pass |

## Ignore Rules (quoted from `.github/dependabot.yml`)

Cargo entry:

```yaml
    # jiff 1.x is deferred: adhaan 0.3.0 still requires jiff 0.2, and the app
    # uses `jiff::Zoned`, which jiff 1.x removed. Revisit when adhaan supports
    # jiff 1.
    ignore:
      - dependency-name: "jiff"
        versions:
          - ">=1.0.0"
```

GitHub Actions entry:

```yaml
    # tauri-apps/tauri-action v1 is deferred to the 1.5.0 release track: it
    # renames inputs and changes release asset naming and `latest.json` URLs,
    # which only a real tagged release can validate.
    ignore:
      - dependency-name: "tauri-apps/tauri-action"
        versions:
          - ">=1"
```

## Preserved Sections

The read-only YAML assertions confirmed the rest of the file is unchanged:

- `version: 2`.
- Three `updates` entries in order: `npm`, `cargo`, `github-actions`; each with `directory: "/"`.
- Weekly Monday schedule on all three entries (`interval: weekly`, `day: monday`).
- `open-pull-requests-limit: 5` on all three entries.
- Commit-message prefixes `deps`, `deps`, `ci`.
- The three groups (`npm-minor-patch`, `cargo-minor-patch`, `actions-minor-patch`), each with `applies-to: version-updates`, `update-types: [minor, patch]`, and `patterns: ["*"]`.
- No group was removed, renamed, or re-scoped; `npm` has no `ignore` key.

Quoted structure shared by all three entries:

```yaml
    schedule:
      interval: weekly
      day: monday
    open-pull-requests-limit: 5
    commit-message:
      prefix: <deps|deps|ci>
    groups:
      <ecosystem>-minor-patch:
        applies-to: version-updates
        update-types:
          - minor
          - patch
        patterns:
          - "*"
```

## Deviations

- None in tracked files. Phase 2 changed only `.github/dependabot.yml`. The PyYAML assertion script and captured logs live under the permitted `.conductor/evidence/` directory and are not committed (that path is ignored).

## Notes

- `pnpm verify` totals: Biome checked 160 files with no fixes; `tsc --noEmit` clean; Vitest 36 files / 293 tests; audit parser 25 tests; diff-coverage parser 21 tests; native-smoke self-tests 18 tests; Rust `cargo fmt --all --check` and Clippy `-D warnings` clean; Cargo workspace 303 tests (124 app unit, 6 integration, 173 `rafiq-core`), 0 failed.
- `pnpm check:versions` inside the chain reported `{"package":"1.4.0","tauri":"1.4.0","app":"1.4.0","core":"1.4.0","lock":["1.4.0","1.4.0"],"ok":true}`.
- The two ignores are major-only: `jiff >=1.0.0` leaves 0.2 updates eligible, and `tauri-apps/tauri-action >=1` leaves v0 untouched. The existing minor/patch groups still batch routine updates.
- The Cargo ignore is necessary because `adhaan 0.3.0` requires jiff 0.2 and the app references `jiff::Zoned`, which jiff 1.x removed; the action ignore is necessary because v1's renamed inputs and asset/`latest.json` naming can only be validated by a real tagged release.
- Evidence artifacts: `.conductor/evidence/dependency-baseline-2026-12-03/phase-2-check-dependabot.py`, `phase-2-dependabot-parse.txt`, `phase-2-pnpm-verify.log`.

## Primary verification

- **Date:** 2026-12-03
- **Independent gate:** `pnpm verify` exited 0 at phase head `4577e6e`; log `.conductor/evidence/phase-2-primary-gate.log`.
- **Totals:** Biome checked 160 files with no fixes; tsc clean; Vitest 36 files / 293 tests; audit 25; diff-coverage 21; native-smoke 18; Rust 303 tests (124 app + 6 integration + 173 `rafiq-core`).
- **Diff scope:** `1d9a847..HEAD` changed only `.github/dependabot.yml` and this evidence file. The config diff adds exactly two `ignore` blocks and comments.
- **YAML parse:** `version: 2`; npm, cargo, and github-actions entries remain weekly on Monday with limit 5, prefixes `deps`/`deps`/`ci`, and all three `minor-patch` groups with `applies-to: version-updates`. Only cargo has the `jiff >=1.0.0` ignore and only github-actions has the `tauri-apps/tauri-action >=1` ignore; npm has none.
- **Deferrals confirmed:** `cargo tree -i jiff@1.1.0` prints nothing; `.github/workflows/release.yml:102` still uses `tauri-apps/tauri-action@v0`.
- **Scope:** no workflow, manifest, lockfile, product source, version, schema, or command change.

Result: **accepted**.
