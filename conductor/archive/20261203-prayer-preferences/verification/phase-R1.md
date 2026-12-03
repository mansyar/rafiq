# Phase R1 verification — review remediation

Track: `20261203-prayer-preferences`
Branch: `feat/20261203-prayer-preferences`
Base for this phase: `85e4a89`

> Verdict: **verified** by the primary agent on 2026-12-03. The final code
> checkpoint is `68fd347e68e7fd02d0e59fa11b62b9c39acdfce5`.

## Finding → task mapping

| Finding | Severity | Task | Commit |
| --- | --- | --- | --- |
| F1 — scheduler mixes UTC dates with local prayer times | High | R1.T1 | `49a8943`, follow-up `5da6624` |
| F2 — `log_prayer_impl` ignores persisted high-latitude rule | High | R1.T2 | `57ebe6d` |
| F3 — settings queries build patches from defaults on load failure | Medium | R1.T3 | `9e7b415` |
| F4 — adhan preview assumes default volume before preferences load | Medium | R1.T3 | `9e7b415` |
| F5 — default-rule byte test is tautological | Low | R1.T4 | `db3ceab` |
| F6 — mock/DOM and E2E do not honour adhan master for test triggers | Low | R1.T5 | `339977b` |
| F7 — `current_location_today` is not injectable | Low | R1.T6 | `303ced1` |

## What changed

### R1.T1 / F1 — local civil dates in the scheduler

`compute_next_with` now converts `now` to a `jiff::Timestamp` and derives
today/tomorrow from `date_in_zone(..., &loc.timezone)` instead of
`now.date_naive()` (UTC). Calculated prayer instants remain UTC. The helper in
`commands::log` is exposed as `pub(crate)` and re-exported from `commands` so
the private command module list stays intact.

Regression test: `scheduler::tests::scheduler_enumerates_dates_in_the_effective_timezone_after_utc_midnight`.
Seattle manual location + `America/Los_Angeles` fixed override, MWL times for
local 2026-12-02, `now = maghrib + 1 minute`. The test asserts
`now.date_naive() == 2026-12-03` while the effective local date is
`2026-12-02`, and that both `compute_next_prayer` and `compute_next_reminder`
return 2026-12-02 Isha (not 3 December Fajr). It also disables Isha and asserts
the reminder skips to local 3 December Fajr while the display target stays on
Isha.

Pre-fix behaviour: with UTC dates the code enumerates 3 December, so both
targets resolve to 3 December Fajr and the assertions fail.

### R1.T2 / F2 — persisted high-latitude rule for classification

`log_prayer_impl` now resolves `resolve_high_latitude_rule(conn)` and calls
`calculate_prayer_times_with_rule` for both the logged date and the next-day
window. Timezone/lookback behaviour is unchanged.

Regression test: `commands::log::tests::log_prayer_classifies_with_the_persisted_high_latitude_rule`.
Tromsø (69.6492, 18.9553), 2024-06-21, `SeventhOfTheNight`, `Europe/Oslo`
override. The test computes both rule windows, scans the local day for an
instant the two rules classify differently, and asserts the stored status
equals the seventh-of-the-night classification and differs from the default
classification.

Pre-fix behaviour: the default rule is used, so the stored status equals the
default classification and the assertion fails.

### R1.T3 / F3+F4 — settings load failure and preview gating

- New `settings.prayerPreferences.loadError` in `en.json` and `id.json`.
- When `preferencesQuery.isError`, the prayer-preferences card renders a
  visible `role="alert"` message and all card-local controls (per-prayer
  toggles, volume slider, preview, timezone use/save/input, high-latitude
  select) are disabled. The two master switches remain independent.
- `togglePrayer`, `commitVolume`, and `saveTimezone` return early when no
  preference data exists, so a patch can never be built from
  `DEFAULT_PRAYER_PREFERENCES`.
- The preview button is disabled while preferences are loading, errored, or
  absent.

Tests added in `src/pages/settings.test.tsx`:
- `disables preference controls until preferences load` (pending query).
- `surfaces a load failure and disables preference writes`.

Pre-fix behaviour: no load-error text exists (the alert lookup times out) and
the preview/prayer controls stay enabled while loading.

### R1.T4 / F5 — frozen default-rule fixture

`default_rule_command_output_matches_pre_track_calculation_byte_for_byte` now
serializes the command output against a literal `PrayerTimes` for 2024-06-21 at
69.6492/18.9553 (MWL, default `MiddleOfTheNight`):

```
fajr     2024-06-20T22:45:00Z
sunrise  2024-06-20T23:05:00Z
dhuhr    2024-06-21T10:47:00Z
asr      2024-06-21T15:44:00Z
maghrib  2024-06-21T22:26:00Z
isha     2024-06-21T22:46:00Z
```

Values were captured by temporarily printing the actual command output with
`-- --nocapture`, then hard-coded. The non-default-rule assertion is unchanged
and the production default is untouched. This test is not expected to fail
pre-fix; its purpose is to stop the command and helper from drifting together.

### R1.T5 / F6 — mock fidelity and E2E

- `set_prayer_preferences` in `e2e/helpers/mock-tauri.ts` rejects unknown
  top-level fields and rejects a `prayers` value that is not exactly the five
  boolean keys.
- `trigger_test_prayer` mirrors Rust: `prayer-time` (DOM + Tauri event) is
  emitted only when `adhan_enabled` resolves truthy; `prayer-fired` and the
  prompt always fire; both masters off returns the same error message.
- E2E coverage was added to `e2e/adhan.spec.ts` (chosen over
  `e2e/prayer-preferences.spec.ts`): `stays silent when only the adhan master
  is disabled` keeps notifications enabled, disables `adhan_enabled`, triggers
  Maghrib, asserts the prompt, and asserts the audio stays paused.
- The first full `pnpm e2e` run failed 1 of 58: the pre-existing
  `stays silent when notification/adhan toggles are disabled` test triggered
  with both masters off and awaited the now-correct mock rejection without
  handling it. Fixed in `97814eb` by asserting the rejection
  (`rejects.toThrow(/both notification and adhan are disabled/)`) before the
  Asr prompt and paused-audio assertions; the mock keeps the error and the
  adhan-master-off test is unchanged.

Pre-fix behaviour: the mock emitted `prayer-time` unconditionally, so the adhan
started and the paused assertion failed.

### R1.T6 / F7 — injectable local-today helper

Extracted `current_location_today_at(conn, now)`; `current_location_today`
delegates with `Timestamp::now()`. The fallback branch keeps the device clock.

Test: `commands::log::tests::current_location_today_at_honors_the_fixed_timezone_override`.
Accra + `2026-01-01T23:30:00Z` → `2026-01-01`; `Pacific/Kiritimati` override →
`2026-01-02`. `log_prayer_impl` was not otherwise changed beyond R1.T2.

## Commands and results

Focused Rust tests (each run individually, exit 0):

- `cargo test -p rafiq scheduler_enumerates_dates_in_the_effective_timezone_after_utc_midnight -- --nocapture` — 1 passed
- `cargo test -p rafiq log_prayer_classifies_with_the_persisted_high_latitude_rule -- --nocapture` — 1 passed
- `cargo test -p rafiq default_rule_command_output_matches_pre_track_calculation_byte_for_byte` — 1 passed
- `cargo test -p rafiq current_location_today_at_honors_the_fixed_timezone_override` — 1 passed

Rust gate components (exit 0):

- `cargo fmt --all --check` — 0
- `cargo clippy --workspace --all-targets --all-features -- -D warnings` — 0
- `cargo test --workspace` — 0 (154 app unit tests, 6 integration tests, 223 core tests; 0 failed)

Primary-agent gate history: the first full run passed `pnpm verify`,
`pnpm audit:ci`, and `pnpm build`, then failed 1 of 58 E2E tests
(`adhan.spec.ts:62`, unhandled rejection). The rejection handling was fixed in
`97814eb`, and the final run passed all components.

## Files changed

- `src-tauri/src/commands.rs`
- `src-tauri/src/commands/log.rs`
- `src-tauri/src/commands/prayer.rs`
- `src-tauri/src/scheduler/mod.rs`
- `src/pages/settings.tsx`
- `src/pages/settings.test.tsx`
- `src/i18n/locales/en.json`
- `src/i18n/locales/id.json`
- `e2e/helpers/mock-tauri.ts`
- `e2e/adhan.spec.ts`

## Deviations

- The preferred `pub(crate) mod log;` made the production-line budget test
  (`command_modules_stay_within_the_production_line_budget`) treat `log` as an
  un-budgeted module, because it only recognises `mod ` declarations. Reverted
  to `mod log;` and exposed `date_in_zone` via
  `pub(crate) use log::date_in_zone;` in `commands.rs`. No test was weakened.
- The F6 E2E assertion lives in `e2e/adhan.spec.ts` (allowed by the brief)
  rather than `e2e/prayer-preferences.spec.ts`.

## Resolved blockers

The subagent shell permission layer denied `pnpm`/`node`. The primary agent
executed every blocked command:

- focused `pnpm e2e e2e/adhan.spec.ts` — 3/3 passed.
- exact gate — all five components passed (see below).
- focused Vitest is covered by `pnpm verify` (429/429).
- `cargo llvm-cov` and `pnpm coverage:diff` passed.

## Primary verification

The exact Phase R1 gate was run by the primary agent at code checkpoint
`68fd347e68e7fd02d0e59fa11b62b9c39acdfce5`:

| Command | Result |
| --- | --- |
| `pnpm verify` | PASS — versions 1.4.1; Biome 178 files; TypeScript clean; 43 Vitest files / **429 tests**; audit-gate 25; diff-coverage 21; native-smoke 23; schema-compat 13; Rust fmt/clippy clean; **154 app + 0 main + 6 integration + 223 core**, 0 failed |
| `pnpm audit:ci` | PASS — 0 Cargo and 0 npm advisories |
| `pnpm build` | PASS — 1.21 s; one adhan asset `adhan-Qb_4ZVRp.mp3` at 2,465.16 kB |
| `pnpm e2e` | PASS — **58/58** Playwright tests across 11 specs |
| `pnpm native:smoke` | PASS — packaged `rafiq.exe` built; v2→v4 migration; Today rows; real IPC prayer log and Quran bookmark; restart read-back; all assertions passed. Artifacts: `.conductor/evidence/native-smoke-2026-12-03T10-41-31-850Z` |
| `pnpm test:coverage` | PASS — 429/429 |
| `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | PASS — workspace tests green |
| `pnpm coverage:diff --base 5b53ea958f4be95fbd7ddcc2cde4bfa759f92ec7` | PASS — TypeScript **121/128 (94.5%)**, Rust **349/380 (91.8%)** |

Diff review: the phase changed only the ten touched files, all listed above;
the extra `e2e/adhan.spec.ts` touch is the documented R1.T5 deviation. No
production-line budget regression: the size test passed.

Finding closure:

- **F1** — scheduler enumerates local civil dates; Seattle negative-offset
  regression passes for both display and reminder targets.
- **F2** — log classification uses the persisted high-latitude rule; Tromsø
  seventh-rule test passes.
- **F3/F4** — Settings shows a load error and disables all card-local controls;
  preview waits for data; both Vitest cases pass.
- **F5** — literal pre-track polar fixture passes.
- **F6** — mock rejects invalid patches and gates `prayer-time`; both
  adhan-master tests pass (58/58 E2E).
- **F7** — injectable `current_location_today_at`; Accra/Kiritimati test passes.

Manual exceptions unchanged: OS-native notification delivery and audible adhan
on a real desktop session remain manual, as recorded in
`verification/integrated.md`.
