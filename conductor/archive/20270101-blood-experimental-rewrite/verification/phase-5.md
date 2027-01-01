# Phase 5 Verification — Today, Onboarding, Calendar and Daily Content

- Track: `20270101-blood-experimental-rewrite`
- Phase: 5 — Today, Onboarding, Calendar and Daily Content (P5.T1–P5.T5)
- Date: 2027-01-01
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base: `b1a688c8a3602cd514156fee9b297f8cad9454d1`
- Head at verification: `a137da9e2a90d5ae2f08de312684b7c09aa7e4a9` (evidence committed after; see commits below)
- Result: **verified** — `cd blood && blood check && blood lint && blood test` all exit 0; 160 tests pass, 0 fail.

## Commits

| SHA | Subject |
| --- | --- |
| `c9137d1` | feat(blood/i18n): add Phase 5 strings for Today, Calendar and Onboarding |
| `05e3a8b` | feat(blood/ui): add pure simulated-time Today prompt controller |
| `94911dd` | feat(blood/ui): wire Today, Calendar and Onboarding screens into shell |
| `a137da9` | test(blood/ui): cover Phase 5 controller, screens and integration journeys |

## Commands

| Command | Exit code | Output |
| --- | --- | --- |
| `cd blood && blood check` | 0 | `ok: check` |
| `cd blood && blood lint` | 0 | advice-level findings only (needless_clone on read-borrow params, unmarked_copy); no warnings in new Phase 5 files |
| `cd blood && blood test` | 0 | `ok listed=0 picked=160 executed=55 passed=160 failed=0 skipped=0 refused=0 cached=105` |

The chain was re-run at committed head `a137da9` with identical results.

## Acceptance criteria

| AC | Requirement | Evidence |
| --- | --- | --- |
| AC-2 | Prayer/Hijri/daily anchors | `blood/ui/today_controller_tests.blood` (fixed instant fixtures), `blood/ui/calendar_tests.blood` (1448-01-01 = 2026-06-16 anchor, observance fill), `blood/ui/today_tests.blood` (daily card fields) |
| AC-5 | Headless every screen EN/ID, palette/shortcuts/Escape/typing, RTL parity | `blood/ui/today_tests.blood`, `blood/ui/calendar_tests.blood`, `blood/ui/onboarding_tests.blood`, `blood/ui/phase5_tests.blood` keyboard + EN/ID parity cases; Arabic daily text drawn via `rafiq.ui.text.draw` |
| AC-6 | Simulated clock: countdown gating, lead, adhan, Stop, Continue/daily/observance | `blood/ui/today_controller_tests.blood` (next prayer, reminder window, adhan window, lead clamp 60, per-prayer toggle, Stop mutes only current key, after-Isha tomorrow Fajr, crossed midnight rolled fixture), `blood/ui/today_tests.blood` prompt banner + Continue-reading, `blood/ui/phase5_tests.blood` simulated-time journey |
| AC-8 | Calendar grid, navigation, markers | `blood/ui/calendar_tests.blood` (shift_month year carry, filled grid today marker, estimated observance flags, prev/next/today, selected-day dispatch), `blood/ui/phase5_tests.blood` journey |
| AC-9 | Onboarding defaults, re-run, persistence, validation | `blood/ui/onboarding_tests.blood` (manual_valid/parse, settings_from_draft fallbacks MWL/en, full flow, skip defaults, Settings re-run, temp-SQLite `persist` round-trip via `sql.sqlite.Open` with `std.sys.Clock.Live`) |

## Delivered

- **P5.T1 Today** (`blood/ui/today.blood`): header summary (location/method/timezone/local date), hero next-prayer + countdown, six-row schedule (Fajr, Sunrise display-only, Dhuhr, Asr, Maghrib, Isha) with Next/Done/logged/reminder-off states, daily card (Arabic via text.draw, translation, reference, hadith), observances strip, Continue-reading, loading/error/no-location states in EN and ID.
- **P5.T2 Prompt controller** (`blood/ui/today_controller.blood`): pure function of injected `now_secs` + offset + settings + prayer times. Next prayer, countdown, reminder eligibility (per-prayer toggle, lead clamped 0–60 via domain clamp), adhan window (`ADHAN_WINDOW_SECS = 120`), prompt key state. Stop records only the current prompt key in `AppState.stopped_prompt_key`; it never logs a prayer and never cancels future prompts. Banner with Stop button (`Msg.TodayStop`). No real clock, no network, no audio/OS notification (Phase 8–9 boundary).
- **P5.T3 Calendar** (`blood/ui/calendar.blood`): Hijri month grid filled from domain events (event id + estimated flag), Gregorian day numbers, today marker, observance labels, prev/next/today navigation with year carry, selected-day details, loading/error states.
- **P5.T4 Onboarding** (`blood/ui/onboarding.blood`): five steps (welcome, language, location search + manual coordinates with validation, method MWL/Umm al-Qura with explanations, summary), persistent Skip with defaults (MWL, en, Jakarta fallback label/coords, UTC+07:00), finish folds draft into `AppSettings` via domain sanitize, `persist(settings, city)` capability saves through `rafiq.store` (temp-SQLite tested), re-run from Settings (`Msg.RerunOnboarding`).
- **P5.T5 Integration** (`blood/ui/phase5_tests.blood`): Today → Calendar → Settings → Onboarding re-run journey, EN/ID parity, keyboard (Ctrl+K palette, `?` shortcuts, Escape restore focus, shortcut suppression while text editing), simulated-time transitions across prayer and midnight boundaries.

## Deviations

| File | Reason |
| --- | --- |
| `blood/ui/shell.blood` | Authorized: wired real Today/Calendar/Onboarding screens, extended `AppState`/`Msg` with simulated clock, prompt, calendar cursor and onboarding draft fields, Settings re-run button. `AppState` stays plain values (no `sql.Db` handle); `apply_msg` remains pure. |
| `blood/ui/i18n.blood`, `blood/i18n/en.blood`, `blood/i18n/id.blood` | Authorized: new Catalog fields for today/calendar/onboarding strings and observance names, added in struct + keys + entries + lookup + both locales in lockstep; `event_name` helper maps domain event ids to localized names. |
| `blood/ui/today.blood` | Added a display-only Sunrise row after Fajr (product parity with the reference Today schedule); the controller's obligatory rows, logging and prompting exclude Sunrise. |
| `blood/ui/*_tests.blood` (5 new files) | Authorized: headless UI/controller/integration tests using the existing `rafiq.ui.harness` and temp-SQLite store pattern. |

No changes to `package.blood`, lockfiles, domain, store or content modules. No Tauri/React/Rust changes.

## Notes — boundaries, fixtures, gaps

- **Controller boundary:** `today_controller.evaluate` is pure over `TodayInputs` (now, offset, settings, today's times, tomorrow Fajr, logged mask, labels). OS notification delivery and adhan audio are intentionally absent; Phase 8–9 hooks the `prompt_kind`/`prompt_playing` state to native seams. `Stop` only sets `stopped_prompt_key` for the exact current prompt key.
- **Persistence boundary:** `onboarding.persist` (capability `sql.Db`, temp-SQLite tested) is the composition-root entry point. The shell does not call it during draw/apply so `apply_msg` stays pure and headless-testable; Phase 6–8 wires the call after `OnboardingFinish`/`OnboardingSkip`.
- **Simulated fixtures:** controller tests use offset 0 with base `days_from_civil(2026, 6, 16) * 86400` (Fajr +18000s, Sunrise +23400s, Dhuhr +43200s, Asr +55800s, Maghrib +64800s, Isha +70200s, tomorrow Fajr +104400s). Shell default `sim_now_secs` is 2026-06-16T00:00:00Z at offset +07:00 (25200s) so the default Today screen shows Jakarta-local morning state. Cross-midnight tests roll the fixture to the next day's times rather than reusing day-one times.
- **EN/ID:** every new string exists in both catalogs; tests assert localized prayer names (Dzuhur/Terbit/Isya in ID), Muharram month title in both locales, and the Stop hint semantics. Hijri month names are localized in `calendar.hijri_month_name` (EN/ID tables).
- **UI gaps observed:** harness `a11y.speak` does not return the full loading string containing `today_loading`'s ellipsis, so the loading test asserts the ASCII substring `prayer times` (node existence is asserted separately). Location search uses the in-memory `AppState.cities` list (empty by default); bundling city data into state is a composition-root concern for a later phase. Calendar day selection in tests uses dispatched `CalendarSelectDay` for later-row days because activation paths depend on first-weekday row placement.

## Primary verification

Date: 2027-01-01
Base: b1a688c8a3602cd514156fee9b297f8cad9454d1
Phase head: a137da9e2a90d5ae2f08de312684b7c09aa7e4a9 (evidence commit 8723b91)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | 0 warnings; advice-only findings (256 output lines) |
| unit | `cd blood && blood test` | 0 | listed=0 picked=160 executed=55 passed=160 failed=0 skipped=0 refused=0 cached=105 |

Review notes: Diff vs base is 13 files (2326 insertions, 36 deletions) all under blood/i18n/**, blood/ui/**, plus evidence. Outside-Touches files are the authorized `blood/ui/shell.blood`, i18n catalogs/helper, and five new `blood/ui/*_tests.blood` modules; recorded as deviations. Squash guard allowed over c9137d1, 05e3a8b, 94911dd, a137da9, 8723b91. Phase 5 slice covers FR-5/9/10/11/16 and AC-2/5/6/8/9 for Today/Calendar/Onboarding; real DB/audio/OS composition wiring remains for later phases per plan.

