# Phase 4 verification — Format notifications with local time and zone

- **Track:** `20261201-prayer-time-correctness`
- **Branch:** `fix/20261201-prayer-time-correctness`
- **Phase base:** `1bafe4b58e8dbf10f5d903c3962c340e8e398e65`
- **Date:** 2026-12-01
- **Covers:** FR-4, AC-2, NFR-4

## Files changed

| File | Change |
| --- | --- |
| `src-tauri/src/scheduler/mod.rs` | Pure `notification_body` formatter using `jiff::tz::TimeZone::get` + `Timestamp::to_zoned`; `fire_prayer` resolves the stored location zone under the existing DB lock and passes `"UTC"` when absent/failed; four fixed-instant tests |

No other file changed. `src-tauri/src/commands.rs` was not modified.

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P4.T1 — pure notification formatter using the resolved zone | done | `notification_body(prayer_name, instant, timezone)`; zones resolved via `jiff::tz::TimeZone::get`; invalid/unknown zone falls back to UTC wall time labelled `(UTC)`; host zone never read |
| P4.T2 — wire formatter into `fire_prayer` without changing firing instants | done | `crate::commands::resolve_stored_location(&conn)` read inside the existing toggle lock; `.ok().flatten().map(|loc| loc.timezone).unwrap_or_else(\|\| "UTC".to_string())`; body now comes from `notification_body`; title, event names, and payload shape unchanged |
| P4.T3 — test Jakarta, actual-UTC, manual-device, and invalid-zone cases | done | Four tests in `scheduler::tests` with fixed instant `2026-08-20T06:00:00Z` |

## Gate

Command (exact):

```text
pnpm verify
```

**Exit code: 0**

Frontend portion (`pnpm check:ui` then `pnpm test`):

```text
$ pnpm check && pnpm exec tsc --noEmit
$ biome check .
Checked 141 files in 633ms. No fixes applied.
Found 1 warning.            # pre-existing e2e/recitation.spec.ts:285 unused parameter
$ vitest run

 Test Files  30 passed (30)
      Tests  272 passed (272)
```

Rust portion (`cargo fmt --all --check`, Clippy `--all-targets --all-features -D warnings`, then tests):

```text
Finished `dev` profile [unoptimized + debuginfo] target(s) in 4.75s   # clippy, no warnings
running 85 tests   -> 85 passed; 0 failed (rafiq_lib unit)
running 0 tests    ->  0 passed; 0 failed (rafiq bin)
running 6 tests    ->  6 passed; 0 failed (tests/storage.rs)
running 172 tests  -> 172 passed; 0 failed (rafiq_core unit)
running 0 tests    ->  0 passed; 0 failed (rafiq_lib doctests)
running 0 tests    ->  0 passed; 0 failed (rafiq_core doctests)
```

Workspace Rust total: **263 passed, 0 failed, 0 ignored** (was 259 at the phase base; +4 new scheduler tests). `cargo fmt --all --check` clean; Clippy `-D warnings` clean.

## Notification body evidence

Fixed instant `2026-08-20T06:00:00Z`; exact strings asserted by the new tests:

| Case | Timezone argument | Asserted body |
| --- | --- | --- |
| Jakarta (AC-2) | `Asia/Jakarta` | `Dhuhr prayer time — 13:00 (Asia/Jakarta)` |
| Actual UTC location | `UTC` | `Dhuhr prayer time — 06:00 (UTC)` |
| Manual device zone (Phase 1 device IANA zone) | `America/New_York` | `Dhuhr prayer time — 02:00 (America/New_York)` |
| Invalid zone fallback | `Mars/Olympus_Mons` | `Dhuhr prayer time — 06:00 (UTC)` |

The Jakarta test also asserts the body does **not** contain `06:00 UTC`. All four tests use a fixed instant, so the result is independent of the host zone (NFR-1); the device zone is only ever the string passed in, never read inside the formatter.

## Preserved behaviour

- `compute_next_prayer`, its UTC date basis, and `next_prayer_including_tomorrow` were not touched.
- Firing instants, the 60 s/61 s sleep and reschedule logic, skip/grace handling, and `should_fire` are unchanged.
- `notification_enabled`/`adhan_enabled` toggles are read exactly as before (same lock, same tolerant defaults).
- Event names `prayer-fired` / `prayer-time` and their payload `{ prayer, time }` are unchanged; the title remains `Time for {Prayer}`.
- No dependency added; no frontend or Conductor state file changed.

## Deviations

None. The only file in Touches that changed is `src-tauri/src/scheduler/mod.rs`.

## Notes

- TDD: the four tests were added first and failed to compile with `E0425: cannot find function notification_body`, then the formatter was added and all 11 scheduler tests passed before the full gate.
- `jiff::Timestamp::from_second` is infallible for prayer instants (chrono range is far inside jiff's), so the conversion uses `expect` rather than a dead fallback branch.

## Primary verification

The primary agent independently inspected the Phase 4 diff and reran the gate.

- Starting tree: clean; phase commits `512a548` (implementation/tests) and `b69bfe5` (evidence); `git diff --check 1bafe4b..HEAD` exited 0.
- Scope: only `src-tauri/src/scheduler/mod.rs` and the evidence file changed.
- Read-back: `notification_body` uses `TimeZone::get` plus `Timestamp::to_zoned`; invalid zones fall back to UTC wall time labelled `UTC`; `fire_prayer` resolves the stored location zone under the existing lock; title, payloads, toggles, and scheduling logic are unchanged.
- Command: `pnpm verify`
- Exit code: **0**
- Elapsed: **44.15 s**
- Results: Biome 141 files with only the pre-existing warning; tsc clean; Vitest **30 files / 272 tests passed**; rustfmt/Clippy clean; Rust **263 passed** (85 lib + 0 bin + 6 integration + 172 core + 0 doctests), including all four new notification-body tests.
- Evidence log: `.conductor/evidence/phase-4-verify.log`
