# Phase 5 — Migration Tooling, E2E, and Final Proof

- **Status:** complete
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Phase base:** `4e676f809cc7ff8d06e89c498763633beba371a2`
- **Commits:** `040af2f` (native smoke v4 + bookmark IPC), `837b0e9`
  (schema-compat v3→v4), `50ebded` (Playwright coverage), `c173201` (docs)

## Task table

| ID    | Task                                                                   | Status |
| ----- | ---------------------------------------------------------------------- | ------ |
| P5.T1 | Native smoke: real v2→v4 migration, prayer log, bookmark IPC + restart  | done   |
| P5.T2 | Schema compatibility: real v3 data dir → v4 forward migration proof     | done   |
| P5.T3 | Playwright: bookmarks, notes, Continue/resume, bookmarks view, no-write | done   |
| P5.T4 | Docs: README, tech-stack, product, CHANGELOG (no version bump)          | done   |
| P5.T5 | Full gate: verify, build, e2e, tauri build, smoke, compat, diff check   | done   |

## Files changed

- `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`
- `scripts/schema-compat.mjs`, `scripts/schema-compat.test.mjs`
- `e2e/helpers/mock-tauri.ts`, `e2e/quran-notes.spec.ts` (new),
  `e2e/quran.spec.ts`, `e2e/README.md`
- `README.md`, `conductor/tech-stack.md`, `conductor/product.md`,
  `CHANGELOG.md`
- `conductor/tracks/20261203-quran-bookmarks-notes-progress/verification/phase-5.md`
  (this evidence file)

## Migration proof

Schema v4 is `SCHEMA_VERSION = 4` in `crates/rafiq-core/src/storage/db.rs` and
is reached by the additive inline `MIGRATION_004`, which creates
`quran_bookmarks`, `quran_surah_notes`, and `quran_progress`.

`scripts/native-smoke.mjs` seeds a genuine schema-v2 database with
`scripts/seed-v2-db.mjs` (fixture `scripts/fixtures/schema-v2.sql`; baseline
`2026-07-01` fajr row + seeded settings), launches the packaged exe, and
requires:

- `db_status.version === 4` after migration and after restart;
- tables `meta`, `prayer_log`, `recitation`, `settings`, plus
  `quran_bookmarks`, `quran_surah_notes`, `quran_progress`;
- the baseline prayer row preserved, a new `log_prayer` row written and read
  back after restart;
- `add_quran_bookmark` (`{surahId: 2, ayahNumber: 255, note: "native smoke
  bookmark"}`) and `get_quran_bookmarks_for_surah` over real IPC, the same row
  read directly from SQLite after the app stops, and both still present after
  restart;
- zero console/page errors; artifacts (`result.json`, `today.png`,
  `restart-today.png`, `seed-v2-backup.db`, logs) in
  `.conductor/evidence/native-smoke-2026-12-03T03-55-25-124Z/`.

`scripts/native-smoke.test.mjs` covers the v4 fixtures (including a real
migrated SQLite file read back through `readQuranBookmarkRows`) and both retry
paths: a first-phase retry restores the v2 seed (asserted schema 2, no Quran
tables), a restart retry keeps the migrated v4 database.

`scripts/schema-compat.mjs` copies a real v3 data directory, snapshots it,
launches the packaged exe with `TAURI_E2E_APP_DATA_DIR`, requires startup
evidence (child alive + isolated WebView2 profile created), stops it, and
re-snapshots. The installed `%APPDATA%\com.rafiqcompanion.app\rafiq.db` was
verified as schema 3 (`meta`, `prayer_log`, `recitation`, `settings`; 4 prayer
rows, 11 settings rows), so no synthetic v3 copy was needed. The run asserted
`before.schemaVersion = 3`, `after.schemaVersion = 4`, all v3 tables retained
plus exactly the three Quran tables, unchanged `prayer_log` (4) and `settings`
(11) counts, empty new Quran tables, and packaged `ProductVersion 1.4.1`
matching `package.json`. `--wait-ms=0` still fails closed (unit-tested).

## Native smoke details

`pnpm native:smoke` (no literal `--`, no `--skip-build`): exit 0. Today rendered
`Rafiq v1.4.1` with six prayer rows; location-local date `2026-12-03`; logged
fajr `qada`; `add_quran_bookmark` persisted surah 2 ayah 255; direct DB read
reported v4 with 2 prayer rows; restart read-back found both the logged prayer
and the bookmark; console and page-error lists were empty and the temporary
data directory was deleted.

## E2E coverage

`pnpm e2e`: 52 tests passed (2.6m), 10 specs. New `e2e/quran-notes.spec.ts`
(6 tests):

1. bookmark persists across reload;
2. ayah note add → edit → clear while the bookmark survives;
3. surah note roundtrips through the reader and `/quran/bookmarks`;
4. bookmarks view groups by surah, jumps to the reader, deletes, and exposes
   surah-note add/edit states;
5. reading progress survives reload, shows the Continue pill (and the list
   Continue card) and only jumps when clicked — no auto-jump;
6. recitation follow-scroll writes no `report_quran_progress` (invoke wrapper
   count stays 0 across twelve scrolls while following; stopping playback and
   scrolling then writes, proving the counter works), with the jump pill hidden
   throughout.

`e2e/helpers/mock-tauri.ts` now persists `quranBookmarks`, `quranSurahNotes`,
and `quranProgress` in `rafiq:e2e:mock`, implements all ten `quran_notes`
commands (with Rust-matching validation/limits), and reports `db_status`
version 4.

## Final gate

| Command                                                       | Exit |
| ------------------------------------------------------------- | ---- |
| `pnpm verify`                                                 | 0    |
| `pnpm build`                                                  | 0    |
| `pnpm e2e`                                                    | 0    |
| `pnpm tauri build --config scripts/tauri-unsigned.json`       | 0    |
| `pnpm native:smoke`                                           | 0    |
| `pnpm native:compat`                                          | 0    |
| `git diff --check`                                            | 0    |

## Deviations, blockers, notes

- `e2e/quran.spec.ts` counted `a[href^="/quran/"]` links; the new Bookmarks
  entry made that 115. The selector now excludes `/quran/bookmarks` so the
  assertion still checks 114 surah links. Test-only fix.
- No blockers. No new runtime dependency, no version bump, `package.json`
  scripts untouched.
- The installed data directory was already schema 3, so the compat proof used
  it directly (copied to a temp directory); it was not modified.

## Primary verification

The primary reran the full final chain at code head `c173201`; the working tree
contained only this evidence file. Log:
`.conductor/evidence/phase-5-primary-gate.log`.

| Command                                                       | Exit |
| ------------------------------------------------------------- | ---- |
| `pnpm verify`                                                 | 0    |
| `pnpm build`                                                  | 0    |
| `pnpm e2e`                                                    | 0    |
| `pnpm tauri build --config scripts/tauri-unsigned.json`       | 0    |
| `pnpm native:smoke`                                           | 0    |
| `pnpm native:compat`                                          | 0    |
| `git diff --check`                                            | 0    |

`SUMMARY verify=0 build=0 e2e=0 tauri=0 native=0 compat=0 diff=0
HEAD=c173201`.

- `pnpm verify`: 42 Vitest files / 372 tests; Rust 132 app + 6 integration +
  185 core = 323 tests; the audit, diff-coverage, native-smoke, and
  schema-compat script suites passed; rustfmt and Clippy `-D warnings` passed.
- `pnpm e2e`: 52 Playwright tests passed across 10 specs.
- Unsigned packaging produced `Rafiq_1.4.1_x64_en-US.msi` (10.07 MiB) and
  `Rafiq_1.4.1_x64-setup.exe` (7.52 MiB).
- Native smoke artifact
  `.conductor/evidence/native-smoke-2026-12-03T04-03-37-017Z/result.json`
  reports `ok: true`; seeded schema 2, migrated to 4, both first and restart
  attempts succeeded on attempt 1, the 2026-07-01 baseline prayer and the new
  `2026-12-03` fajr `qada` row survived, the surah 2 ayah 255 bookmark survived
  restart, console and page-error lists were empty, and cleanup killed the app
  and deleted the temp data directory.
- `pnpm native:compat` reported `before.schemaVersion` 3 to
  `after.schemaVersion` 4, preserved 4 prayer and 11 settings rows, created
  exactly the three Quran tables with zero rows, matched ProductVersion 1.4.1,
  and recorded `childAlive: true`, `webview2Seen: true`, `ok: true`,
  `failures: []`.
- Diff scope for `4e676f8..HEAD` was the twelve allowed files; this evidence
  file is the thirteenth.
