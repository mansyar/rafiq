# Phase 2 Verification - Commands, Scheduler, and Effective Timezone

Track: `20261203-prayer-preferences`
Branch: `feat/20261203-prayer-preferences`
Base: `80008d9d40583b6a0bf72cd8caa527fc325f7364`

## Command and result

```text
pnpm check:rust && cargo test --workspace
```

Exit code: `0`

- `pnpm check:rust` (`cargo fmt --all --check` + `cargo clippy --workspace --all-targets --all-features -- -D warnings`): pass, no warnings.
- `cargo test --workspace`: pass, `380` tests total.
  - `rafiq` lib: `151 passed; 0 failed`
  - `tests/storage.rs`: `6 passed; 0 failed`
  - `rafiq_core` lib: `223 passed; 0 failed`
  - doc-tests: `0` in both crates

## P2.T1 - preference commands

- `get_prayer_preferences` locks `AppState`, loads persisted preferences, and returns the normalized value.
- `set_prayer_preferences` takes a typed `PrayerPreferencesPatch` (`#[serde(deny_unknown_fields)]`) with only `prayers`, `volume`, `timezone`, `high_latitude_rule` as optional fields. Absent fields keep their loaded value; the patch has no `version` field and persistence writes version `1`.
- Volume patch math is finite -> truncate toward zero -> clamp `0..=100` before storing as `u8`; non-finite values are ignored (JSON cannot produce them).
- The command drops the DB lock before calling `crate::scheduler::request_reschedule()`.
- Registration inserts both commands immediately after `get_prayer_times`; `EXPECTED_COMMANDS` is now `[&str; 46]` with the same insertion and no other command moved.
- Core `PrayerToggles`, `TimezonePreference`, and `HighLatitudeRule` gained `Deserialize` without changing their serialized shapes; the tolerant `from_json` path is untouched.

Evidence (all in `src-tauri/src/commands/prayer.rs`):

- `preferences_roundtrip_over_mock_ipc` - real MockRuntime `tauri::test::get_ipc_response` flow: defaults, `{volume:101}` -> `100` with other defaults intact, full five-prayer patch changing Fajr only while preserving volume, `get` observing persisted values, wrong `volume` type and unknown patch field both returning `is_err()`, and a final `set` with no scheduler sender (no panic, no block).
- `preference_patch_only_changes_named_fields` - partial patch preserves unmentioned fields; reload equals returned value; version remains `1`.
- `volume_patch_truncates_then_clamps_and_normalizes_timezone` - `100.99` -> `100`, `-4.7` -> `0`, fixed zone trimmed.
- `commands::contract_tests::registration_list_matches_the_command_contract` and the size budget test pass with 46 commands.

## P2.T2 - effective timezone at the resolver boundary

- `resolve_stored_location` now resolves the base location and then applies the persisted timezone preference; `resolve_stored_location_with_zone` follows the same effective path with an injectable device zone.
- `resolve_stored_location_base` / `resolve_stored_location_base_with_zone` retain the raw location/device zone path; manual-device tests use the base variant.
- Preference loading never calls the resolver, so there is no recursion.
- All existing callers (`get_resolved_location`, scheduler, tray runtime, log commands) receive the effective zone without per-caller edits because the resolver is the single boundary.

Evidence:

- `commands::location::tests::fixed_override_changes_effective_zone_and_preserves_location_zone` - fixed `Europe/London` changes `timezone`, sets `TimezoneSource::Override`, leaves `location_timezone = Asia/Jakarta` and its city source.
- `commands::location::tests::invalid_fixed_zone_falls_back_to_location_zone` - invalid zone restores `Asia/Jakarta`, source `City`, `timezone_fallback = true`.
- `commands::location::tests::resolved_location_serializes_timezone_fields` - JSON includes `location_timezone`, `location_timezone_source`, `timezone_fallback`, and `timezone_source: "override"`.
- `scheduler::tests::notification_body_uses_timezone_override` - body formats `12:00 (Pacific/Kiritimati)`.
- `tray::tests::tray_texts_renders_the_overridden_zone_wall_clock` - tray row `Next: Asr · 13:30` and matching tooltip through the effective resolver.
- `commands::log::tests::log_prayer_uses_timezone_override_for_lookback_and_stored_date` - Accra location at `2026-01-01T23:30:00Z` rejects `2026-01-02` as outside lookback; fixed `Pacific/Kiritimati` accepts the same instant and stores `2026-01-02`. This proves the same resolver path used by `current_location_today`; that helper itself reads the real clock and cannot be pinned deterministically, so it is documented in the test rather than mocked.
- `commands::location::tests::manual_location_uses_injected_device_zone` and `manual_location_follows_device_zone_change` now pin the base helper.

## P2.T3 - reminder/display split and high-latitude rule

- `compute_next_reminder(conn, now)` loads persisted preferences and filters the five prayers by the per-prayer switches. `compute_next_prayer` remains unfiltered for display (`get_next_prayer`, tray, Today).
- Selection is refactored into filtered helpers so today -> tomorrow only considers accepted prayers; sunrise was already excluded and remains excluded.
- The scheduler loop uses `compute_next_reminder`. All five switches off -> `Ok(None)`; the loop performs one idle `wait_for_reschedule` per `RETRY_WAIT` (60s), never a tight loop, and a preference write wakes it.
- `fire_prayer` re-reads preferences and returns before any OS notification, `prayer-fired`, or `prayer-time` emission when the firing prayer is now off (`fire_channels` / `prayer_enabled` pure helpers, called in production). The prompt follows the per-prayer switch; notification and adhan additionally require their global masters.
- `get_prayer_times_impl` and both scheduler calculations use `resolve_high_latitude_rule(conn)` / persisted preferences through `calculate_prayer_times_with_rule`; the `calculate_prayer_times` wrapper and its default behavior are unchanged.

Evidence:

- `commands::prayer::tests::default_rule_command_output_matches_pre_track_calculation_byte_for_byte` - polar fixture serialized command output equals the pre-track `calculate_prayer_times` output byte-for-byte.
- `commands::prayer::tests::non_default_high_latitude_rule_changes_polar_fajr_and_isha` - persisted `SeventhOfTheNight` through the command impl matches the explicit rule and differs from the default Fajr/Isha.
- `scheduler::tests::reminder_skips_a_disabled_prayer_but_display_keeps_it` - Fajr disabled: reminder is Dhuhr, display still Fajr.
- `scheduler::tests::all_prayers_off_yield_no_reminder_and_re_enabling_resumes` - all off -> `None`, display still Fajr; defaults restored -> Fajr reminder.
- `scheduler::tests::fire_guard_blocks_a_disabled_prayer_and_allows_an_enabled_one` - pure guard returns early for disabled Fajr; enabled Dhuhr allows prompt/notification/adhan.
- `scheduler::tests::global_masters_do_not_change_the_prompt_or_display_target` - all four notification/adhan combinations keep the enabled-prayer prompt and channel masters independent; both globals off leave the display target unchanged.
- `scheduler::tests::scheduler_calculations_use_the_persisted_high_latitude_rule` - both scheduler paths return the persisted seventh-rule Fajr on the polar fixture.
- `preferences_roundtrip_over_mock_ipc` proves a preferences write returns normally and remains usable without a scheduler sender (reschedule is a no-op under test).

## AC mapping

- **AC-1 (backend portion):** disabled Fajr is skipped by `compute_next_reminder` and the fire guard suppresses notification/adhan while display and tray keep showing Fajr; re-enable resumes scheduling. Verified by the reminder, all-off/re-enable, fire-guard, and tray tests.
- **AC-2 (backend portion):** `fire_channels` preserves the enabled-prayer in-app prompt with both globals off, gates notification and adhan independently, and leaves the display target unchanged. Verified by `global_masters_do_not_change_the_prompt_or_display_target` and `fire_guard_blocks_a_disabled_prayer_and_allows_an_enabled_one`.
- **AC-4 (backend portion):** a valid fixed IANA zone reaches `ResolvedLocation.timezone`, notification body, tray row/tooltip, and prayer-log civil date; an invalid zone falls back to the location zone with `timezone_fallback = true`. Verified by the location, scheduler, tray, and log tests above. Visible accessible message and frontend wiring are deferred.
- **AC-5 (backend portion):** every high-latitude rule maps to its calculator rule, the polar Fajr/Isha diverge, and the default-rule command output is byte-for-byte identical to the pre-track calculation.
- **AC-8 (backend portion):** missing/corrupt/partial/future-version preference JSON still loads per-field defaults (Phase 1 tests), and the new commands persist and reload version-1 preferences across reads. Verified by Phase 1 storage/preference tests plus the MockRuntime round-trip.
- **AC-9:** the frozen command contract is exactly 46 commands with `SCHEMA_VERSION` still `4` and a v4 database round-tripping preferences without a migration. Verified by the contract/size tests, `schema_version_is_correct_after_init`, and `v4_database_accepts_the_row_without_migration`.
- **AC-10:** all prayers off yields `Ok(None)` and one idle wait per minute with no error/spin, while the tray and Today/display resolver still produce the next prayer. Verified by the all-off test and the scheduler `None` branch.

## Deferred UI/manual evidence

- Frontend Settings card controls, accessible names, keyboard operation, EN/ID key paths, and volume-to-audio wiring (Phase 3/frontend).
- Real OS notification delivery and audible adhan playback (documented manual check).
- Packaged-app/E2E runs and the native Windows smoke test.
- No frontend, E2E, audio, or documentation files were changed in this phase.

## Primary verification

- Re-ran the exact gate independently after the subagent finished: `pnpm check:rust && cargo test --workspace` exited `0`. fmt and clippy (`-D warnings`) were clean; 151 `rafiq` lib tests, 6 storage integration tests, and 223 `rafiq_core` lib tests passed (380 total, 0 failed).
- `commands::size_tests::command_modules_stay_within_the_production_line_budget` passed, so `commands/prayer.rs` remains under the 400 production-line cap.
- Contract checks passed with `EXPECTED_COMMANDS: [&str; 46]`; the two new commands are registered immediately after `get_prayer_times`.
- Reviewed the resolver and scheduler diffs: `resolve_stored_location` applies `apply_timezone_preference` after base resolution; `compute_next_prayer` remains unfiltered; `compute_next_reminder` filters by persisted switches; the loop's `None` branch waits 60 seconds per idle pass (no tight loop); `fire_prayer` calls the tested `fire_channels` guard before emitting anything.
- Changed files match the Phase 2 `Touches` list. `tray/runtime.rs` needed no edit because the resolver is the shared boundary. No Conductor state, frontend, audio, E2E, or documentation file was changed by the phase.
- Accepted the documented `current_location_today` limitation: the deterministic `log_prayer_impl` test exercises the same resolver and `date_in_zone` path, while `current_location_today` reads the real clock directly.

Checkpoint: `2b012e6c969daf318214d66e439e661db1633991`
