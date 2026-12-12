# Adhan stop control — Implementation Plan

> **Branch:** `fix/20261212-adhan-stop-control`
> **Base:** `main` @ `1d9b3a0d24917d467d8c832e0d18e2e3d1d34c3a`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Stop controls for scheduled adhan playback

- **Goal:** users can stop a playing adhan from the prompt, the main window, or the tray.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:** `src/components/adhan-player.tsx`, `src/components/prayer-prompt.tsx`, `src-tauri/src/tray/runtime.rs`, `src/i18n/locales/{en,id}.json`, tests + `e2e/adhan.spec.ts`
- **Verification:** `pnpm verify`
- **Status:** pending

- [ ] **P1.T1: Playback stop plumbing** — covers: FR-3, FR-5, AC-3
  - [ ] **P1.T1.1: Stop wiring** — shared playback state (or event) so `AdhanPlayer` exposes pause+reset; minimal playing indicator with Stop when no prompt is visible
- [ ] **P1.T2: Prompt + tray surfaces** — covers: FR-1, FR-2, FR-4, AC-1, AC-2, AC-4
  - [ ] **P1.T2.1: Prompt controls** — Stop button while playing; Dismiss/Esc stop playback too, prompt logging semantics unchanged
  - [ ] **P1.T2.2: Tray item** — "Stop adhan" menu item emitting the stop event; safe no-op when idle
- [ ] **P1.T3: Strings, tests, evidence** — covers: AC-5, NFR-2
  - [ ] **P1.T3.1: i18n** — en/id strings for the new controls
  - [ ] **P1.T3.2: Tests + evidence** — unit coverage + E2E stop cases; `pnpm verify` green; per-job CI conclusions named in evidence

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261212-adhan-stop-control/verification/phase-1.md
-->
