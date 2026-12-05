/**
 * Shared SQLite reads and result validation for the native smokes.
 *
 * These assertions are platform-neutral: every OS entry drives the same app
 * writes through its own IPC bridge and then proves them with these helpers.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { SEED_BASELINE, SEED_SCHEMA_VERSION } from '../seed-v2-db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Sidebar version text shipped by the app, derived from package.json. */
export const APP_VERSION_TEXT = `Rafiq v${JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version}`;
/** Schema version this build migrates the v2 seed to. */
export const MIGRATED_SCHEMA_VERSION = 4;
/** Tables migration 4 must add on top of the v3 `recitation` table. */
export const QURAN_TABLES = ['quran_bookmarks', 'quran_surah_notes', 'quran_progress'];
/** Real IPC bookmark written by the first run and read back after restart. */
export const SMOKE_BOOKMARK = { surahId: 2, ayahNumber: 255, note: 'native smoke bookmark' };
/** Tables the backup envelope carries; counts are compared to the live file. */
export const BACKUP_TABLES = [
  'meta',
  'settings',
  'prayer_log',
  'recitation',
  'quran_bookmarks',
  'quran_surah_notes',
  'quran_progress',
];
/** Prayers the Today UI must render. */
export const REQUIRED_PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
/** Fields `get_prayer_times` must return as ISO timestamps. */
export const PRAYER_TIME_FIELDS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function hasPrayerRow(rows, logDate, prayer) {
  return (
    Array.isArray(rows) &&
    rows.some((row) => row?.log_date === logDate && row?.prayer === prayer)
  );
}

export function hasBookmark(rows, { surahId, ayahNumber, note }) {
  return (
    Array.isArray(rows) &&
    rows.some(
      (row) =>
        row?.surah_id === surahId && row?.ayah_number === ayahNumber && row?.note === note,
    )
  );
}

/**
 * Reads bookmark rows straight from SQLite so the smoke proves the IPC write
 * reached disk, not just process memory. Exported for the unit fixtures.
 *
 * @param {string} dbPath
 * @returns {Array<{surah_id: number, ayah_number: number, note: string | null}>}
 */
export function readQuranBookmarkRows(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return db
      .prepare(
        `SELECT surah_id, ayah_number, note
         FROM quran_bookmarks
         ORDER BY surah_id ASC, ayah_number ASC`,
      )
      .all()
      .map((row) => ({ ...row }));
  } finally {
    db.close();
  }
}

export function isIsoTimestamp(value) {
  return typeof value === 'string' && value.includes('T') && !Number.isNaN(Date.parse(value));
}

/**
 * Per-table `COUNT(*)` read straight from SQLite. Used to prove the exported
 * envelope matches the live database (AC-1) and that a restore put every row
 * back (AC-2).
 *
 * @param {string} dbPath
 * @returns {Record<string, number>}
 */
export function readTableCounts(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return Object.fromEntries(
      BACKUP_TABLES.map((table) => [
        table,
        db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total,
      ]),
    );
  } finally {
    db.close();
  }
}

/**
 * Deletes every user table's rows while keeping the `meta` schema row, so the
 * app still boots at v4 and the restore has to repopulate all seven tables.
 *
 * @param {string} dbPath
 */
export function wipeUserTables(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA foreign_keys = OFF;');
    for (const table of BACKUP_TABLES.filter((name) => name !== 'meta')) {
      db.exec(`DELETE FROM ${table};`);
    }
  } finally {
    db.close();
  }
}

/**
 * Decides whether a collected smoke result proves the Phase 5 claims. Returns
 * human-readable problems; an empty array means the run passed. Exported so
 * the harness self-tests can prove each decision fails when it should.
 *
 * @param {object} result
 * @returns {string[]}
 */
export function validateSmokeResult(result) {
  const problems = [];
  const require = (condition, message) => {
    if (!condition) problems.push(message);
  };

  const seed = result?.seed ?? {};
  const seedTables = seed.tables ?? [];
  require(seed.schemaVersion === SEED_SCHEMA_VERSION, `seed schema version is ${seed.schemaVersion}, expected ${SEED_SCHEMA_VERSION}`);
  require(
    ['meta', 'settings', 'prayer_log'].every((table) => seedTables.includes(table)),
    'seed is missing one of the v2 tables (meta, settings, prayer_log)',
  );
  require(!seedTables.includes('recitation'), 'seed unexpectedly contains the v3 recitation table');
  require(
    seed.baselineRow?.logDate === SEED_BASELINE.logDate &&
      seed.baselineRow?.prayer === SEED_BASELINE.prayer,
    'seed baseline prayer_log row is missing',
  );

  const ui = result?.firstRun?.ui ?? {};
  require(ui.appVersionText === APP_VERSION_TEXT, `sidebar version is "${ui.appVersionText}", expected "${APP_VERSION_TEXT}"`);
  for (const prayer of REQUIRED_PRAYERS) {
    require(
      Array.isArray(ui.prayerRows) &&
        ui.prayerRows.some((row) => row?.name === prayer && row?.time),
      `Today UI is missing the ${prayer} prayer row`,
    );
  }
  require(
    typeof ui.timezoneLabel === 'string' && ui.timezoneLabel.includes('Australia/Melbourne'),
    'Today UI did not present the Australia/Melbourne timezone',
  );

  const ipc = result?.firstRun?.ipc ?? {};
  require(
    ipc.location?.city?.name === 'Melbourne' && ipc.location?.timezone === 'Australia/Melbourne',
    'get_resolved_location did not resolve Melbourne / Australia/Melbourne',
  );
  require(
    typeof ipc.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ipc.localDate),
    `location-local date is invalid: ${ipc.localDate}`,
  );
  require(
    ipc.dbStatus?.version === MIGRATED_SCHEMA_VERSION,
    `db_status reported version ${ipc.dbStatus?.version}, expected ${MIGRATED_SCHEMA_VERSION}`,
  );
  for (const field of PRAYER_TIME_FIELDS) {
    require(
      isIsoTimestamp(ipc.prayerTimes?.[field]),
      `get_prayer_times did not return an ISO timestamp for ${field}`,
    );
  }
  require(
    ipc.loggedEntry?.log_date === ipc.localDate && ipc.loggedEntry?.prayer === 'fajr',
    'log_prayer did not return the fajr entry for the location-local date',
  );
  require(
    hasPrayerRow(ipc.prayerLog, SEED_BASELINE.logDate, SEED_BASELINE.prayer),
    'first read-back lost the seeded baseline row',
  );
  require(
    hasPrayerRow(ipc.prayerLog, ipc.localDate, 'fajr'),
    'first read-back is missing the newly logged prayer entry',
  );

  const db = result?.firstRun?.db ?? {};
  require(
    db.schemaVersion === MIGRATED_SCHEMA_VERSION,
    `database schema version is ${db.schemaVersion}, expected ${MIGRATED_SCHEMA_VERSION}`,
  );
  require(
    Array.isArray(db.tables) && db.tables.includes('recitation'),
    'migration did not create the recitation table',
  );
  for (const table of QURAN_TABLES) {
    require(
      Array.isArray(db.tables) && db.tables.includes(table),
      `migration did not create the ${table} table`,
    );
  }
  require(
    hasPrayerRow(db.rows, SEED_BASELINE.logDate, SEED_BASELINE.prayer),
    'migration lost the seeded baseline row',
  );
  require(
    hasPrayerRow(db.rows, ipc.localDate, 'fajr'),
    'database is missing the newly logged prayer row',
  );

  const quran = ipc.quran ?? {};
  require(
    Array.isArray(quran.initial) && quran.initial.length === 0,
    'Quran bookmarks were not empty before the first write',
  );
  require(
    hasBookmark([quran.added], SMOKE_BOOKMARK),
    'add_quran_bookmark did not return the written bookmark',
  );
  require(
    hasBookmark(quran.fetched, SMOKE_BOOKMARK),
    'get_quran_bookmarks_for_surah did not return the new bookmark',
  );
  require(
    hasBookmark(db.quranBookmarks, SMOKE_BOOKMARK),
    'database is missing the new Quran bookmark row',
  );

  const restart = result?.restart ?? {};
  require(
    restart.ipc?.dbStatus?.version === MIGRATED_SCHEMA_VERSION,
    `schema version is not ${MIGRATED_SCHEMA_VERSION} after the restart`,
  );
  require(
    hasPrayerRow(restart.ipc?.prayerLog, ipc.localDate, 'fajr'),
    'the logged entry did not survive the app restart',
  );
  require(
    restart.db?.schemaVersion === MIGRATED_SCHEMA_VERSION,
    `schema version is not ${MIGRATED_SCHEMA_VERSION} after the restart (direct read)`,
  );
  require(
    hasBookmark(restart.ipc?.quranBookmarks, SMOKE_BOOKMARK),
    'the Quran bookmark did not survive the app restart',
  );
  require(
    hasBookmark(restart.db?.quranBookmarks, SMOKE_BOOKMARK),
    'the Quran bookmark is missing from the database after the restart',
  );

  require((result?.errors?.pageErrors ?? []).length === 0, 'the page reported uncaught errors');
  require((result?.errors?.console ?? []).length === 0, 'the page logged console errors');
  return problems;
}
