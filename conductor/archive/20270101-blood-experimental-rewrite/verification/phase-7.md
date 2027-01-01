# Phase 7 verification — Prayer log and Settings

Track: `20270101-blood-experimental-rewrite`
Branch: `refactor/20270101-blood-experimental-rewrite`
Covers: FR-8, FR-11, FR-12, FR-13, FR-20, AC-5, AC-8, AC-9 (log/settings/backup/cache surface)

## Verification commands

Run from repo root, exactly as briefed:

```text
cd blood && blood check && blood lint && blood test; echo EXIT=$LASTEXITCODE
```

Result: `EXIT=0`

- `blood check` → `ok: check`
- `blood lint` → advice-only findings (needless_clone, unmarked_copy,
  shadowed_param, swappable_str_params, manual_for_else, bool_param_flag,
  unused_pure_result). No warning/error findings in the new Phase 7 files;
  the chain continued past lint to tests, confirming lint exit 0.
- `blood test` → `ok listed=0 picked=218 executed=86 passed=218 failed=0 skipped=0 refused=0 cached=132`

No `ui.desktop` was added (absent in Blood 0.0.26 on this Windows host,
per brief decision); `blood/package.blood` and `blood/package.lock` untouched.

## Tasks

### P7.T1 — Log screen and analytics (`blood/ui/log.blood`)

- Renders today's five prayers with log buttons, on-time/qada status
  controls, and remove; "missed" is the derived unlogged state (domain
  `LogStatus` has only `OnTime`/`Qada`, mirroring the baseline).
- Streak summary (current/best) plus daily, weekly (7-day), and monthly
  progress with on-time/qada/missed split, via `compute_streaks` /
  `monthly_summary`.
- Day boundary follows the effective timezone offset
  (`day_boundary_date` over `local_date_at_offset`).
- Persistence seam at module bottom (`load_entries`, `add_entry`,
  `replace_entry`, `delete_entry`, all `needs { sql.Db }`); `apply_msg`
  stays pure and handle-free.
- Tests: classification inside/outside windows, replace-not-duplicate,
  status change keeps instant, remove clears, streak/monthly counts,
  timezone-boundary shift, EN harness journey, ID empty state/labels.

### P7.T2 — Settings (`blood/ui/settings.blood`)

- Sections: language (en/id, also syncs `settings.language`), location
  (city search via bundled cities, manual coordinates with range checks),
  timezone override (location vs fixed IANA zone validated against known
  zones), calculation method, high-latitude rule, per-prayer reminder
  switches, pre-prayer lead (off default; presets 5/10/15/30; custom
  0–60 with strict validation), volume (0–100, invalid text rejected),
  recitation preferences (speed presets via `normalize_recitation_speed`,
  repeat off/ayah/surah, auto-advance), launch-at-login toggle (UI state;
  host wiring in Phase 9/10, shown as typed `Unsupported` note), rerun
  onboarding entry.
- Every transition is a pure helper returning `(AppSettings, error_key)`
  with settings unchanged on error; persistence seam `persist_settings` /
  `load_store_settings` (`needs { sql.Db }`).
- Tests: defaults, every transition valid + invalid input, manual
  coordinate parsing/range, EN harness controls, rerun onboarding.

### P7.T3 — Backup/restore and cache (`blood/ui/backup.blood`)

- Export: pure capability `export_backup_text` produces the encoded
  backup string (`rafiq.store.export_backup` +
  `encode_backup_envelope`); writing to a file needs a host file dialog
  not yet wired, so the UI action surfaces the typed
  `BackupUiError.HostUnavailable` state. No panics.
- Restore: paste text → pure preview (`preview_from_text` over store
  `preview_backup`) showing export time, app/schema/format versions, row
  counts, and per-problem lines; one explicit confirmation records the
  pending envelope; applying goes through `restore_backup_text`
  (`needs { sql.Db, std.sys.Fs }`), whose failures keep the database
  untouched (store snapshots first and rolls back). Cancel and Escape
  close the dialog.
- Cache: usage summary (entry count + total bytes), per-surah rows with
  delete, clear-all behind a confirmation dialog; pure filtering for UI
  state plus capability helpers (`load_cache_entries`,
  `delete_surah_cache`, `clear_all_cache`).
- Tests: preview/confirm/cancel/Escape, tampered counts rejected,
  successful restore restores settings, tampered restore leaves DB
  untouched, cache delete/clear confirmations, store roundtrip.

### P7.T4 — Integration tests EN/ID (`blood/ui/phase7_tests.blood`)

- Headless harness tests in English and Indonesian for log, settings,
  backup dialog, and cache management, including keyboard Escape and
  text-editing state checks. Existing catalog parity tests cover the new
  keys (both locales updated in lockstep: Catalog struct, keys, entries,
  lookup, en/id values).

## Files changed

- `blood/ui/log.blood` (new)
- `blood/ui/settings.blood` (new)
- `blood/ui/backup.blood` (new)
- `blood/ui/phase7_tests.blood` (new)
- `blood/ui/shell.blood` (Msg variants, AppState fields, draw delegation,
  apply_msg handlers) — deviation, see below
- `blood/ui/i18n.blood`, `blood/i18n/en.blood`, `blood/i18n/id.blood`
  (new catalog keys) — deviation, see below

## Deviations

- `blood/ui/shell.blood`: outside the brief's `Touches` list, but required
  — the shell owns `Msg`, `AppState`, `draw_screen`, and `apply_msg`;
  implemented as pure-state handlers delegating drawing/transitions to
  the three new modules. No `sql.Db` handle is stored in `AppState`.
- `blood/ui/i18n.blood`, `blood/i18n/en.blood`, `blood/i18n/id.blood`:
  outside `Touches`, but required — every new UI string must be added to
  the Catalog struct, key list, entries, lookup, and both locales or
  catalog parity (AC-5) breaks. Added ~66 keys per locale in lockstep,
  including `backup_cancel` ("Cancel"/"Batal").

## Notes

- Lint during development flagged `clone_in_loop`/`redundant_self_copy`
  warnings in the new modules; all fixed (precomputed label rows in
  settings draw; borrow passing in log/backup view models). Remaining
  lint output is advice-only, consistent with prior phases.
- Two initial test expectations were corrected to implementation
  semantics (custom lead `0` = off is valid; Isha logged +2h is still
  inside `[isha, next_fajr)` hence on-time) — implementation unchanged.
- Host seams intentionally typed-but-unwired: backup export file dialog,
  launch-at-login autostart registration (Phase 9/10).

## Primary verification

Date: 2027-01-01
Base: 4da4c18be6cf3da32973153d60ae1b26d03aa61c
Phase head: 02494be (evidence commit 1d39201)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | exit 0, advice-only findings |
| unit | `cd blood && blood test` | 0 | listed=0 picked=218 executed=86 passed=218 failed=0 skipped=0 refused=0 cached=132 |

Review notes: Guard reported clean tree, squash allowed over 1d39201, 404848c, 02494be, no unreported commits. Diff vs base is 9 files (2181 insertions, 24 deletions) under blood/ui/** and blood/i18n/** plus evidence. Outside-Touches files are authorized shell/i18n wiring and the new phase7 test file, recorded as deviations. No manifest/lock/domain/store/content changes. Host file-dialog export and launch-at-login remain typed seams for Phase 8/9; restore snapshot/rollback is tested. Phase 7 slice covers FR-8/11/12/13/20 and AC-5/8/9 at the headless UI/controller + temp-SQLite level.

