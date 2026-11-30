# Review — `20261201-prayer-time-correctness`

- **Reviewed range:** `59818a373337bc102032fe374a208b32d07e825d..edebd5c`
- **Code head:** `c6d9f16` (`155b04c`/`edebd5c` are docs/state only)
- **Reviewed at:** 2026-12-01T10:40:00+11:00
- **Reviewer:** `conductor-reviewer` (read-only, strict)
- **Round:** 1

## Verdict

**PASS WITH FINDINGS** — the location-timezone contract is correctly implemented and well tested, but three Medium edge-case defects remain and must be fixed under strict review.

| Severity | Count |
| --- | ---: |
| Critical | 0 |
| High | 0 |
| Medium | 3 |
| Low | 2 |

## Findings

| ID | Severity | File | Finding | Required fix |
| --- | --- | --- | --- | --- |
| F1 | Medium | `src-tauri/src/tray/runtime.rs:155-167` | The tray next-prayer row and tooltip still format with `Local::now().offset()`, so a Jakarta city on a Los Angeles host shows the host clock in the tray. | Resolve the stored location zone in `refresh_once`, convert the instant with that zone, pass the offset to the row/tooltip, and add a fixed-instant test. |
| F2 | Medium | `src/pages/log.tsx:92-104` | `selectedMonth` is initialized from the device month before the location resolves and is never re-derived. At a city/device month boundary the history opens the wrong month, and a device month ahead of the city month requests a future month that the backend rejects. | Derive the shown month from the location current month until the user navigates, and add a cross-month Vitest case. |
| F3 | Medium | `src-tauri/src/commands.rs:256-263` | `current_location_today` propagates `resolve_stored_location` errors, so an invalid stored city now breaks month/analytics where the pre-change code returned history. | Fall back to the device date on resolution errors as well as no location, and add an invalid-stored-city test. |
| F4 | Low | `src-tauri/src/commands.rs:1355-1370` | The manual device-zone test asserts whichever branch the host produces, so it cannot fail if the injected zone is dropped. There is no zone-change test. | Add an injectable-zone seam and assert a fixed `America/New_York` zone plus a change-between-calls case. |
| F5 | Low | `verification/phase-4.md:73`, `verification/phase-1.md:60` | Phase 4 labels host-zone independence as NFR-4 instead of NFR-1; Phase 1 says +5 core tests match six new tests although one is a rename. | Correct both evidence statements. |

## Requirements coverage

The reviewer marked FR-1, FR-3, FR-4, FR-5 (with the F2 edge), FR-6, FR-7, FR-8, NFR-1 (with F4 test nuance), NFR-2, NFR-3, NFR-4, NFR-5, and AC-1..AC-7 covered. FR-2 was **partial** only because the tray path in F1 still used the host zone.

## Checks run

| Command | Result |
| --- | --- |
| `git diff --stat 59818a3..edebd5c` | PASS — 30 files, +1663/−91; docs/state only after `c6d9f16`; no manifest or lockfile changes |
| `git diff --check 59818a3..edebd5c` | PASS — exit 0 |
| `pnpm verify` | Not rerun by reviewer; primary evidence at `c6d9f16` passed, 273 Vitest / 266 Rust |
| `pnpm e2e` | Not rerun by reviewer; primary evidence 46 passed |
| `pnpm exec vitest run --coverage` | Not run; required by `conductor/workflow.md` and will be closed in Phase R1 |

## Residual risk

- The tray fix (F1) is required before completion; it is the only remaining user-visible host-zone path.
- The defensive `formatPrayerTime` and `todayDateString` invalid-input paths are unreachable through the validated backend; they remain documented residual risk.
- Mid-session device-zone changes are resolved by the backend on each call but frontend `resolved-location` is cached for five minutes; the injectable-zone test in F4 covers the backend contract.
- Log-page queries must keep working for a persisted invalid city; F3 closes that regression.

## Outcome

Round 1 does not permit completion. Phase R1 is appended to `plan.md`; a second review round is required after the fixes and full gate.
