# Review: Prayer Preferences

- **Track:** `20261203-prayer-preferences`
- **Type:** `feature`
- **Branch:** `feat/20261203-prayer-preferences`
- **Range:** `5b53ea958f4be95fbd7ddcc2cde4bfa759f92ec7..68fd347e68e7fd02d0e59fa11b62b9c39acdfce5`
- **Date:** `2026-12-03T21:50:00Z`
- **Verdict:** `PASS`

## Summary

Round 2 confirms the feature is complete. The round-1 findings F1-F7 are
closed by Phase R1 with regression tests: the scheduler enumerates dates in the
effective timezone, prayer-log classification uses the persisted high-latitude
rule, Settings handles load failure and preview loading safely, the pre-track
polar fixture is frozen, the E2E mock mirrors the Rust contract, and the
effective-today path is deterministic. The delta review found no remaining or
new Critical, High, or Medium defect.

The full track covers per-prayer reminders, the display/reminder split, global
masters, volume and preview, the CC0 audio replacement, the timezone override,
high-latitude selection, accessibility, EN/ID parity, and the 46-command /
schema-v4 contract. All 21 tasks across 6 phases are checked and verified.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` | pass | Biome 178 files; tsc clean; Vitest 43 files / 429 tests; Rust 154 app + 6 integration + 223 core; audit/diff-coverage/native-smoke/schema-compat harness tests pass |
| coverage | `pnpm coverage:diff --base 5b53ea958f4be95fbd7ddcc2cde4bfa759f92ec7` | pass | TypeScript 121/128 (94.5%); Rust 349/380 (91.8%); threshold 80% |
| audit | `pnpm audit:ci` | pass | 0 Cargo advisories; 0 npm advisories |
| lint | `pnpm check` | pass | Biome 178 files clean |
| typecheck | `pnpm exec tsc --noEmit` | pass | clean |
| build | `pnpm build` | pass | one adhan asset, 2,465.16 kB |
| e2e | `pnpm e2e` | pass | 58/58 across 11 specs |
| native | `pnpm native:smoke` | pass | packaged `rafiq.exe`, v2 -> v4 migration, IPC log/bookmark, restart read-back |
| review delta | R1 focused reruns | pass | 14/14 Settings tests; 47/47 scheduler tests; 18/18 log tests; frozen command fixture; Biome and tsc |

The primary independently verified the full gate and coverage at code head
`68fd347`: `adhan.mp3` SHA-256 is
`8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5` and size is
`2,465,167` bytes. The reviewer's sandbox reran the focused checks above; the
remaining unrun commands are covered by the primary's gate.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1.1, P2.T3.1-2, P3.T2.1, P4.T2.2 | scheduler reminder/display/fire-guard/global-master tests; AdhanPlayer tests; E2E | covered |
| FR-2 | P3.T3.1 | `today.test.tsx` BellOff/aria-label; E2E disabled Fajr | covered |
| FR-3 | P1.T1.1, P3.T2.2, P4.T2.1, P4.T3.1, R1.T3 | volume 0/55/100 tests; preview tests; preview-disabled-until-loaded; E2E volume 0 | covered |
| FR-4 | P1.T4, P2.T2, P3.T2.2, P3.T3.2, R1.T1, R1.T6 | notification/tray/log/Today override tests; negative-offset scheduler test; deterministic today test | covered |
| FR-5 | P1.T4.2, P2.T2.2 | invalid-fixed override; Today/Settings fallback | covered |
| FR-6 | P1.T3, P2.T3.3, R1.T2, R1.T4 | polar rule tests; frozen pre-track literal; log rule-classification test | covered |
| FR-7 | P4.T1 | attribution notes; build emits one adhan asset; hash verified | covered |
| FR-8 | P3.T2, P4.T3.1, R1.T3 | Settings tests; load-error and loading guards; E2E preview | covered |
| FR-9 | P1.T1-2, P2.T1, P3.T1 | preference unit/storage tests; MockRuntime IPC; v4 round-trip | covered |
| FR-10 | P2.T3.1-2 | all-off, re-enable, fire-guard tests | covered |
| FR-11 | P2.T3.2 | `global_masters...` test | covered |
| FR-12 | P3.T3.3 | EN/ID catalogs and parity test | covered |
| NFR-1 | P4, P5 | no network calls; offline build | covered |
| NFR-2 | P1.T1.2, P2.T1.1 | preference validation tests; IPC rejection tests | covered |
| NFR-3 | P4.T2.3 | volume change during playback preserves position/state | covered |
| NFR-4 | P3.T2.4, P3.T3.1 | accessible-name/keyboard tests | covered |
| NFR-5 | P2.T1.2, P1.T2.2 | 46-command contract; schema v4 | covered |
| NFR-6 | P2.T2.1, P2.T3 | scheduler loads on reschedule/wake; bounded extra read | covered |
| NFR-7 | P4.T1.2 | attribution SHA/size; single emitted asset | covered |
| NFR-8 | P1.T3, P1.T4.3 | jiff/Intl DST tests; no platform branches | covered |
| NFR-9 | P2.T1.3, P4.T3, R1.T5 | changed-line coverage 94.5% TS / 91.8% Rust; MockRuntime IPC; mock parity | covered |
| AC-1 | P2.T3.2 | scheduler + Today/E2E | covered |
| AC-2 | P2.T3.2, P4.T2.2 | global-masters + AdhanPlayer tests | covered |
| AC-3 | P2.T1.3, P4.T2.1 | volume/clamp/mute tests; E2E | covered |
| AC-4 | P2.T2, P1.T4, R1.T1, R1.T6 | override + fallback tests; negative-offset scheduler; deterministic today | covered |
| AC-5 | P1.T3.3, P2.T3.3, R1.T4 | polar divergence; frozen pre-track literal; non-default rule | covered |
| AC-6 | P4.T1 | attribution + build + primary hash | covered |
| AC-7 | P3.T2.4, P3.T3.3 | a11y tests; E2E preview stop | covered |
| AC-8 | P1.T1.2, P1.T2.2 | missing/corrupt/partial/future JSON tests | covered |
| AC-9 | P2.T1.2, P1.T2.2 | 46 commands; schema v4 | covered |
| AC-10 | P2.T3.2 | all-off/re-enable tests | covered |
| AC-11 | P5.T2 | full gate above; manual OS/audio exception documented | covered |

## Findings

All seven findings below were fixed in Phase R1 at `68fd347` and confirmed by
the round-2 delta review. The findings remain recorded for history; no finding
is open.

### Critical

- <none>

### High

- **F1 — Scheduler date enumeration ignores the effective timezone.**
  - **File:** `src-tauri/src/scheduler/mod.rs:155-163`
  - **What:** `compute_next_with` derives today/tomorrow from `now.date_naive()` (UTC) rather than the resolved effective timezone.
  - **Why:** With a negative-offset override, after UTC midnight the scheduler selects tomorrow's Fajr while the current local day's Isha is still ahead. At `2026-01-02T01:00:00Z` in `America/Los_Angeles` it is 1 January 17:00 local, but the target becomes 2 January Fajr and 1 January Isha is skipped. This breaks FR-4/AC-4 for the tray countdown and reminders; `America/New_York` is already a suggested zone.
  - **Fix:** Derive the local civil date from `now` in `loc.timezone`, compute local today/tomorrow, and choose the earliest instant after `now`. Add a negative-offset regression test.
  - **Requirement:** FR-4, FR-10, AC-4
  - **Test gap:** scheduler test at `2026-01-02T01:00:00Z` with `America/Los_Angeles` expecting 1 January Isha.

- **F2 — Prayer-log classification ignores the selected high-latitude rule.**
  - **File:** `src-tauri/src/commands/log.rs:39-145`
  - **What:** `log_prayer_impl` computes `DayWindows` with `calculate_prayer_times` (default `MiddleOfTheNight`), while display and scheduling use `calculate_prayer_times_with_rule`.
  - **Why:** With `SeventhOfTheNight` or `TwilightAngle` at high latitude, the Fajr/Isha windows used to classify an entry differ from the times shown, so an entry can be classified into the wrong window or rejected.
  - **Fix:** Load the persisted rule with `resolve_high_latitude_rule(conn)` and calculate both day and next-day windows with `calculate_prayer_times_with_rule`. Add a polar log-classification test under a non-default rule.
  - **Requirement:** FR-6, AC-5, FR-9
  - **Test gap:** polar `log_prayer_impl` test with `SeventhOfTheNight`.

### Medium

- **F3 — A failed preference load becomes editable defaults.**
  - **File:** `src/pages/settings.tsx:127-190`
  - **What:** `preferencesQuery` failure falls back to `DEFAULT_PRAYER_PREFERENCES`; controls remain enabled and a patch can overwrite stored preferences.
  - **Why:** A transient IPC/DB read failure is silently converted into editable defaults with no error and a data-loss risk.
  - **Fix:** Render an error and disable preference controls when `preferencesQuery.isError`; mutate only from successful query data. Add a rejection test.
  - **Requirement:** FR-8, FR-9
  - **Test gap:** `settings.test.tsx` load-error case.

- **F4 — Preview can start at full volume before preferences load.**
  - **File:** `src/pages/settings.tsx:127-206`, preview button near `:646`
  - **What:** `volumeValue` is 100 while loading and the preview button is not disabled.
  - **Why:** A click can play at full volume before the persisted value arrives, then the effect corrects it mid-playback.
  - **Fix:** Disable the preview until preference data exists, or read the volume inside `startPreview` before `play()`. Add a loading-state test.
  - **Requirement:** FR-3, NFR-4
  - **Test gap:** preview disabled/loading test.

### Low

- **F5 — The “pre-track byte-for-byte” command test is tautological.**
  - **File:** `src-tauri/src/commands/prayer.rs:344-358`
  - **What:** The test compares the command with `calculate_prayer_times`, the current wrapper, not a frozen fixture.
  - **Why:** A future default-rule regression would still pass.
  - **Fix:** Freeze the pre-track polar output as literal expected times or a checked-in fixture.
  - **Requirement:** AC-5, FR-6
  - **Test gap:** frozen pre-track polar fixture.

- **F6 — E2E mock does not mirror the Rust preference/adhan contract.**
  - **File:** `e2e/helpers/mock-tauri.ts:778-814`
  - **What:** The mock merges partial `prayers` and ignores unknown fields; `trigger_test_prayer` emits `prayer-time` regardless of the adhan master.
  - **Why:** E2E can pass against a contract the backend rejects, and an adhan-master-off test would falsely play.
  - **Fix:** Mirror Rust validation and gate `prayer-time` on `adhan_enabled`; add a negative contract/E2E test where practical.
  - **Requirement:** NFR-9, AC-2
  - **Test gap:** mock partial-patch rejection and adhan-master-off trigger.

- **F7 — `current_location_today` has no deterministic override test.**
  - **File:** `src-tauri/src/commands/log.rs:29-33`
  - **What:** It reads `Timestamp::now()` directly, so the override's effect on “today” is documented rather than tested.
  - **Why:** FR-4/AC-4 include today's civil date; a regression in this date path would not be caught.
  - **Fix:** Extract a pure `today_in_zone(now, zone)` helper and test it, or inject a clock.
  - **Requirement:** FR-4, AC-4
  - **Test gap:** deterministic override date test.

## Overrides

- <none>

## Plan compliance

All 21 tasks are checked and all six phases are `verified`; checkpoints
`fe4647e`, `2b012e6`, `a60523f`, `f137053`, `bee6b41`, and `68fd347` match the
evidence files. Phase R1's `Touches` omits the one-line `pub(crate)` re-export
in `src-tauri/src/commands.rs`, which the production-line budget test required
and which adds no functional scope. R1.T6 injects `now` through
`current_location_today_at` rather than adding a separate wrapper; production
behavior is unchanged and the deterministic override test is present. The
Phase 1 storage implementation lives in
`crates/rafiq-core/src/storage/{mod.rs,prayer_preferences.rs}` instead of the
planned `storage/settings.rs`/`lib.rs`; this is recorded as an accepted
minimal deviation because it is cohesive with the existing storage module.
`.opencode/agents/conductor-phase.md` changes the phase-agent model, is outside
every Touches list, and was explicitly requested by the user to replace an
unavailable model; it is recorded as a user-directed infrastructure deviation,
not product scope. The `today.*` locale keys landing in the Settings commit and
the three `ResolvedLocation` fixture updates were already reported.

## Out of scope

- `.opencode/agents/conductor-phase.md` is a user-directed developer tooling
  change, not a runtime feature.
- General refactors of the pre-existing `should_fire` helper and the tray
  runtime boundary.

## Debt

- <none>

## Doc sync

`updated` in the post-review doc-sync commit - `CHANGELOG.md` records the three
review-fix behaviors under `Unreleased > Fixed`, and `conductor/tech-stack.md`
records effective-timezone date enumeration, high-latitude log classification,
the Seattle regression, and the 429 Vitest / 58 Playwright counts. No product
or product-guideline text changed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 2 | 2 | 3 | 7 |
| 2 | PASS | 0 | 0 | 0 | 0 | 0 |
