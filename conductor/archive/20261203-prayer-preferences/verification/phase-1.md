# Phase 1 Verification

## Command

```bash
pnpm check:rust && cargo test -p rafiq-core
```

## Result

- Exit code: `0`
- `cargo fmt --all --check`: clean
- `cargo clippy --workspace --all-targets --all-features -- -D warnings`: clean
- `cargo test -p rafiq-core`: `223 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out`
- Doc-tests: `0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out`

The full command was re-run after the final commit (`6a743b4`, P1.T4) with the
tree at that revision plus this uncommitted verification file.

## Acceptance evidence

| Criterion | What this phase proves | Tests |
| --- | --- | --- |
| AC-5 (high-latitude rules) | On the Tromsø 2024-06-21 polar fixture every rule returns six non-empty times, and Fajr and Isha are not collapsed to one value across rules. | `prayer::tests::polar_fixture_returns_six_times_and_rules_diverge` |
| AC-5 (default byte-for-byte) | The historical exact MWL snapshot still matches, and the default wrapper equals `calculate_prayer_times_with_rule(..., MiddleOfTheNight)` field-for-field. | `prayer::tests::muslim_world_league_exact_instants_match_frozen_snapshot`, `prayer::tests::default_rule_wrapper_matches_explicit_middle_of_the_night` |
| AC-5 (low-latitude no-op) | The rule changes nothing at low latitude, so existing non-polar output is unaffected. | `prayer::tests::high_latitude_rule_does_not_change_low_latitude_results` |
| FR-6 (rule mapping) | All three persisted variants map to the matching `adhaan` rule and parse from snake_case. | `prayer::tests::every_high_latitude_rule_maps_to_the_adhaan_rule`, `prayer::preferences::tests::high_latitude_rule_parses_all_variants_and_unknown_falls_back` |
| AC-8 / FR-9 (missing or corrupt JSON) | Missing, empty, malformed, non-object, and `null` input all load defaults; a corrupt stored row also loads defaults. | `prayer::preferences::tests::missing_or_malformed_json_uses_defaults`, `storage::prayer_preferences::tests::missing_row_loads_defaults`, `storage::prayer_preferences::tests::corrupt_stored_json_loads_defaults` |
| AC-8 / FR-9 (partial field fallback) | An invalid field does not reset valid siblings; volume, prayers, timezone, and rule each fall back independently. | `prayer::preferences::tests::invalid_field_does_not_reset_valid_siblings`, `prayer::preferences::tests::volume_is_truncated_toward_zero_then_clamped`, `prayer::preferences::tests::prayer_keys_are_case_insensitive_and_invalid_values_default_to_true` |
| AC-8 / FR-9 (future version) | Recognized fields survive a future version and unknown fields; the next save writes version 1. | `prayer::preferences::tests::future_version_and_unknown_fields_survive_but_save_version_1` |
| AC-8 / FR-9 (round-trip and restart) | Preferences round-trip through JSON and through the settings table, and a v4 database accepts the row without migration. | `prayer::preferences::tests::round_trip_retains_every_field`, `storage::prayer_preferences::tests::save_then_load_round_trips`, `storage::prayer_preferences::tests::v4_database_accepts_the_row_without_migration` |
| AC-4 / FR-4–FR-5 (resolver layer) | City, manual-device, and UTC-fallback bases retain an untouched `location_timezone`; a valid fixed zone becomes the effective zone with `TimezoneSource::Override`; an invalid or empty fixed zone restores the location zone and sets `timezone_fallback`; removing the override restores the base source. Full AC-4 UI/command evidence belongs to Phase 2. | `city::tests::city_base_sets_location_timezone_and_source`, `city::tests::manual_device_base_sets_location_timezone_and_source`, `city::tests::utc_fallback_base_sets_location_timezone_and_source`, `city::tests::valid_fixed_override_uses_trimmed_zone_and_override_source`, `city::tests::invalid_fixed_override_keeps_base_zone_and_flags_fallback`, `city::tests::empty_fixed_override_keeps_base_zone_and_flags_fallback`, `city::tests::location_preference_restores_base_zone_after_override` |
| AC-4 / NFR-8 (DST zone) | A manual device zone of `America/New_York` remains the untouched location zone through override and restore, and that zone crosses the 2024-03-10 DST boundary. | `city::tests::timezone_preference_preserves_location_zone_across_dst_transition` |
| NFR-2 (timezone provenance) | `TimezoneSource::Override` serializes as `override`, and empty/invalid fixed zones are reported as fallbacks rather than claimed as valid. | `city::tests::timezone_source_serializes_as_snake_case`, `city::tests::invalid_fixed_override_keeps_base_zone_and_flags_fallback` |

## Files changed

- `crates/rafiq-core/src/prayer/preferences.rs` (new) — preference model, tolerant per-field parsing, timezone validation, volume clamping, `adhaan` rule mapping, unit tests.
- `crates/rafiq-core/src/prayer/mod.rs` — exports the preference types; adds `calculate_prayer_times_with_rule` and delegates `calculate_prayer_times` to it with the default rule; adds calculation tests.
- `crates/rafiq-core/src/storage/prayer_preferences.rs` (new) — `PRAYER_PREFERENCES_KEY`, load/save under the existing settings store, persistence tests.
- `crates/rafiq-core/src/storage/mod.rs` — module registration and re-exports.
- `crates/rafiq-core/src/city/mod.rs` — `TimezoneSource::Override`, `ResolvedLocation.location_timezone` / `location_timezone_source` / `timezone_fallback`, `apply_timezone_preference`, base-constructor updates, and resolver/DST tests.
- `crates/rafiq-core/src/prayer/preferences.rs` — adds `TimezonePreference::valid_zone` (single validation source reused by the resolver); behavior unchanged.
- `src-tauri/src/tray/mod.rs` — updates the test-only `ResolvedLocation` literal for the new fields.

Commits:

- `70e597e` `feat(prayer): add tolerant prayer preference model`
- `def62bc` `feat(prayer): persist prayer preferences in settings`
- `cfe08d8` `feat(prayer): apply configurable high-latitude rule`
- `f89f6b6` `test(prayer): satisfy clippy field-reassign lint`
- `6a743b4` `feat(prayer): apply timezone preference overrides to locations`

## Deviations

- The brief names `conductor/code_styleguides/rust.md`, but this repository has no Rust style guide there; `conductor/code_styleguides/general.md` and the existing crate conventions were followed instead.
- P1.T4 requires `Location` to restore the base source after an override, so `ResolvedLocation` also carries `location_timezone_source`. Without it an override would erase the city/manual-device/UTC provenance; the field is populated by every base constructor and never changes.
- At the polar fixture the `adhaan` nearest-city resolver lowers the effective latitude until solar times exist, but the Fajr/Isha results still differ per rule (the test asserts this and passes), so no test was weakened and no result was collapsed.
- `.opencode/agents/conductor-phase.md` had an unrelated working-tree modification before this phase's work; it was left untouched and is not part of any phase commit.

## Primary verification

Re-ran the exact phase gate after accepting P1.T4, on the phase head with only the uncommitted evidence file and the unrelated agent-config edit present:

```bash
pnpm check:rust && cargo test -p rafiq-core
```

- Exit code: `0`
- `cargo fmt --all --check`: clean
- `cargo clippy --workspace --all-targets --all-features -- -D warnings`: clean
- `cargo test -p rafiq-core`: `223 passed; 0 failed; 0 ignored`
- Doc-tests: `0 passed; 0 failed`

The timezone work is present in `crates/rafiq-core/src/city/mod.rs`: `TimezoneSource::Override`, `ResolvedLocation.location_timezone`, `timezone_fallback`, and `apply_timezone_preference`. The `src-tauri/src/tray/mod.rs` change is the minimal test-literal update required by the new struct fields, not tray behavior.
