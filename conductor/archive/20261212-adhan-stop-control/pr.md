# Adhan Stop Control — PR #61

- PR: https://github.com/mansyar/rafiq/pull/61
- Branch: `fix/20261212-adhan-stop-control` → `main`
- Feature head: `eaf2a60` (`conductor(verification): Record origin/main merge and post-merge verify`; includes merge of `origin/main` at `bb4a599`)

## Summary

Users can now stop a playing adhan from three surfaces: a **Stop adhan** button on the prayer prompt while audio plays (FR-1), **Dismiss / Esc** on the prompt which now also stop playback while preserving the dismissed semantics (FR-2), a minimal in-window playing indicator with Stop when the prompt is not visible (FR-3), and an always-available **Stop adhan** tray menu item that emits a stop event and is a safe no-op when idle (FR-4). Stopping affects only the current playback: it pauses + rewinds via one shared handler, never logs the prayer, and later prayers still fire (FR-5). Scheduler semantics, dependencies, and lockfiles are unchanged (NFR-1); en/id strings added (NFR-2).

## What happened

- Phase 1 (`c07dfe0`, `1667ccf`, `ecfe0ba`): shared playback store (`src/lib/adhan-playback.ts`), prompt Stop/Dismiss/Esc wiring, in-window indicator, tray `StopAdhan` item emitting `adhan-stop-requested`, en/id strings, unit + E2E coverage. Recorded minimal deviations: the shared store, the `stopAdhan` tray-label DTO field, the pure tray model in `mod.rs`, and the mock emitter bridge for E2E.
- Review round 1: PASS WITH FINDINGS — F1 (Medium): a stop issued while `play()` was pending could be overridden by the pending start or surface a spurious blocked-autoplay notice; F2 (Low): E2E listener predicate not updated for the third listener. Fix Phase R1 (`8e3904a`) added a playback-generation guard plus deferred-play unit tests and raised the E2E threshold to >= 3.
- Review round 2 re-review: PASS (F1/F2 resolved, no new findings, no regressions).
- Branch update: main advanced 11 commits (PR #60) past the original PR base and the PR showed conflicting with no check runs created for the pre-merge head; merged `origin/main` (`bb4a599`, sole conflict the `tracks.md` registry line, resolved keeping both tracks), reran `pnpm verify` exit 0, pushed `eaf2a60`.

## Requirements

| AC | Requirement | Status |
|---|---|---|
| AC-1 | Prompt Stop adhan while playing; pause + rewind; control disappears once stopped/ended | PASS |
| AC-2 | Dismiss/Esc stop playback; dismissed-set semantics preserved | PASS |
| AC-3 | In-window playing indicator with Stop when prompt not visible | PASS |
| AC-4 | Tray Stop adhan via event; safe no-op when idle | PASS |
| AC-5 | `pnpm verify` exits 0 | PASS |

## Verification

| Layer | Evidence |
|---|---|
| Local gate | `pnpm verify` 10/10 exit 0 (primary rerun at phase, R1, integrated, and post-merge gates); adhan E2E 8/8 locally; phase/integrated records in `verification/` |
| Review | `review.md` PASS (round 2) |
| CI run 48942189859 (head `eaf2a60`) | Dependency audit (Cargo, npm) — success; Accessibility (axe, Chromium) — success; Frontend (biome, tsc, vitest) — success; Rust test + coverage — success; Rust lint (fmt, clippy) — success; Windows native smoke (migration + IPC) — success; Windows native smoke (installed package) — success; macOS native smoke (launch + migration) — success; Linux native smoke (WebDriver, Xvfb) — success; Changed-line coverage (80%) — success |
| E2E run 48942189882 (head `eaf2a60`) | E2E (windows-latest · Vite + mock) — success; E2E (ubuntu-latest · Vite + mock) — success; E2E (macos-15-intel · Vite + mock · shard 1/2) — success; E2E (macos-15-intel · Vite + mock · shard 2/2) — success |
