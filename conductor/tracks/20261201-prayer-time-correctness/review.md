# Review - `20261201-prayer-time-correctness`

- **Reviewed range:** `59818a373337bc102032fe374a208b32d07e825d..867def4`
- **Code head:** `2c8ac47` (`a16f191`/`867def4` are evidence/state only)
- **Reviewed at:** 2026-12-01T11:15:00+11:00
- **Reviewer:** `conductor-reviewer` (read-only, strict)
- **Round:** 2

## Verdict

**BLOCK** - the round-1 findings F1-F5 are genuinely closed, but the new tray path resolves the location offset at `now` instead of at the next prayer instant, producing a one-hour error across a DST transition. A stale same-month cache and a missing write-rejection assertion also remain.

| Severity | Count |
| --- | ---: |
| Critical | 0 |
| High | 1 |
| Medium | 1 |
| Low | 1 |

## Round 1 findings - closure

| ID | Status | Evidence |
| --- | --- | --- |
| F1 | Closed | `tray_offset` maps `Ok(Some)` -> location zone, `Ok(None)` -> device offset, `Err(_)` -> explicit UTC; tests cover Jakarta, Los Angeles, invalid zone, and invalid stored location. The remaining instant-selection defect is new F6. |
| F2 | Closed | `selectedMonth` follows the location month; month query waits for location settlement; cross-month test passes. Same-month date invalidation is new F7. |
| F3 | Closed | Month/analytics reads fall back to the device date on `Err`; `log_prayer_impl` remains strict. New F8 asks for an explicit write-rejection assertion. |
| F4 | Closed | `resolve_stored_location_with_zone` seam with fixed `America/New_York` and `Europe/London` zone-change tests. |
| F5 | Closed | Evidence labels corrected; coverage command and percentages recorded. |

## Round 2 findings

| ID | Severity | File | Finding | Required fix |
| --- | --- | --- | --- | --- |
| F6 | High | `src-tauri/src/tray/runtime.rs:163-175` | `tray_offset(resolved, ..., now)` computes the offset at `now` but applies it to the next prayer instant. Across a DST transition the tray row and tooltip can be one hour wrong (e.g. New York spring-forward). | Resolve the offset with the next prayer's instant inside the `Some` arm; use `now` only where no prayer time is rendered. Add a spring-forward tray test. |
| F7 | Medium | `src/pages/log.tsx:104-109` | The month query key omits `today`, although the current-month summary depends on the location-local date. A location change within the same month leaves the summary one day stale. | Include `today` in the month key (and its helper/test), and add a same-month location-change test. |
| F8 | Low | `src-tauri/src/commands.rs:1359-1378` | The invalid-location test asserts reads succeed but not that `log_prayer` still rejects the same invalid stored location. | Add the write-rejection assertion. |

## Requirements coverage

- **Covered:** FR-1, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, NFR-1, NFR-3, NFR-4, NFR-5, AC-1, AC-2, AC-3, AC-4, AC-6, AC-7.
- **Partial:** FR-2, NFR-2, AC-5 - only because the tray DST path (F6) is wrong across a transition.

## Checks run

| Command | Result |
| --- | --- |
| `git diff --check 59818a3..867def4` | PASS - exit 0 |
| `git diff --stat 59818a3..867def4` | PASS - 34 files, +2036/-106 |
| `git show --stat 867def4` | PASS - only `plan.md` and `metadata.json` |
| `pnpm verify` | Primary at `2c8ac47`: exit 0; 274 Vitest, 272 Rust (93 app + 6 integration + 173 core) |
| `pnpm e2e` | Primary: 46 passed |
| `pnpm exec vitest run --coverage` | Primary: exit 0; 82.21% statements / 77.99% branches / 75.57% functions / 83.63% lines |

## Residual risk

- F6 is user-visible on a DST transition day and blocks completion.
- The current-month summary can lag one day after an in-month location change (F7).
- Log range loading is not gated on location settlement; final data re-keys correctly.
- The frontend `resolved-location` cache is five minutes, so a mid-session device-zone change can lag briefly; backend resolution is re-run per call.
- Diff-coverage is not separately isolated; the repository records global coverage plus the 80% new-code review policy.

## Outcome

Round 2 does not permit completion. Phase R2 is appended to `plan.md`; this is the final allowed fix round before a decision is required.
