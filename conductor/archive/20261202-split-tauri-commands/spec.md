# Split Tauri Commands - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

`src-tauri/src/commands.rs` currently contains all 34 registered Tauri
commands, their shared types, their testable `_impl` functions, and roughly
half of the command test suite in one 2,156-line file. This track splits that
file by command family into a `commands/` module tree while preserving the
exact IPC contract and behavior. It is a structural refactor: no command is
renamed, no argument or response shape changes, and no user-visible behavior
changes.

## Problem / Motivation

Every feature that adds or edits an IPC command currently touches the same
file. The file is large enough that navigation, review, and merge conflicts are
unnecessarily expensive, and the product plan identifies it as the main
collision point before 1.5.0 adds Quran bookmarks, notes, preferences, and
backup commands.

The product document overstates the current size: it says 2,279 lines and
about 80 commands. The verified state is 2,156 total lines and 34 commands
(28 `_impl` functions plus command wrappers), with roughly 1,060 lines of
production code and 1,095 lines of tests. The split is therefore smaller than
planned, but still worth doing before the command surface grows.

## Goals & Success Metrics

- **Goal:** Replace the monolithic command module with eight domain modules
  while preserving the exact command set and behavior.
- **Metric:** Every command module has at most 400 production lines, the
  command contract test still lists exactly 34 commands in the current order,
  and all existing Rust, Vitest, and Playwright tests pass.
- **Metric:** No existing test is deleted or weakened; the baseline 300 Rust
  tests and 293 Vitest tests remain green, with only additive parity tests.
- **Metric:** `conductor/product.md` describes the real command count, file
  size, and new module layout.

## Scope

### In Scope

- Split `src-tauri/src/commands.rs` into a root module plus eight family
  modules under `src-tauri/src/commands/`:
  - `settings.rs` — `get_setting`, `set_setting`, `db_status`
  - `location.rs` — `get_location`, `set_location`, `search_cities`,
    `get_city_by_id`, `get_resolved_location`
  - `prayer.rs` — `get_prayer_times`, `get_next_prayer`,
    `reschedule_prayer_notifications`, `trigger_test_prayer`
  - `quran.rs` — `list_surahs`, `get_surah`, `search_surahs`,
    `get_quran_translation`, `set_quran_translation`, `get_daily_content`
  - `log.rs` — `log_prayer`, `delete_log_entry`, `get_prayer_log`,
    `get_log_month`, `get_log_analytics`
  - `hijri.rs` — `hijri_from_gregorian`, `hijri_to_gregorian`,
    `hijri_month_grid`, `today_hijri`, `get_upcoming_hijri_events`
  - `recitation.rs` — `fetch_ayah_audio`, `get_recitation_state`,
    `report_played_position`, `get_recitation_cache_summary`,
    `delete_recitation_cache`
  - `tray.rs` — `set_tray_labels`
- Move each family's `_impl` functions, command wrappers, serializable types,
  constants, and colocated `#[cfg(test)]` tests with that family.
- Keep the shared `AppState` in the command root and centralize the Tauri
  handler registration in a single `commands::register()` function.
- Add a command-contract test that parses the registration list and asserts the
  exact 34 command names and order.
- Update `conductor/product.md` with the verified metrics and module layout.
- Record phase evidence under the track's `verification/` directory.

### Out of Scope

- Renaming, adding, removing, or changing the signature of any command.
- Changing command business logic, error strings, serialization, SQL, schema,
  scheduler behavior, tray behavior, or frontend calls.
- Updating the frontend or changing any user-visible behavior.
- Changing dependencies, Rust edition, Tauri version, or build profile.
- CI hardening, native smoke automation, diff coverage, or Dependabot.
- The 1.5.0 features (Quran bookmarks, prayer preferences, backup).
- Signing changes or release/version bumps.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The command root must contain a complete inventory of all 34 registered commands, grouped by the eight families above, with no command omitted or duplicated. | must |
| FR-2 | Each family must live in its own `commands/<family>.rs` module and own its command wrappers, `_impl` functions, types, constants, and colocated tests. | must |
| FR-3 | `lib.rs` must obtain the invoke handler from a single `commands::register()` function; it must not maintain a second command list. | must |
| FR-4 | The registered command names, order, argument names, argument types, and return types must remain exactly unchanged from the current `generate_handler!` list. | must |
| FR-5 | All existing command tests must move with their implementations and remain active; no test may be deleted, skipped, or weakened. | must |
| FR-6 | A command-contract test must assert the exact 34-name registration list and fail if a name is added, removed, renamed, reordered, or duplicated. | must |
| FR-7 | The command root and every family module must contain at most 400 lines of production code, excluding `#[cfg(test)]` test modules. | must |
| FR-8 | `conductor/product.md` must state the verified total line count, command count, and module layout instead of the stale 2,279-line/~80-command description. | should |
| FR-9 | The refactor must preserve the existing Tauri plugin setup, scheduler startup, tray initialization, and `AppState` management in `lib.rs`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Behavior preservation: no user-visible behavior, IPC payload, persisted data, or error message changes. |
| NFR-2 | No new runtime or development dependency may be added. |
| NFR-3 | `cargo fmt --all --check` and workspace Clippy with `-D warnings` must remain clean. |
| NFR-4 | The refactor must not change `SCHEMA_VERSION`, the database path, or any storage migration. |
| NFR-5 | The split must not reduce test coverage of command logic; every baseline command test must still run. |
| NFR-6 | Compilation and test time must not regress materially; the workspace gate should remain within the normal CI budget. |
| NFR-7 | Module boundaries must be clear enough that a future command family can be added without editing unrelated family modules. |
| NFR-8 | `conductor/product.md` and the track evidence must describe the real command count and line budget, not the stale product figure. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | The command contract test lists exactly the 34 current command names in the current order and fails on any add/remove/rename/reorder/duplicate. | FR-1, FR-4, FR-6 |
| AC-2 | Every command family has a dedicated module, and `lib.rs` has no inline command list; it calls `commands::register()`. | FR-2, FR-3 |
| AC-3 | The command root and all eight family modules are at most 400 production lines each. | FR-7 |
| AC-4 | All 300 baseline Rust tests still pass, plus the new contract test; no baseline test is skipped or deleted. | FR-5, NFR-5 |
| AC-5 | `pnpm verify` passes: Biome, tsc, 293 Vitest tests, rustfmt, workspace Clippy, and `cargo test --workspace`. | NFR-3, NFR-5, NFR-8 |
| AC-6 | `pnpm e2e` passes 46 Playwright tests, proving the frontend contract is unchanged. | NFR-1 |
| AC-7 | An unsigned packaged Windows build launches and core IPC flows (settings, prayer times, Quran, log, recitation state) succeed in the packaged app. | NFR-1, NFR-6 |
| AC-8 | `conductor/product.md` records 34 commands, the verified total line count, and the eight-module layout. | FR-8, NFR-8 |
| AC-9 | `git diff` shows no changes to frontend source, dependencies, schema, version files, or Tauri plugin setup beyond moving the handler call. | NFR-1, NFR-2, NFR-4, FR-9 |

## Edge Cases

- A command is accidentally omitted or duplicated during extraction; the
  contract test must fail.
- A command's wrapper is moved but its `_impl` remains behind, causing a
  visibility or import error; the workspace build must fail.
- A family module exceeds 400 production lines because tests are counted; the
  rule explicitly excludes `#[cfg(test)]` modules.
- Shared helpers (`resolve_stored_location`, `resolve_prayer_method`,
  `date_in_zone`, `current_location_today`) are used by more than one family;
  they must have one owner and explicit `pub(super)` visibility, not copies.
- `set_setting` and `set_location` call the scheduler reschedule hook; that
  cross-module call must remain intact.
- `trigger_test_prayer` and `get_next_prayer` depend on the scheduler; those
  calls must remain intact.
- `fetch_ayah_audio` is async and releases the DB lock before awaiting; the
  same lock discipline must survive the move.
- Tauri command order may not be semantically significant, but it is part of
  the contract test and must remain unchanged.

## Dependencies

- **Tracks:** none; the 1.3.0 release and release-hygiene track are complete.
- **External:** none.

## Open Questions & Assumptions

- **Question:** The product plan says "one `register()` per module." Tauri
  exposes a single `invoke_handler`, so per-module registration cannot be
  composed without framework-specific plumbing.
- **Assumption:** Use one central `commands::register()` that owns the single
  `generate_handler!` list; each family module owns its handlers but does not
  have its own Tauri registration function. This satisfies the intent of a
  single registration point while respecting the framework.
- **Assumption:** The 400-line rule counts production code only; colocated
  `#[cfg(test)]` modules are excluded, as approved.
- **Assumption:** The exact 34-name order in the current `lib.rs` list is the
  contract, even if Tauri would accept a different order.
- **Assumption:** The product document's 2,279-line/~80-command figures are
  stale and must be corrected to the verified 2,156-line/34-command state.
- **Assumption:** A packaged smoke is required even though this is a
  behavior-preserving refactor, because command registration is an IPC
  boundary that unit tests cannot fully prove.

## References

- `conductor/product.md` — 1.4.0 Foundation and split-command goal.
- `conductor/tech-stack.md` — Tauri 2, React, Rust workspace layout.
- `src-tauri/src/commands.rs` — current monolith.
- `src-tauri/src/lib.rs` — current registration list and app setup.
- `conductor/workflow.md` — phase gate and verification commands.
