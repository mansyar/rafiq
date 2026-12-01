# Review - `20261201-prayer-time-correctness`

- **Reviewed range:** `59818a373337bc102032fe374a208b32d07e825d..fa0f965`
- **Code head:** `eb5e9a9` (`4413250`/`fa0f965` and later review/doc commits are state or documentation only)
- **Reviewed at:** 2026-12-01T11:41:00+11:00
- **Reviewer:** `conductor-reviewer` (read-only, strict)
- **Round:** 3 (final)

## Verdict

**PASS** - all round-1 and round-2 findings are closed. F6, F7, and F8 have code changes with regression-sensitive tests, F9 was an evidence-label correction, and no new code regressions were found. Completion is permitted.

| Severity | Count |
| --- | ---: |
| Critical | 0 |
| High | 0 |
| Medium | 0 |
| Low | 0 |

## Findings - final status

| ID | Severity | Status | Evidence |
| --- | --- | --- | --- |
| F1 | Medium | Closed | Tray display zone uses the stored location, explicit UTC on an unresolvable location, and the device offset only when no location exists. |
| F2 | Medium | Closed | Log page derives its month from the location-local date and gates the month query until the location settles. |
| F3 | Medium | Closed | Month/analytics reads fall back to the device date; `log_prayer_impl` keeps strict location validation. |
| F4 | Low | Closed | Injectable manual-zone seam with fixed New York and zone-change tests. |
| F5 | Low | Closed | Evidence requirement labels and counts corrected; coverage command recorded. |
| F6 | High | Closed | `tray_texts` resolves the display offset at the next prayer instant. New York `2026-03-08T10:30Z` renders `06:30`; the old now-based offset renders `05:30`. |
| F7 | Medium | Closed | `logQueryKeys.month` includes the location-local `today`; same-month Jakarta -> Tokyo tests prove a distinct key and a second `getLogMonth(2026, 9)` call. |
| F8 | Low | Closed | Reads stay lenient for an invalid stored location while `log_prayer_impl` returns `Err` containing `invalid stored location`. |
| F9 | Low | Closed | Incorrect `(NFR-4)` evidence label removed from Phase R2 residual risk. |

## Requirements coverage

- **Covered:** FR-1 through FR-8, NFR-1 through NFR-5, and AC-1 through AC-7.
- **Verification layers:** static checks, unit tests, E2E, coverage, and unsigned desktop packaging.

## Checks run

| Command | Result |
| --- | --- |
| `git diff --check 59818a3..fa0f965` | PASS - exit 0 |
| `pnpm verify` | Primary at final code: exit 0; 30 Vitest files / 276 tests; 273 Rust tests (94 app + 6 integration + 173 core) |
| `pnpm e2e` | Primary: 46 passed |
| `pnpm exec vitest run --coverage` | Primary: exit 0; 82.21% statements / 77.99% branches / 75.57% functions / 83.63% lines |
| Phase R2 regression sensitivity | Spring-forward mutation fails at `05:30`; old month key produces 3 red tests |

## Residual risk

- `refresh_once` is covered at the pure `tray_texts` seam, not with a live Tauri `AppHandle`; the runtime call is a direct pass-through.
- The tray DST test covers spring-forward; fall-back uses the same instant-based helper and is covered by frontend/scheduler fall-back tests.
- Coverage is recorded globally; changed-line coverage is not isolated, and some legacy `log.tsx` branches remain below 80%.
- `log.tsx` requests the range with the device date while the location query is pending, then re-keys; final data is correct.
- The resolved-location query is cached five minutes, so a mid-session device-zone change can lag briefly; backend resolution runs per call.
- `countdown_row`'s doc comment still says "user's local offset"; pre-existing presentation/documentation nit only.

## Outcome

Round 3 **permits completion**. No overrides are required.
