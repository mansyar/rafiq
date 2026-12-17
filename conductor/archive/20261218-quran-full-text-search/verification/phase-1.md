# Phase 1 Verification — Core ayah search and command contract

| Field | Value |
| --- | --- |
| Track | `20261218-quran-full-text-search` — Quran full-text search |
| Phase | 1 — Core ayah search and command contract |
| Date | 2026-12-18 |
| Branch | `feat/20261218-quran-full-text-search` |
| Phase base | `bf05337f3b3bf840de5d5e39f13b96263b50d37d` |
| Phase head | `7c2d062ff1e913b6f02fd6dd4693da6e8bc72336` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (Rust, targeted) | `cargo test -p rafiq-core quran::search` | 0 | 18 new `quran::search` unit tests passed (303 filtered out) |
| unit (Rust, targeted) | `cargo test -p rafiq commands::quran` | 0 | 26 quran command tests passed, including 3 new `search_ayahs` tests |
| unit (Rust, targeted) | `cargo test -p rafiq commands::contract_tests` | 0 | 2 passed: registered list matches 58-command contract and has no duplicates |
| unit (Rust, targeted) | `cargo test -p rafiq commands::size_tests` | 0 | 1 passed: command modules stay within the 400-line production budget |
| gate (versions) | `pnpm verify` → `pnpm check:versions` | 0 | package / tauri / app / core / lock all `1.8.0` |
| static (UI) | `pnpm verify` → `pnpm check:ui` | 0 | Biome checked 267 files with no fixes; `tsc --noEmit` clean |
| unit (frontend) | `pnpm verify` → `pnpm test` | 0 | 66 files, 783 tests passed |
| unit (packs) | `pnpm verify` → `pnpm test:packs` | 0 | 7 tests passed |
| unit (audit) | `pnpm verify` → `pnpm test:audit` | 0 | 38 tests passed |
| unit (diff-coverage) | `pnpm verify` → `pnpm test:diff-coverage` | 0 | 21 tests passed |
| unit (native-smoke) | `pnpm verify` → `pnpm test:native-smoke` | 0 | 89 tests passed |
| unit (schema-compat) | `pnpm verify` → `pnpm test:schema-compat` | 0 | 13 tests passed |
| static (Rust) | `pnpm verify` → `pnpm check:rust` | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (Rust) | `pnpm verify` → `cargo test --workspace` | 0 | 214 app unit + 321 `rafiq-core` + 6 storage integration + 1 pack-startup test passed (542 total), 0 failed; includes 18 new core search tests and 3 new command tests |
| gate | `pnpm verify` | 0 | Summary: 10/10 steps passed in 69.71s |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | Case-insensitive multi-token queries match only ayahs where one field contains all tokens, in any order, in Mushaf order; regex metacharacters are treated literally. | `crates/rafiq-core/src/quran/search.rs`: `latin_matching_is_case_insensitive`, `token_and_requires_all_tokens_in_one_field`, `token_order_does_not_matter`, `results_are_in_mushaf_order`, `regex_metacharacters_are_matched_literally` (`Allah[1]` literal match, `God.*` no match) | pass |
| AC-4 | An undiacritized Arabic query matches Uthmani text containing harakat/tatweel and alef variants; a fully diacritized query matches too; a diacritics-only query returns no matches. | `crates/rafiq-core/src/quran/search.rs`: `normalize_strips_arabic_harakat_and_tatweel`, `normalize_folds_arabic_letter_variants`, `arabic_matching_ignores_harakat_and_alef_variants` (plain vs vocalized `إياك نعبد` equal; alef wasla `الحمد لله`), `arabic_matching_folds_ta_marbuta_and_alef_maqsura`, `empty_short_and_normalization_empty_queries_return_no_matches` | pass |
| AC-5 | Result lists never exceed 50; `total_matches` is accurate; a query with more than 50 matches reaches the result count; core clamps out-of-range limits. | `crates/rafiq-core/src/quran/search.rs`: `limit_defaults_to_50_and_clamps_out_of_range_values` (None/999 → 50, 0 → 1, 5 → 5), `total_matches_counts_every_match_beyond_the_cap` (independent full-corpus count); `src-tauri/src/commands/quran.rs`: `search_ayahs_impl_clamps_limit_to_1_through_50`. The UI refine note is Phase 2 scope. | pass (phase scope) |
| AC-12 | The `search_ayahs` command is registered, the command-contract test passes with 58 commands, the E2E mock handles it, and the typed frontend wrapper is covered by tests. | `src-tauri/src/commands.rs`: `quran::search_ayahs` in `generate_handler!`, `EXPECTED_COMMANDS` length 58; `commands::contract_tests::registration_list_matches_the_command_contract` and `registration_list_has_no_duplicate_commands` pass; `search_ayahs_impl_returns_serializable_response_shape` verifies response shape. Frontend wrapper and E2E mock are Phase 2 tasks (P2.T1.1, P2.T3.4). | pass (phase scope) |

## Tasks

| Task | Status | Commit | Evidence |
| --- | --- | --- | --- |
| P1.T1 — Implement normalized ayah search in core | done | `2f2e129` | `crates/rafiq-core/src/quran/search.rs` (normalization, matching, result types, 18 tests); `crates/rafiq-core/src/quran/mod.rs` (module + re-exports) |
| P1.T2 — Expose and register the `search_ayahs` Tauri command | done | `7c2d062` | `src-tauri/src/commands/quran.rs` (`search_ayahs_impl`, `#[tauri::command] search_ayahs`, 3 unit tests); `src-tauri/src/commands.rs` (registered handler + contract list 57 → 58) |

## Evidence Paths

- `crates/rafiq-core/src/quran/search.rs` — core search implementation and 18 unit tests
- `crates/rafiq-core/src/quran/mod.rs` — `mod search` declaration and public re-exports
- `src-tauri/src/commands/quran.rs` — `search_ayahs_impl`, Tauri command wrapper, 3 unit tests
- `src-tauri/src/commands.rs` — `generate_handler!` entry and 58-command contract guard
- `conductor/tracks/20261218-quran-full-text-search/verification/phase-1.md` — this report

## Deviations

None. All code and test changes stayed within the phase `Touches`; no new dependency, schema change, content source, or network call was introduced, and no Conductor state file was edited.

## Notes

- `rafiq_core::quran::search_ayahs(query, limit)` scans the existing `all_surahs()` snapshot in memory per query — one pass over 6,236 ayahs × 4 fields, no I/O or new dependencies (NFR-1, NFR-2).
- Normalization strips Arabic harakat, Quranic annotation signs, tatweel, bidi/format marks, and variation selectors; folds alef forms (including alef wasla) to `ا`, `ى` to `ي`, `ة` to `ه`, `ؤ` to `و`, `ئ` to `ي`; lowercases Latin text. Punctuation is kept literal; punctuation-only/whitespace-only/diacritics-only/bidi-only queries yield no tokens and zero matches without panicking.
- Queries whose trimmed form is shorter than 2 characters return zero matches at the core boundary as well as the UI gate in Phase 2 (FR-1/FR-3).
- Matching is token-AND within a single field (`arabic`, `sahih`, `clear`, `kemenag`); token order is irrelevant. Each match returns `matched_fields` in field order with the original unmodified field text, plus surah id, ayah number, Arabic/English/Indonesian/transliteration names, so no per-row follow-up call is needed.
- Results preserve snapshot Mushaf order; `limit` defaults to and caps at 50 and is clamped to 1–50; `total_matches` counts every matching ayah beyond the cap.
- During development, one core test initially expected a Latin query (`Allah`) to match the Arabic field; the expectation was corrected to assert the two Latin translation fields for that query and a separate Arabic query (`الله`) for the Arabic field, with no implementation change. The final `pnpm verify` run was the first full-gate pass after the implementation commits.
- The evidence file is committed separately from the implementation commits; `Phase head` above identifies the implementation commit `7c2d062`.

## Primary verification

Verified independently by the primary agent on `2026-12-18` against `HEAD` `c1261bf247509be1a094969d276e8b6c971f5bbc`:

- Guard: working tree clean, no state or secret violations, no files outside `Touches`, evidence present, all reported commits accounted for and squashed.
- Command: `pnpm verify` — exit code 0 — summary: `10/10 steps passed in 28.18s` (`check:versions`, `check:ui`, `test` 66 files / 783 tests, `test:packs` 7, `test:audit` 38, `test:diff-coverage` 21, `test:native-smoke` 89, `test:schema-compat` 13, `check:rust` fmt + clippy `-D warnings`, `cargo test --workspace` 214 + 6 + 321 + 1 = 542 passed, 0 failed).
- Acceptance criteria re-checked: AC-3/AC-4/AC-5/AC-12 have tests or explicit phase-scope evidence as listed above; no gaps found.
- Result: **pass**.
