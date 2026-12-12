# Phase 1 Verification — Pre-Prayer Reminder

- Track: `20261212-pre-prayer-reminder`
- Phase: 1
- Date: 2026-12-12
- Branch: `feat/20261212-pre-prayer-reminder`
- Base: `fb6620371cd85eae9f3c7969a49314452a72ba83`
- Head: `fb6620371cd85eae9f3c7969a49314452a72ba83` (base; the task commit is the child of this commit and contains this evidence file)
- Result: PASS

## Commands

| Command | Exit code | Evidence |
|---|---|---|
| `cargo test --manifest-path src-tauri/Cargo.toml scheduler` | 0 | 58 scheduler tests passed, including new lead/reminder tests |
| `cargo test --manifest-path src-tauri/Cargo.toml commands::prayer` | 0 | 14 tests passed, including `request_notification_permission_roundtrip_over_mock_ipc` |
| `pnpm exec vitest run src/lib/prayer.test.ts src/pages/settings.test.tsx` | 0 | 95 tests passed (after one test-fix iteration for the Indonesian-locale helper) |
| `pnpm exec biome check <changed TS/JSON files>` | 0 | No issues on the 6 changed TS/JSON files |
| `cargo fmt --manifest-path src-tauri/Cargo.toml --all` | 0 | Formatted `src-tauri/src/scheduler/mod.rs` only |
| `pnpm verify` (first run) | 1 | Failed on `cargo fmt --check` diffs in `scheduler/mod.rs`, one Biome import-order error in `src/lib/prayer.test.ts`, and one Biome a11y error (`role="group"` in `settings.tsx`); fixed mechanically (fmt, import sort, semantic `<fieldset>`) |
| `pnpm verify` (rerun, foreground) | 0 | 10/10 steps passed in 241.55s: check:versions, check:ui (Biome + tsc), test (759 vitest tests), test:packs (7), test:audit (38), test:diff-coverage (21), test:native-smoke (89), test:schema-compat (13), check:rust (fmt + clippy `-D warnings`), cargo test --workspace (206 lib + 6 storage + 303 core + 1 startup-seed) |

No CI jobs were checked in this phase; local evidence only. Per-job CI conclusions were not run or summarized.

## Acceptance criteria

| AC | Requirement | Verification |
|---|---|---|
| AC-1 | Rust tests: lead parsing/clamp table, two-stage ordering, dedupe, stale-skip, per-prayer gating | `parse_reminder_lead_minutes` table test; `select_next_target` ordering/tie/lead>gap/watermark tests; core reminder fire-once + stale-skip tests; DB test `scheduled_target_applies_lead_clamp_gating_and_master_independence` — all passed under `cargo test scheduler` and the full workspace run |
| AC-2 | Reminder body format `"<Prayer> in N minutes — HH:MM (<zone>)"`; at-time notification unchanged | `reminder_body` tests (Jakarta zone, invalid-zone UTC fallback) passed; existing `notification_body` tests (title/body/DST/fallback) unchanged and passing |
| AC-3 | Settings UI round-trip 0/5/10/15/30 + custom, clamp 1–60, immediate reschedule, en+id | `src/lib/prayer.test.ts` clamp/get/set tables incl. invoke sequence `[set_setting, request_notification_permission, reschedule_prayer_notifications]` for lead > 0; `src/pages/settings.test.tsx` preset render/selection, preset persist, custom apply + clamp-to-60, save-error alert, Indonesian localization — all passed |
| AC-4 | Enabling lead > 0 requests notification permission through a code-inspectable call site | `setReminderLeadMinutes` calls `requestNotificationPermission()` only when lead > 0 (unit-tested invoke sequence; no permission call for 0); Rust command `request_notification_permission` in `src-tauri/src/commands/prayer.rs` round-trips over mock IPC — see Deviation 1 |
| AC-5 | `pnpm verify` exits 0 | Rerun exit 0, 10/10 steps (see Commands) |

## Evidence paths

- `src-tauri/src/scheduler/mod.rs` — lead parsing, two-stage `ScheduledTarget`/`Stage`, `select_next_target`, `compute_next_scheduled_target`, reminder watermark, `fire_reminder`, `reminder_body`, tests
- `src-tauri/src/commands/prayer.rs` — `request_notification_permission` command + mock-IPC test
- `src-tauri/src/commands.rs` — command registration + frozen contract list (56 → 57)
- `src/lib/prayer.ts` / `src/lib/prayer.test.ts` — `clampReminderLeadMinutes`, `getReminderLeadMinutes`, `setReminderLeadMinutes`, `requestNotificationPermission` + tests
- `src/pages/settings.tsx` / `src/pages/settings.test.tsx` — reminder-lead fieldset (Off + 5/10/15/30 presets + custom 1–60) + UI tests
- `src/i18n/locales/en.json` / `src/i18n/locales/id.json` — `settings.prayerPreferences.reminderLead*` keys (parity enforced by existing locale test, green in full suite)

## Deviations

1. **FR-5 permission flow (smallest deviation, recorded per brief).** The spec assumes an existing notification-permission flow used when enabling `notification_enabled`. Repository inspection found none: no `requestPermission`/`plugin-notification` usage in `src/`, no JS notification plugin dependency, and no Rust permission call site. Rather than add a new JS dependency (NFR-1 forbids new dependencies), a generic Rust command `request_notification_permission` was added in `src-tauri/src/commands/prayer.rs` using the already-present `tauri-plugin-notification` Rust API, registered in `src-tauri/src/commands.rs` (contract list 56 → 57, order-matched), and invoked from TS via `setReminderLeadMinutes` whenever the lead is set above 0. Behavior matches FR-5's intent (same trigger point class: enabling a notification feature) with no new dependency. `commands.rs` was touched only for this registration/contract entry.
2. **Reminder notification title.** The spec pins the body format only. The title is `"{Prayer} coming up"` (e.g. "Dhuhr coming up"), following the existing `notification_body` style of capitalized prayer name + plain text.
3. **Reminder on-tick tolerance.** Selection-time stale-skip is strict (`scheduled <= now` at compute/start/resume is skipped, at-time target retained). A retained reminder target fires when a tick lands within 30 s after its due instant (`REMINDER_TICK_TOLERANCE`); in production the loop wakes at the exact due time via the final exact heartbeat remainder, so the tolerance only absorbs scheduling jitter and never fires a selection-time-stale reminder.

## Notes

- The scheduler keeps one retained target; `select_next_target` considers the next six upcoming enabled prayers so a lead larger than the gap to the previous prayer still resolves earliest-first, and the target is recomputed fresh after each firing.
- A fired (or stale-skipped) reminder watermarks its prayer instant (`reminded_through`, monotonic max in `SchedulerCore`), so changing the lead never re-fires a reminder for an instant that already had one; the at-time stage is unaffected and still fires through the unchanged `ReconcileState` grace logic.
- Reminder firing is notification-only: it re-checks the per-prayer switch under lock, ignores the `notification_enabled` master (FR-2), and emits no `prayer-fired`/`prayer-time` events and no adhan.
- `SchedulerCore::set_target` (pre-existing helper) is now used only by tests and was marked `#[cfg(test)]` to keep clippy `-D warnings` green; production uses `set_scheduled_target`.
- Lead values are clamped in both layers: TS `clampReminderLeadMinutes` on write, Rust `parse_reminder_lead_minutes` on read (>60 → 60; absent/0/negative/unparseable → off).
