# Pre-prayer reminder notification (customizable lead) — Implementation Plan

> **Branch:** `feat/20261212-pre-prayer-reminder`
> **Base:** `main` @ `0be6d28367f49b8a050769fe6dc0a93e30d86b9c`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Reminder channel end-to-end

- **Goal:** optional lead-minutes reminder notification before each enabled prayer, configurable in Settings.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:** `src-tauri/src/scheduler/mod.rs`, `src-tauri/src/commands/prayer.rs` (only if the permission/reschedule path needs the new key), `src/lib/prayer.ts`, the prayer/notification settings UI component(s), `src/i18n/locales/{en,id}.json`, related tests
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Rust scheduler reminder channel** — covers: FR-1, FR-2, FR-3, AC-1, AC-2
  - [x] **P1.T1.1: Lead parsing** — `reminder_lead_minutes` load/parse/clamp (off cases, 1–60, >60→60) following `read_toggle` precedent
  - [x] **P1.T1.2: Two-stage targets** — next-event computation over (instant−lead, instant) per enabled prayer with once-per-instant watermark and stale-skip; reminder fires notification-only with the countdown body; at-time channels untouched
  - [x] **P1.T1.3: Unit tests** — parsing/clamp table, ordering, dedupe, stale-skip, per-prayer gating, body format
- [x] **P1.T2: Settings UI + helpers** — covers: FR-4, FR-5, AC-3, AC-4
  - [x] **P1.T2.1: TS helpers** — get/set lead in `src/lib/prayer.ts` mirroring the enabled toggles; enabling >0 routes through the existing permission-request path
  - [x] **P1.T2.2: Settings control** — Off + 5/10/15/30 presets + custom input (clamp 1–60), immediate reschedule, en+id strings, component/helper tests
- [x] **P1.T3: Gate + evidence** — covers: AC-5
  - [x] **P1.T3.1: Full verify** — `pnpm verify` exit 0 (foreground re-run on load flakes, recorded honestly)
  - [x] **P1.T3.2: Evidence** — commands/results table incl. per-job CI conclusions named (never summarized unchecked)

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261212-pre-prayer-reminder/verification/phase-1.md
-->

**Result:** verified  
**Checkpoint:** 22c8b778
**Evidence:** conductor/tracks/20261212-pre-prayer-reminder/verification/phase-1.md
