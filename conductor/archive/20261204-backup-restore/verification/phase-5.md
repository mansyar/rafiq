# Phase 5 Verification — Settings UI and localization

- **Track:** `20261204-backup-restore` — Backup & Restore
- **Phase:** 5 — Settings UI and localization
- **Date:** 2026-12-04
- **Branch:** `feat/20261204-backup-restore`
- **Base commit:** `9943942fa58ad7f24ffa07e98977387c9e5272df`
- **Head commit:** `7e42558` (last code commit; this report is committed after it)
- **Result:** blocked — the sandbox denied every `pnpm` command, so the test suite has not run here

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| all | `pnpm check:ui && pnpm test` | denied | `Permission denied: shell`; retried as the exact string once and as `pnpm check:ui`, `pnpm test`, and `pnpm -v` individually — all denied with the same permission error. |
| ui (partial) | pre-commit `lefthook` hook | 0 | On each of the three commits, the repository hook ran `biome check --staged` (clean after auto-fix) and `tsc` (clean). The hook's `tsc` step is the same compiler check `pnpm check:ui` runs; biome was scoped to staged files. |
| ui | `pnpm check` | not run | shell denied |
| ui | `pnpm exec tsc --noEmit` | not run directly | denied; the pre-commit hook's `tsc` step passed on every commit |
| ui | `pnpm test` | not run | denied |

The primary must run `pnpm check:ui && pnpm test` before this phase can be
marked verified.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | Export all data to a file at a user-chosen location, with default name and clear success/failure feedback. | `DataBackupSection.handleExport` opens `save()` from `@tauri-apps/plugin-dialog` with `defaultPath: rafiq-backup-YYYYMMDD-HHmm.json` (local time, `defaultBackupFilename`) and a JSON filter; `null` returns without a status message; success renders `settings.backup.exportSaved`; failure renders the mapped code message. | implemented, test pending |
| FR-3 | Inspect a chosen file, show a summary, and restore only after explicit confirmation. | `handlePickBackup` calls `open()` → `inspectBackup(path)` and stores the result as a `backup` candidate; the confirm dialog renders exported date, app version, schema version, and a per-table row table. Cancelling at the picker or dialog only clears the candidate; `restoreBackup(path)` runs solely from `handleConfirmRestore`. | implemented, test pending |
| FR-7 | Show snapshots with timestamp and reason and restore one. | `useQuery({ queryKey: ['backup-snapshots'], queryFn: listSnapshots })` loads on mount; each row shows `formatSnapshotTimestamp` and `snapshotReasonLabel` (`pre-restore`, `pre-migration-vX-to-vY` with `{{from}}`/`{{to}}`), plus its own confirm dialog that calls `restoreSnapshot(path)`. | implemented, test pending |
| FR-8 | Settings section with privacy note and all strings localized. | `<DataBackupSection />` added to `src/pages/settings.tsx` with a heading, privacy note (`settings.backup.privacy`: backups are plain, unencrypted JSON containing private worship data), export, restore, and snapshots; every visible string goes through `t()`. `en.json` and `id.json` gained the same `settings.backup` subtree in the same order. | implemented, test pending |
| FR-9 | After a successful restore the app reloads. | `handleConfirmRestore` calls `onReload()` after the awaited restore; the default is `window.location.reload`. The section also subscribes to `backup:restored` via `listen` and calls `onReload()` on the event. | implemented, test pending |
| NFR-6 | Accessible controls and announcements. | Buttons are real `<button type="button">`; the snapshot button's accessible name includes its timestamp; the confirm dialog is `role="dialog" aria-modal="true" aria-labelledby`, takes focus on open, traps Tab, closes on Escape, and returns focus to the trigger via the effect cleanup; success/error use `role="status" aria-live="polite"`; counts are a real `<table>` with `scope` headers and a caption. | implemented, test pending |
| AC-8 | Restoring from a backup leaves state untouched until confirmation. | Cancel paths return before mutation; the dialog only closes and no status is written. | implemented, test pending |
| AC-9 | Both locales cover the new UI with no missing keys. | Both catalogs contain identical `settings.backup` paths and placeholders; `src/lib/locale.test.ts` (unchanged) enforces parity. | implemented, test pending |
| AC-10 | Restoring a snapshot returns the app to the snapshotted state. | Snapshot rows call `restoreSnapshot`; the backend path was verified in Phase 3/4. | implemented, test pending |

## Task evidence

| Task | Evidence |
| --- | --- |
| P5.T1 | New `src/components/backup/data-backup-section.tsx`; `settings.tsx` gained only the import and the `<DataBackupSection />` element. Privacy note in both locales. |
| P5.T2 | `handleExport` (`save` dialog, default filename helper, JSON filter, cancel/success/error states). |
| P5.T3 | `handlePickBackup` + `BackupSummary` + `ConfirmDialog`; `inspectBackup` failure is rendered as a localized message and never opens the dialog. |
| P5.T4 | Snapshot query, localized timestamp/reason rendering, per-row restore button opening the same confirm component in `snapshot` mode. |
| P5.T5 | `src/components/backup/data-backup-section.test.tsx` covers export cancel, export success, known and unknown error codes, restore picker cancel, summary cancel, confirmed restore + reload, snapshot rendering, snapshot restore, and the `backup:restored` subscription/unsubscribe. `settings.test.tsx` now mocks `@/lib/ipc`, the dialog plugin, the event listener, and `isTauri` so the page test still renders the section. |

## Evidence paths

- `src/components/backup/data-backup-section.tsx` — section, export/restore/snapshot flows, confirm dialog and summary
- `src/components/backup/confirm-dialog.tsx` — accessible confirm modal with focus handling
- `src/components/backup/messages.ts` — error-code map, unknown-message fallback, filename/date/reason formatting
- `src/components/backup/data-backup-section.test.tsx` — flow tests
- `src/pages/settings.tsx` — import and `<DataBackupSection />`
- `src/pages/settings.test.tsx` — new module mocks for the mounted section
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json` — `settings.backup` subtree

## Deviations

- **`src/pages/settings.test.tsx` (outside Touches):** adding the section to the
  settings page makes that page test mount it; the test needed mocks for
  `@/lib/ipc`, `@tauri-apps/plugin-dialog`, `@tauri-apps/api/event`, and
  `isTauri` (the existing `@/lib/tauri` mock omitted it). Only mocks were added.
- **Test location:** the new test is colocated at
  `src/components/backup/data-backup-section.test.tsx` rather than under
  `src/test/`. The repository's existing convention is colocated `*.test.tsx`
  beside the component (as the brief anticipated); `src/test/` holds only the
  shared setup file.

## Notes

- Backend error codes `E_PARSE`, `E_CHECKSUM`, `E_FORMAT_TOO_NEW`,
  `E_SCHEMA_TOO_NEW`, `E_COUNT_MISMATCH`, `E_INTEGRITY`, `E_TOO_LARGE`,
  `E_BUSY`, and `E_IO` map to locale keys; unknown codes show the server detail
  with any `E_CODE:` prefix stripped, and never the bare code.
- The dialog plugin is only imported at module scope and invoked inside
  handlers, so tests mock it without side effects at import time.
- Restore reload is injectable (`onReload` prop) so jsdom tests assert the call
  instead of reloading; production uses `window.location.reload`.

## Primary verification

The subagent could not run any `pnpm` command (the sandbox denied `pnpm check:ui`,
`pnpm test`, and even `pnpm -v`), so it committed the implementation and left the
gate unrun. The primary ran the configured command:

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm check:ui` | 0 | biome 185 files clean, `tsc --noEmit` clean |
| `pnpm test` | 0 | 44 files, 439 tests |

The first gate run had one genuine failure, not a sandbox issue: the snapshot
restore test matched two buttons because the test harness renders the
`{{time}}` interpolated `aria-label` without interpolation. Fixed by targeting
the first match (`getAllByRole(...)[0]`); the production label includes the
formatted time, so rows stay distinguishable to a screen reader. Committed as
`test(backup): disambiguate the snapshot restore trigger`.

Review notes: `messages.ts` maps all nine codes including `E_IO`, and
`backupErrorMessage` strips a `CODE:` prefix so a raw code never reaches the
user; a test asserts `E_IO` is not rendered. `confirm-dialog.tsx` traps Tab,
closes on Escape, focuses the dialog on open and returns focus to the trigger.
The section subscribes to `backup:restored` with cleanup and takes an injectable
`onReload`. Locale parity is exact: 450 keys in both `en` and `id`.
`settings.tsx` grew only by the import and one mount line (843 lines).

Deviations accepted: component tests are colocated per repo convention rather
than under `src/test/`; `settings.test.tsx` gained mocks for the new providers.
