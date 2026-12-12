# Review — Pre-Prayer Reminder

- Track: `20261212-pre-prayer-reminder`
- Branch: `feat/20261212-pre-prayer-reminder`
- Reviewer: conductor-reviewer delegate (round 1), read-only
- Reviewed range: `fb66203..214a0b1` (phase head `22c8b778`)
- Verdict: **PASS** (no critical/high findings)
- Fix round 1: commit `c5111fa`; primary reran `pnpm verify` — exit 0, 10/10 steps in 31.31s

## Findings

| # | Severity | Location | Finding | Disposition |
|---|---|---|---|---|
| 1 | medium | `src-tauri/src/scheduler/mod.rs:508` | Reminder-stage `Reconcile::Skip` returned `Tick::Skip` without clearing `self.target`; latent busy-spin (unreachable via `select_next_target` anchoring) | **Fixed** (`c5111fa`): clears target; unit test asserts Skip then NeedTarget |
| 2 | medium | `src/pages/settings.tsx:111` | Persisted custom lead (e.g. 45) never displayed after reload (draft-only binding) | **Fixed** (`c5111fa`): draft synced from query for non-preset values; component test for stored 45 |
| 3 | low | `src/lib/prayer.ts:224` | Permission rejection after persist skipped reschedule; stale pressed state on error | **Fixed** (`c5111fa`): reschedule runs in finally after persist; settings invalidates query on mutation error; tests added |
| 4 | low | `src-tauri/src/scheduler/mod.rs:416` | 30s on-tick tolerance can fire a retained reminder up to 30s late after brief suspend, vs FR-3 literal "never fired late"; selection-time stale-skip strict (documented Deviation 3) | **Accepted** — bounded scheduling-jitter absorption; loop wakes on exact final remainder in production; deviation recorded in `phase-1.md` and `integrated.md` |
| 5 | low | `src-tauri/src/scheduler/mod.rs:430` | `reminded_through` watermark is in-memory only; restart inside lead window + immediate lead shortening could re-remind the same instant (FR-3 at-most-once edge) | **Accepted limitation** — requires restart in-window plus immediate lead change; persisting the watermark is future debt, not in spec scope |
| 6 | low | `src-tauri/src/scheduler/mod.rs:780` | `reminder_body` produced "in 1 minutes" for lead=1 | **Fixed** (`c5111fa`): singular "1 minute"; lead=1 assertion added; ≥2 unchanged |
| 7 | low | `src/lib/prayer.ts:202` | TS getter read "10.5" as 10 while Rust treats it as off (hand-edited value only) | **Fixed** (`c5111fa`): strict integer parse parity with Rust; test added |

## Reviewer summary (round 1)

PASS: FR-1 parse/clamp, FR-2 two-stage notification-only firing with per-prayer gating and master independence plus unchanged at-time channels, FR-3 selection stale-skip/earliest-first/lead>gap and in-session watermark, FR-4 settings control — all pinned by genuine behavior tests. FR-5 deviation minimal/safe (one no-arg Rust command using the already-present plugin, order-matched in the frozen 57-command contract, mock-IPC proven, no new dependency). DST covered via shared helper pinned by existing notification_body tests. Full gate not rerun by reviewer; relied on recorded double `pnpm verify` 10/10.

## Fix round 1 verification

- Delegate: targeted TS (99) + Rust scheduler (59) passed; `pnpm verify` 10/10 on retry after fmt/Biome fixes.
- Primary independent rerun at `c5111fa`: `pnpm verify` exit 0, 10/10 steps in 31.31s.
- Round 1 of max 2 fix rounds used; no second round needed (no critical/high; remaining lows explicitly accepted above).
