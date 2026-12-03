# PR #19 changed-line coverage fix

**Date:** 2026-12-03
**PR:** https://github.com/mansyar/rafiq/pull/19
**Fix commit:** `63b1368`

## Failure

The first CI run on the completed track failed only the
`Changed-line coverage (80%)` job:

- TypeScript: `348/362` covered (`96.1%`), passed.
- Rust: `324/454` covered (`71.4%`), below the 80% threshold.

The uncovered Rust lines were concentrated in the ten new
`#[tauri::command]` wrappers in `src-tauri/src/commands/quran_notes.rs`.
The existing tests call the `*_impl` functions directly, so the wrappers'
lock-and-delegate transport bodies never executed.

## Fix

`63b1368` adds a `tauri` dev-dependency with the `test` feature and a
`tauri_wrappers_roundtrip_over_mock_ipc` test. The test:

- builds a `tauri::test` MockRuntime app with the real `AppState`;
- registers all ten Quran-notes wrappers through `generate_handler!`;
- creates a mock webview;
- invokes each wrapper through `InvokeRequest` / `get_ipc_response`;
- asserts the returned values, including bookmark add/read/remove, ayah and
  surah notes, progress, and the reading summary.

The wrapper bodies are now genuinely exercised. No exclusion, `#[ignore]`,
coverage threshold change, or change to `scripts/diff-coverage.mjs` was made.
The app test count rises from 134 to 135.

A second CI run exposed a platform bug in the test itself: it sent every IPC
request to `http://tauri.localhost`. Tauri's documented test origin is
`http://tauri.localhost` on Windows/Android and `tauri://localhost` elsewhere;
on Linux the wrong origin made the capability check reject the command with
`list_quran_bookmarks not allowed. Plugin not found`. The test now selects the
documented origin per platform.

## Verification

- `cargo test -p rafiq --lib commands::quran_notes`: 11 passed, 0 failed.
- `pnpm verify`: exit 0; 42 Vitest files / 394 tests; Rust 135 app +
  6 integration + 188 core; Biome/tsc/fmt/Clippy clean.
- `git diff --check`: exit 0.
- Local changed-line reproduction with `pnpm test:ci` plus
  `pnpm coverage:diff --base origin/main`:
  - TypeScript: `348/362` covered (`96.1%`)
  - Rust: `430/449` covered (`95.8%`)
  - overall exit 0

Logs:

- `.conductor/evidence/pr19-coverage-fix.log`
- `.conductor/evidence/pr19-rust-coverage.log`
- `.conductor/evidence/pr19-diff-coverage.log`

No product behavior, schema, command contract, or version changed.
