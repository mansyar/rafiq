# Phase 2 Verification — Ship 1.7.1 (local preparation)

- Track: 20261209-fix-installed-baseline — Fix installed-app startup panic and ship 1.7.1
- Phase: 2 — Ship 1.7.1
- Date: 2026-12-09
- Branch: `bugfix/20261209-fix-installed-baseline`
- Base commit: `1b0d862cdc001e09de75e1bd085b2841069ec624`
- Head commit: `5b47f85e03ea204644eeeaa85fa9db229ba3228a` (`chore(release): bump version to 1.7.1 and document 1.7.0 withdrawal`)
- Result: **verified (local gate)** after repair — first run failed at `pnpm native:smoke`, exposing a production startup panic (root cause below). A Phase 1 repair (commit `7382f4b`, evidence `.conductor/runs/20261209-fix-installed-baseline/phase-1-repair.md`) seeded the live Quran store before daily-hijri validation; primary-agent re-runs then passed `pnpm native:smoke` (exit 0) and `pnpm native:compat` (exit 0, derived v3 source — see re-verification section). CI-green (AC-5 post-merge) and published-installer smoke (AC-6) remain post-merge steps.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| versions | `pnpm check:versions` | 0 | `{"package":"1.7.1","tauri":"1.7.1","app":"1.7.1","core":"1.7.1","lock":["1.7.1","1.7.1"],"ok":true}` |
| release (read-only) | `gh release view v1.7.0 --json tagName,isDraft,name,createdAt,publishedAt,url` | 0 | `isDraft: true`, tagName `v1.7.0` — see draft evidence below |
| verify | `pnpm verify` | 0 | check:versions ok; Biome 232 files clean; vitest 614 passed (54 files); test:packs 7; test:audit 29; test:diff-coverage 21; test:native-smoke self-tests 79; test:schema-compat 13; cargo fmt + clippy `-D warnings` clean; `cargo test --workspace` 194 rafiq + 6 storage + 301 rafiq-core passed (incl. `workspace_fallback_is_test_or_debug_only`) |
| audit | `pnpm audit:ci` | 0 | Cargo and pnpm audits both 0 vulnerabilities — PASS |
| build | `pnpm build` | 0 | `tsc && vite build`, built in 7.80s (chunk-size warning only) |
| e2e | `pnpm e2e` | 0 | 76 passed (2.2m) |
| a11y | `pnpm test:a11y` | 0 | 21 passed (2.2m) |
| coverage (frontend) | `pnpm test:coverage` | 0 | 614 Vitest passed; Statements 80.19%, Lines 82.7% |
| coverage (rust) | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | 0 | `cargo-llvm-cov 0.9.0`; 194 + 6 + 301 tests passed; report written to `coverage/cobertura.xml` |
| coverage (diff) | `pnpm coverage:diff --base 1b0d862cdc001e09de75e1bd085b2841069ec624` | 0 | "Changed-line coverage: PASS - no coverage-relevant changes (threshold 80%)" — Phase 2 diff is version strings + changelog only |
| packaging (unsigned) | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Produced `src-tauri/target/release/bundle/msi/Rafiq_1.7.1_x64_en-US.msi` (11.51 MiB) and `bundle/nsis/Rafiq_1.7.1_x64-setup.exe` (9.35 MiB); bundle-identifier `.app` suffix + chunk-size warnings only. Nothing signed. |
| native smoke | `pnpm native:smoke` | **1** | FAIL (both internal attempts): "no http://tauri.localhost page appeared within 60000ms". App panics in setup — see root cause. Logs: `.conductor/evidence/native-smoke-2026-12-09T01-41-55-346Z/app.log`, `app-retry.log` (identical) |
| native compat | `pnpm native:compat` | **1** | FAIL: `ok: false` — "before schema version is 4, expected 3" (script reads the live `%APPDATA%\com.rafiqcompanion.app` database, already migrated to v4 on this host, but expects a legacy v3 source); "startup evidence missing: the app process was not observed alive"; no pre-migration snapshot. The not-alive process is consistent with the same setup panic. |

All named gate scripts exist in `package.json` (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, `native:smoke`, `native:compat`, `coverage:diff`, `test:coverage`) and were run synchronously to completion. `pnpm verify` already includes diff-coverage's prerequisite checks; the explicit `coverage:diff` run above satisfies the ≥80% changed-line gate.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| FR-4 | Version bumped to 1.7.1 everywhere; `[1.7.1]` changelog section records the fix and the v1.7.0 withdrawal | Six version values agree at 1.7.1 (`pnpm check:versions` exit 0); Cargo.lock diff limited to the two version lines (Cargo-regenerated via `cargo update -p rafiq -p rafiq-core`); CHANGELOG `[1.7.1] - 2026-12-09` above `[1.7.0]`; commit `5b47f85` | done (local preparation). Release/tag/publish remain post-merge primary-agent steps. |
| AC-3 | Production installed app starts without the workspace fallback; empty-store path panic-free | Phase 1 cfg-gate (`66453e1`) + repair seeding order (`7382f4b`); post-repair `pnpm native:smoke` exit 0 — packaged app launches and renders Today UI | verified (local packaged launch; published-installer smoke is AC-6 post-merge) |
| AC-4 | v1.7.0 remains drafted; tag untouched | `gh release view v1.7.0` (read-only): `isDraft: true` | verified |
| AC-5 (local) | Local gate green (`pnpm verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, ≥80% changed-line coverage, unsigned packaging + native smoke/compat) | All green in first run except smoke/compat; post-repair primary re-runs: `native:smoke` exit 0, `native:compat` exit 0 with derived v3 source (see re-verification). CI-green portion is post-merge | verified (local portion) |
| AC-6 | Published-installer smoke passes | Post-merge primary-agent step | not verified (out of Phase 2 local scope). Local packaged-launch smoke was attempted and failed — the gate caught the defect before any release. |

## Root cause (native:smoke failure)

Packaged app panic (both attempts, identical):

```
Failed to setup app: error encountered during setup hook: bundled content pack is unavailable: ...\src-tauri\target\release\assets\packs\daily-hijri.rafiqpack: invalid pack payload: ayah daily-001 (1:1) does not resolve against the Quran
```

Chain, confirmed in code:

1. `PackManager::new` (`crates/rafiq-core/src/packs/manager.rs:161-180`) loads packs in order quran → cities → daily_hijri. Loading daily-hijri validates its ayah references against the **live** Quran store: `validate.rs` → `quran::global_ayah(1, 1)`, which derives from `all_surahs()`.
2. In production (`#[cfg(not(any(test, debug_assertions)))]`), `all_surahs()` returns the seeded store only. Seeding (`apply_loaded_to_stores` → `sync_store` → `reload_surahs`) runs **after** `new()` returns, in `new_and_sync_stores` (`src-tauri/src/lib.rs` setup hook). So at validation time the production store is still empty → `global_ayah` returns `None` → validation error, wrapped as "bundled content pack is unavailable".
3. The setup hook propagates with `?`; Tauri panics ("Failed to setup app"). No `tauri.localhost` page ever appears — hence both smoke attempts time out.
4. In test/debug builds, `all_surahs()` lazily loads the workspace pack, populating the store before validation — which is why `cargo test` (301 rafiq-core) is green. Phase 1's cfg gate removed the workspace fallback from production, so the production path now hits the ordering bug that the lazy load previously masked when a workspace existed. (On an installed machine there is no workspace; that was the original 1.7.0 `NotFound` panic.)

Pack files themselves are present and intact in both `src-tauri/target/release/assets/packs/` and `src-tauri/assets/packs/` (quran 1,326,538 B; cities 78,799 B; daily-hijri 28,599 B) — not a missing-file issue.

Suggested fix (NOT applied — outside Phase 2 scope; needs its own phase/track with regression coverage): seed the Quran store from the loaded quran payload before validating daily-hijri (e.g. load quran → `reload_surahs` → then load/validate daily-hijri), or validate daily-hijri against the quran payload's surahs rather than the live store. Add a regression test that exercises the production cfg path (cargo tests run under `test` cfg, which masks this), keeping `pnpm native:smoke` as the packaged-launch gate.

## v1.7.0 draft confirmation

`gh release view v1.7.0 --json tagName,isDraft,name,createdAt,publishedAt,url` (exit 0, read-only):

- `isDraft: true`
- `tagName: "v1.7.0"`, `name: "Rafiq v1.7.0"`
- `createdAt: "2026-12-09T00:59:31Z"` (`publishedAt` field also present in the output despite the draft state)
- `url: https://github.com/mansyar/rafiq/releases/tag/untagged-7c6d69fc9a9c3d85c738`

The release and tag were not modified in any way.

## Re-verification after repair (primary agent, 2026-12-09)

Repair `7382f4b`: `PackManager::new` seeds the live Quran store via
`sync_store(&quran.active)` immediately after loading the active Quran pack,
before cities/daily-hijri loading; regression test
`crates/rafiq-core/tests/pack_startup_seeding.rs` (fails pre-fix with the exact
production error, passes post-fix); manager fixtures regenerated under a new
throwaway keypair (real baseline Quran payload). Evidence:
`.conductor/runs/20261209-fix-installed-baseline/phase-1-repair.md`.

| Layer | Command | Exit | Summary |
|---|---|---|---|
| unit | `cargo test -p rafiq-core` | 0 | 301 unit + 1 integration (`pack_startup_seeding`) passed |
| full | `pnpm verify` | 0 | passed (primary re-run) |
| native smoke | `pnpm native:smoke` | 0 | Packaged v1.7.1 launches, Today UI renders (prayers listed), prayer log + Quran bookmark (2:255) persist across restart and backup/restore; evidence `.conductor/evidence/native-smoke-2026-12-09T02-01-11-534Z/` |
| native compat | `node --experimental-sqlite scripts/schema-compat.mjs --source=.conductor/evidence/compat-v3-source` | 0 | `ok: true` — v3→v4 snapshot created (`rafiq-20261209T020359Z-pre-migration-v3-to-v4.db`), prayers/settings preserved, Quran tables created empty, app alive. Source was derived from the live v4 DB by dropping the three v4 Quran tables and setting `schema_version=3` (v3→v4 migration adds only those tables), because this host's live DB is already v4 and the script's default source therefore fails its v3 precondition. The plain `pnpm native:compat` also shows `childAlive: true` post-repair. |

## Evidence paths

- This report: `conductor/tracks/20261209-fix-installed-baseline/verification/phase-2.md`
- Smoke app logs: `.conductor/evidence/native-smoke-2026-12-09T01-41-55-346Z/app.log`, `.conductor/evidence/native-smoke-2026-12-09T01-41-55-346Z/app-retry.log`
- Coverage reports: `coverage/cobertura.xml`, `coverage/frontend/lcov.info`
- Unsigned bundles: `src-tauri/target/release/bundle/msi/Rafiq_1.7.1_x64_en-US.msi`, `src-tauri/target/release/bundle/nsis/Rafiq_1.7.1_x64-setup.exe`

## Deviations

- None within scope. Files changed are exactly the six version values, `CHANGELOG.md`, and this evidence file (plus gate artifacts under `coverage/`, `src-tauri/target/`, `.conductor/evidence/`, all gitignored or evidence-only). No code fix attempted for the smoke failure, per the brief's scope rule.

## Notes

- `pnpm native:compat` failure is partly host state: the script copies the live `%APPDATA%\com.rafiqcompanion.app` database (already schema v4 on this machine) and expects a v3 legacy source. Its "app process was not observed alive" failure is consistent with the same setup panic (exe exits before the webview page loads).
- Smoke was not re-run externally: the script's two internal attempts failed deterministically with identical panics; the cause is code ordering, not flake or version data.
- Phase 1's cities finding (`load_bundled_cities` `.expect()` on workspace reads) remains report-only and untouched.
- Worktree state at handback: clean except this evidence file, left uncommitted for the primary-agent state commit (per brief allowance).

## Post-merge release (2026-12-09, tower-approved execution)

- PR #41 merged (merge method) 2026-12-09T02:27:44Z → merge commit `8cba0aab926751df761e6e6c9c9258fd8011e69a`; all 11 CI checks SUCCESS on approved head `0692661af4600de861321ff457e077257f3d5c03`. AC-5 verified.
- Annotated tag `v1.7.1` pushed on the merge commit; release workflow run `48213317640` concluded success. Release https://github.com/mansyar/rafiq/releases/tag/v1.7.1 published (not draft); assets include `Rafiq_1.7.1_x64-setup.exe` (+ sig), DMG/AppImage/deb/rpm; `latest.json` version 1.7.1 with windows-x86_64 endpoints.
- v1.7.0 untouched: release still draft, tag unmoved (`366b28601af77f77f0172a496fd424adb6972148` / peeled `af77ff6b1ce816318c034935cfb15ec6267e48ca`).
- Published-installer smoke (AC-6 verified): downloaded published `Rafiq_1.7.1_x64-setup.exe` (FileVersion 1.7.1), silent install exit 0 → `%LOCALAPPDATA%\Rafiq\rafiq.exe` (1.7.1); launched against an isolated copy of the live schema-v4 profile (`%TEMP%\rafiq-171-smoke\com.rafiqcompanion.app`) — alive after 15 s, window title `Rafiq - Muslim Companion`, responding. No setup panic.
