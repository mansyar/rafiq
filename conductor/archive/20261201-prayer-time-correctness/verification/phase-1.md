# Phase 1 Verification — Resolve an explicit location timezone

| Field | Value |
| --- | --- |
| Track | `20261201-prayer-time-correctness` — Fix prayer-time timezone correctness |
| Phase | 1 — Resolve an explicit location timezone |
| Date | 2026-12-01 |
| Branch | `fix/20261201-prayer-time-correctness` |
| Phase base | `8165d46d0d074eae56d586a9935bb8e4e5a814e8` |
| Phase head | `80819be243367ea3c834bea697720797858c5586` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `cargo test -p rafiq-core city::` | 0 | 26 passed, 0 failed (146 filtered) |
| static (UI) | `pnpm check:ui` | 0 | Biome checked 140 files (1 pre-existing warning in `e2e/recitation.spec.ts`, non-blocking); `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` | 0 | 29 files, 259 tests passed |
| static (Rust) | `pnpm check:rust` | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (Rust) | `cargo test --workspace` | 0 | 172 `rafiq-core` + 79 app unit + 6 integration tests passed; 0 failed |
| gate | `cargo test -p rafiq-core city:: && pnpm verify` | 0 | Full exact phase command; `pnpm verify` = `check:ui` + `test` + `check:rust` + `cargo test --workspace` |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | A resolved location exposes an explicit timezone and its source: city IANA zone, or device IANA zone for manual coordinates with a manual/device label. | `TimezoneSource { City, ManualDevice, UtcFallback }` and `ResolvedLocation.timezone_source` in `crates/rafiq-core/src/city/mod.rs`; tests `resolve_location_city_uses_city_timezone_and_source`, `resolve_location_manual_valid_with_device_zone` | pass |
| FR-7 | An unresolvable timezone falls back to UTC with an explicit UTC label instead of silently using the host zone. | Tests `resolve_location_manual_without_zone_falls_back_to_utc`, `resolve_location_manual_with_invalid_zone_falls_back_to_utc`; city path validates with `jiff::tz::TimeZone::get` and falls back to `UTC` + `UtcFallback` | pass |
| NFR-1 | Timezone behaviour is deterministic for a fixed instant and does not depend on the test host's zone. | Core takes `manual_timezone` as an injected parameter and never reads the OS zone; core tests pass explicit zones. The app test accepts either source depending on the host and asserts only consistency | pass |
| NFR-3 | No network, telemetry, or new runtime dependency is introduced. | `jiff` was already a dependency of `rafiq-core` and `src-tauri`; no manifest or lockfile change in this phase | pass |
| Serialization | `timezone_source` serializes as `city`, `manual_device`, `utc_fallback`. | Tests `timezone_source_serializes_as_snake_case`, `resolved_location_serializes_timezone_source` | pass |
| City precedence | City selection still wins over manual coordinates and reports `City`. | Test `resolve_location_city_takes_precedence_over_manual` | pass |
| App wiring | `resolve_stored_location` supplies the device IANA zone and manual locations resolve with an explicit source. | `src-tauri/src/commands.rs`; tests `resolve_stored_location_after_set`, `resolve_stored_manual_location_reports_timezone_source` | pass |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P1.T1 — Add timezone source and label fields to `ResolvedLocation` | done | `feat(city): expose timezone source on resolved locations` (`d15ae40`) |
| P1.T2 — Resolve manual coordinates from an injected device zone with an explicit UTC fallback | done | same commit: `manual_timezone` parameter, `ManualDevice` / `UtcFallback` paths |
| P1.T3 — Supply the device IANA zone through `resolve_stored_location` | done | `feat(location): inject the device timezone when resolving stored locations` (`80819be`) |
| P1.T4 — Test city, manual, fallback, and serialization cases | done | core tests in `d15ae40`; app test in `80819be` |

## Files Changed

- `crates/rafiq-core/src/city/mod.rs`
- `src-tauri/src/commands.rs`
- `conductor/tracks/20261201-prayer-time-correctness/verification/phase-1.md` (this report)

## Deviations

None. No change outside the phase `Touches` and no new dependency.

## Notes

- `jiff::tz::TimeZone::system().iana_name()` returns `Option<&str>`; the app layer binds the `TimeZone` once and passes the name, so an unnamed (non-IANA) system zone becomes `None` and resolves to the explicit UTC fallback rather than guessing.
- The city path validates the bundled IANA identifier before trusting it; an invalid city zone degrades to `UTC` + `UtcFallback` instead of surfacing a raw zone that would fail formatting later.
- Biome reports one pre-existing warning in `e2e/recitation.spec.ts` (unused `page` parameter). It is outside this phase's `Touches`, does not fail `pnpm check:ui`, and is left untouched.
- Rust test totals moved from 167 → 172 `rafiq-core` and 78 → 79 app unit tests. Six core test functions were added this phase and one of them replaces a renamed existing test, so the core count nets +5 (167 → 172); the app side gained one new test.

## Primary verification

- Date: 2026-12-01
- Phase head before this section: `9773b46`
- Working tree before verification: clean
- Command: `cargo test -p rafiq-core city:: && pnpm verify`
- Exit: `0`
- Result: 26 targeted city tests passed; `pnpm verify` passed with Biome (same pre-existing `e2e/recitation.spec.ts:285` warning), tsc, 29 Vitest files / 259 tests, workspace rustfmt and Clippy, and 172 `rafiq-core` + 79 app + 6 integration Rust tests.
- Diff check: the phase range `8165d46..9773b46` contained only the three reported commits and only the two Touches source files plus this evidence file.
