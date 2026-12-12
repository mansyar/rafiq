# Phase 1 Verification — Stop controls for scheduled adhan playback

- Track: `20261212-adhan-stop-control` (Adhan stop control)
- Phase: 1 — Stop controls for scheduled adhan playback
- Date: 2026-12-12
- Branch: `fix/20261212-adhan-stop-control`
- Base commit: `2598148414fbd8ab7c6e7b93fec56b9ac29a1a2c`
- Head commit (code): `ecfe0bae5d7c21f31a35f540bbd9e6dc5569626b` (evidence commit follows on top)
- Result: **verified**

## Implementation summary

- New shared zustand store `src/lib/adhan-playback.ts` tracks `playing` / `promptVisible` and holds a
  registered stop handler; `stopAdhan()` invokes it (safe no-op when none is registered). The tray stop
  event name is `adhan-stop-requested` (`ADHAN_STOP_EVENT`, mirrored in Rust `tray::ADHAN_STOP_EVENT`).
- `AdhanPlayer` registers a pause + rewind (`currentTime = 0`) + `markStopped()` handler, listens for the
  tray stop event, marks stopped on natural `ended`, and renders a minimal playing indicator with a Stop
  button only while playing and no prompt is visible (FR-3). The blocked-autoplay notice is unchanged and
  independent.
- `PrayerPrompt` renders a Stop button in the footer while playing (FR-1); Stop pauses + rewinds without
  closing the prompt or logging. Dismiss and Esc route through the existing `dismiss`, which now also
  stops playback while preserving the dismissed-set (location-local `logDate:prayer`) semantics and not
  logging (FR-2, FR-5). Auto-fade timeouts still only hide the prompt (playback continues; the FR-3
  indicator then appears).
- Tray: new always-enabled "Stop adhan" menu item (`stop-adhan`) between Show and Quit emits
  `adhan-stop-requested` to the frontend; idle emission is a safe no-op (FR-4). Rust diff is confined to
  `src-tauri/src/tray/mod.rs` (pure model) and `src-tauri/src/tray/runtime.rs`; scheduler firing semantics
  unchanged (NFR-1).
- i18n: `tray.stopAdhan`, `adhan.stop`, `adhan.playing` added to `en.json` and `id.json`. No new
  dependencies (`package.json` / lockfile untouched).

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (targeted) | `pnpm vitest run src/lib/adhan-playback.test.ts src/lib/tray-labels.test.ts src/components/adhan-player.test.tsx src/components/prayer-prompt.test.tsx` | 0 | 4 files, 37 tests passed |
| Full verify (attempt 1) | `pnpm verify` | 1 | Failed in `check:ui`: Biome formatter on the wrapped `__RAFIQ_EMIT_TAURI_EVENT__` assignment in `e2e/helpers/mock-tauri.ts`; collapsed to one line |
| Full verify (attempt 2) | `pnpm verify` | 0 | `[verify] summary: 10/10 steps passed in 29.57s` (versions, Biome + tsc, unit, packs, audit, diff-coverage ≥80%, native-smoke 89 pass, schema-compat 13 pass, `check:rust`, `cargo test --workspace`) |

Notes on verification scope: per the brief, no PR existed during this phase, so no CI per-job
conclusions exist to record; the table above records the local commands and exit codes precisely and does
not claim CI results. The new E2E cases in `e2e/adhan.spec.ts` are covered by the repo's E2E lane
(not part of `pnpm verify`); they were written against the existing mock-Tauri patterns. A real OS tray
click cannot be exercised in this environment — the tray path is covered by Rust unit tests for the pure
menu model, `cargo test --workspace` compilation of the runtime emission, the frontend unit test for the
`adhan-stop-requested` listener, and the E2E tray-event test via the bridge exposed on the mock.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | Prompt shows Stop adhan while playing; stop pauses + rewinds; control disappears once stopped/ended (FR-1) | `prayer-prompt.test.tsx` (Stop stops without logging, prompt stays open, Stop gone); `adhan-player.test.tsx` (pause once, `currentTime` 7.5 → 0); E2E "prompt Stop" case | pass |
| AC-2 | Dismiss or Esc stops playback; dismissed-set / no-re-prompt semantics preserved (FR-2) | `prayer-prompt.test.tsx` Dismiss and Esc cases (stop handler called, `log_prayer` not called); E2E Dismiss and Esc cases | pass |
| AC-3 | Playing with no prompt visible → minimal in-window indicator with Stop (FR-3) | `adhan-player.test.tsx` indicator tests (incl. promptVisible suppression/restore, natural `ended` hides, blocked notice shows no indicator); E2E re-trigger-suppressed-prompt indicator case | pass |
| AC-4 | Tray "Stop adhan" stops frontend playback via event; safe no-op when idle (FR-4) | Rust `tray/mod.rs` menu tests (Info → Show → StopAdhan → Quit); `runtime.rs` emits `adhan-stop-requested`; `adhan-player.test.tsx` tray-event case; E2E tray-event case incl. idle re-emission no-op | pass |
| AC-5 | Stop affects only current playback; later prayers still fire; stop does not log (FR-5) | Unit assertions that stop paths never call `log_prayer`; E2E prompt-Stop case re-triggers `asr` and asserts playback resumes | pass |
| NFR-1 | No new dependencies; scheduler unchanged; Rust diff confined to tray item + event emission | `package.json`/lockfile untouched; no scheduler diff; Rust changes only in `tray/mod.rs` + `tray/runtime.rs` | pass |
| NFR-2 | Verification green | `pnpm verify` attempt 2 exit 0 (10/10 steps) | pass |

## Evidence paths

- `src/lib/adhan-playback.ts`, `src/lib/adhan-playback.test.ts` — shared playback store + tests
- `src/components/adhan-player.tsx`, `src/components/adhan-player.test.tsx` — stop plumbing, indicator, tray listener
- `src/components/prayer-prompt.tsx`, `src/components/prayer-prompt.test.tsx` — prompt Stop, Dismiss/Esc stop
- `src-tauri/src/tray/mod.rs`, `src-tauri/src/tray/runtime.rs` — tray menu item + event emission
- `src/lib/tray-labels.ts`, `src/lib/tray-labels.test.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json` — labels/strings
- `e2e/adhan.spec.ts`, `e2e/helpers/mock-tauri.ts` — E2E stop cases + mock emitter bridge
- Commits: `c07dfe0` (P1.T1), `1667ccf` (P1.T2 + P1.T3.1 strings), `ecfe0ba` (P1.T3.2 E2E)

## Deviations

- `src/lib/adhan-playback.ts` (+ test) — new shared playback-state module (expressly anticipated by the
  brief's Touches note); smallest necessary home for cross-surface stop wiring.
- `src/lib/tray-labels.ts` (+ test) — TS DTO must grow the `stopAdhan` field to mirror the Rust
  `TrayLabels` struct sent by `set_tray_labels`.
- `src-tauri/src/tray/mod.rs` — pure tray model lives here (label field, `StopAdhan` action, menu order,
  tests); the runtime alone cannot keep the model contract/tests consistent.
- `e2e/helpers/mock-tauri.ts` — exposes the mock's event emitter as `window.__RAFIQ_EMIT_TAURI_EVENT__`
  (deviation) so E2E can simulate the Rust tray emission, which has no invoke command.

## Notes

- The tray stop item is always enabled (brief allows this); enable-only-while-playing would need a
  Rust↔frontend playing-state sync that does not exist.
- Rapid stop/start: `attemptPlay` always rewinds to 0 before playing and the stop handler rewinds after
  pausing, so re-triggering playback starts cleanly (covered indirectly by the E2E later-prayer case).
- One `pnpm verify` retry was used (Biome formatting in the mock helper); the fix was formatting-only and
  the rerun was fully green.
