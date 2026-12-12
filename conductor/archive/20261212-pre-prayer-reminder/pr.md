# Pre-Prayer Reminder Notification (Customizable Lead) — PR #59

- PR: https://github.com/mansyar/rafiq/pull/59
- Branch: `feat/20261212-pre-prayer-reminder` → `main`
- Feature head: `8f97652` (`test(scheduler): cover fire paths and reminder branches`)

## Summary

Adds an optional pre-prayer reminder: users pick a lead (off / 5 / 10 / 15 / 30 minutes, or custom 1–60) in Settings and get a second notification-only alert `"<Prayer> in N minutes — HH:MM (<tz>)"` before each prayer, independent of the per-prayer at-time channels and the master notification switch. Default stays off, so existing behavior is unchanged.

## What happened

- Phase 1 (`22c8b778`): Rust scheduler least-valid lead setting, two-stage target selection (earliest future instant; reminder skipped when lead > gap), in-session remind-once watermark, TS helpers + Settings control, en/id strings, permission request when lead > 0. Recorded deviation: no pre-existing permission flow existed, so a minimal `request_notification_permission` Rust command was added (no new dependency).
- Review round 1: PASS with 2 medium + 5 low findings; fix round (`c5111fa`) addressed 5 (Skip-path target clearing, custom-lead display after reload, permission-failure reschedule ordering, "1 minute" singular, strict integer parse); 30s on-tick tolerance and in-memory watermark recorded as accepted limitations in `review.md`.
- CI fixes: platform localhost URL in the mock-IPC permission test (`4664f5e`); scheduler fire-path/branch tests for the 80% changed-line gate (`8f97652`).

## Requirements

| AC | Requirement | Status |
|---|---|---|
| AC-1 | Rust lead parse/clamp, two-stage selection, dedupe, stale-skip, per-prayer gating | PASS |
| AC-2 | Reminder body format; at-time notification unchanged | PASS |
| AC-3 | Settings UI presets + custom 1–60, immediate reschedule, en+id | PASS |
| AC-4 | Permission request via inspectable call site when lead > 0 | PASS (recorded deviation) |
| AC-5 | `pnpm verify` exits 0 | PASS |

## Verification

| Layer | Evidence |
|---|---|
| Local gate | `pnpm verify` 10/10 repeatedly (final rerun pre-push at `8f97652` lineage); phase + integrated records in `verification/` |
| Review | `review.md` PASS (round 1), fix round verified by primary gate rerun 10/10 |
| CI run 48924585488 (head `8f97652`) | Dependency audit (Cargo, npm) — success; Accessibility (axe, Chromium) — success; Frontend (biome, tsc, vitest) — success; macOS native smoke (launch + migration) — success; Windows native smoke (migration + IPC) — success; Windows native smoke (installed package) — success; Linux native smoke (WebDriver, Xvfb) — success; Rust test + coverage — success; Rust lint (fmt, clippy) — success; Changed-line coverage (80%) — success |
| E2E run 48924585441 (head `8f97652`) | E2E (windows-latest · Vite + mock) — success; E2E (ubuntu-latest · Vite + mock) — success; E2E (macos-15-intel · Vite + mock · shard 1/2) — success; E2E (macos-15-intel · Vite + mock · shard 2/2) — success |

Earlier failed runs, for the record: run 48922714214 on `cf65551` (Rust test mock-IPC URL — fixed in `4664f5e`); run 48923615961 on `4664f5e` (changed-line coverage 77.6% — fixed in `8f97652`; E2E macOS shard 2 timeouts in untouched specs — passed on the `8f97652` head).
