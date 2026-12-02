#!/usr/bin/env node
/**
 * Seeds a schema-v2 SQLite database for the native smoke test.
 *
 * The native app migrates an existing v2 database to v3 on startup, so the
 * fixture must be exactly the v1.2.0 shape (see fixtures/schema-v2.sql), not
 * the current schema. Uses Node's built-in `node:sqlite`; run with
 * `node --experimental-sqlite`.
 *
 * CLI: node --experimental-sqlite scripts/seed-v2-db.mjs <dataDir>
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const SCHEMA_V2_PATH = path.join(HERE, 'fixtures', 'schema-v2.sql');
export const DATABASE_FILENAME = 'rafiq.db';
export const SEED_SCHEMA_VERSION = 2;

/** The single pre-existing prayer_log row, preserved across the migration. */
export const SEED_BASELINE = Object.freeze({
  logDate: '2026-07-01',
  prayer: 'fajr',
  loggedAt: '2026-07-01T05:12:00Z',
  status: 'on_time',
});

/** Settings that make the app skip onboarding and resolve a city. */
export const SEED_SETTINGS = Object.freeze({
  onboarding_complete: 'true',
  locale: 'en',
  prayer_location:
    '{"city_id":"melbourne-au-119","latitude":null,"longitude":null}',
});

/** Columns read back from `prayer_log` by {@link readDatabaseSnapshot}. */
export const PRAYER_LOG_COLUMNS = Object.freeze([
  'log_date',
  'prayer',
  'logged_at',
  'status',
]);

/**
 * Creates `<dataDir>/rafiq.db` with the v2 schema, a v2 version row, the
 * onboarding/location settings, and one baseline prayer_log row.
 *
 * @param {string} dataDir Directory that will hold `rafiq.db`.
 * @param {{schemaPath?: string}} [options]
 * @returns {{dbPath: string, baseline: typeof SEED_BASELINE, schemaVersion: number, tables: string[]}}
 */
export function seedV2Database(dataDir, options = {}) {
  if (typeof dataDir !== 'string' || dataDir.trim() === '') {
    throw new TypeError('seedV2Database requires a data directory');
  }
  const schemaPath = options.schemaPath ?? SCHEMA_V2_PATH;
  const schemaSql = readFileSync(schemaPath, 'utf8');
  mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, DATABASE_FILENAME);

  const db = new DatabaseSync(dbPath);
  try {
    db.exec(schemaSql);
    db.prepare('INSERT INTO meta (id, schema_version) VALUES (1, ?1)').run(
      SEED_SCHEMA_VERSION,
    );
    const insertSetting = db.prepare(
      'INSERT INTO settings (key, value) VALUES (?1, ?2)',
    );
    for (const [key, value] of Object.entries(SEED_SETTINGS)) {
      insertSetting.run(key, value);
    }
    db.prepare(
      'INSERT INTO prayer_log (log_date, prayer, logged_at, status) VALUES (?1, ?2, ?3, ?4)',
    ).run(
      SEED_BASELINE.logDate,
      SEED_BASELINE.prayer,
      SEED_BASELINE.loggedAt,
      SEED_BASELINE.status,
    );
  } finally {
    db.close();
  }

  const snapshot = readDatabaseSnapshot(dbPath);
  return {
    dbPath,
    baseline: SEED_BASELINE,
    schemaVersion: snapshot.schemaVersion,
    tables: snapshot.tables,
  };
}

/**
 * Reads the tables, schema version, and prayer_log rows straight from SQLite.
 *
 * @param {string} dbPath
 * @returns {{schemaVersion: number, tables: string[], rows: Array<Record<string, string>>}}
 */
export function readDatabaseSnapshot(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => String(row.name));
    const schemaVersion = tables.includes('meta')
      ? Number(
          db.prepare('SELECT schema_version FROM meta WHERE id = 1').get()
            ?.schema_version ?? 0,
        )
      : 0;
    const rows = tables.includes('prayer_log')
      ? db
          .prepare(
            `SELECT ${PRAYER_LOG_COLUMNS.join(', ')} FROM prayer_log ORDER BY log_date, prayer`,
          )
          .all()
          .map((row) => {
            const entry = {};
            for (const column of PRAYER_LOG_COLUMNS) entry[column] = String(row[column]);
            return entry;
          })
      : [];
    return { schemaVersion, tables, rows };
  } finally {
    db.close();
  }
}

/**
 * Formats an instant as the civil `YYYY-MM-DD` date in an IANA time zone.
 * Host-independent: the machine's own zone is never consulted.
 *
 * @param {Date|string|number} instant
 * @param {string} timeZone
 * @returns {string}
 */
export function localDateInZone(instant, timeZone) {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`invalid instant: ${String(instant)}`);
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

async function main() {
  const dataDir = process.argv[2];
  if (!dataDir) {
    console.error('usage: node --experimental-sqlite scripts/seed-v2-db.mjs <dataDir>');
    process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify(seedV2Database(dataDir), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
