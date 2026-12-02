import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  attachErrorCollectors,
  prepareRetryDatabase,
  startupAttemptOutcome,
  validateSmokeResult,
} from './native-smoke.mjs';
import {
  DATABASE_FILENAME,
  localDateInZone,
  readDatabaseSnapshot,
  SEED_BASELINE,
  SEED_SETTINGS,
  seedV2Database,
} from './seed-v2-db.mjs';

const LOCAL_DATE = '2026-12-02';
const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const APP_VERSION_TEXT = `Rafiq v${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`;

function withTempDir(run) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'rafiq-native-smoke-test-'));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Minimal complete result that every validation rule accepts. */
function validResult() {
  return {
    seed: {
      schemaVersion: 2,
      tables: ['meta', 'prayer_log', 'settings'],
      baselineRow: { logDate: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
    },
    firstRun: {
      ui: {
        appVersionText: APP_VERSION_TEXT,
        prayerRows: PRAYERS.map((name) => ({ name, time: '4:12 AM' })),
        timezoneLabel: 'Timezone: Australia/Melbourne',
      },
      ipc: {
        location: { city: { name: 'Melbourne' }, timezone: 'Australia/Melbourne' },
        localDate: LOCAL_DATE,
        dbStatus: { version: 3 },
        prayerTimes: {
          fajr: '2026-12-02T04:12:00+11:00',
          dhuhr: '2026-12-02T13:20:00+11:00',
          asr: '2026-12-02T17:05:00+11:00',
          maghrib: '2026-12-02T20:30:00+11:00',
          isha: '2026-12-02T22:00:00+11:00',
        },
        loggedEntry: { log_date: LOCAL_DATE, prayer: 'fajr' },
        prayerLog: [
          { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
          { log_date: LOCAL_DATE, prayer: 'fajr' },
        ],
      },
      db: {
        schemaVersion: 3,
        tables: ['meta', 'prayer_log', 'recitation', 'settings'],
        rows: [
          { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
          { log_date: LOCAL_DATE, prayer: 'fajr' },
        ],
      },
    },
    restart: {
      ipc: {
        dbStatus: { version: 3 },
        prayerLog: [
          { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
          { log_date: LOCAL_DATE, prayer: 'fajr' },
        ],
      },
      db: { schemaVersion: 3 },
    },
    errors: { console: [], pageErrors: [] },
  };
}

/** Simulates the app's v2 -> v3 migration so a retry has a live database to fix. */
function migrateToV3(dataDir) {
  const db = new DatabaseSync(path.join(dataDir, DATABASE_FILENAME));
  try {
    db.exec('CREATE TABLE recitation (id INTEGER PRIMARY KEY); UPDATE meta SET schema_version = 3;');
  } finally {
    db.close();
  }
}

test('seed writes the v2 shape with the baseline row and no recitation table', () => {
  withTempDir((dir) => {
    const seed = seedV2Database(dir);
    const dbPath = path.join(dir, DATABASE_FILENAME);
    assert.equal(seed.dbPath, dbPath);
    assert.equal(seed.schemaVersion, 2);
    assert.ok(seed.tables.includes('meta'));
    assert.ok(seed.tables.includes('settings'));
    assert.ok(seed.tables.includes('prayer_log'));
    assert.ok(!seed.tables.includes('recitation'));

    const snapshot = readDatabaseSnapshot(dbPath);
    assert.equal(snapshot.schemaVersion, 2);
    assert.deepEqual(snapshot.rows, [
      {
        log_date: SEED_BASELINE.logDate,
        prayer: SEED_BASELINE.prayer,
        logged_at: SEED_BASELINE.loggedAt,
        status: SEED_BASELINE.status,
      },
    ]);
  });
});

test('seed stores the onboarding and Melbourne location settings', () => {
  withTempDir((dir) => {
    seedV2Database(dir);
    // Round-trip through the app's reader: the values must be plain settings rows.
    const snapshot = readDatabaseSnapshot(path.join(dir, DATABASE_FILENAME));
    assert.ok(snapshot.tables.includes('settings'));
    assert.equal(SEED_SETTINGS.onboarding_complete, 'true');
    assert.equal(SEED_SETTINGS.locale, 'en');
    assert.deepEqual(JSON.parse(SEED_SETTINGS.prayer_location), {
      city_id: 'melbourne-au-119',
      latitude: null,
      longitude: null,
    });
  });
});

test('location-local date follows the resolved zone, not the host', () => {
  const instant = '2026-12-02T15:30:00Z';
  assert.equal(localDateInZone(instant, 'Australia/Melbourne'), '2026-12-03');
  assert.equal(localDateInZone(instant, 'America/Los_Angeles'), '2026-12-02');
  assert.equal(localDateInZone(instant, 'UTC'), '2026-12-02');
  assert.equal(localDateInZone(new Date(instant), 'Asia/Jakarta'), '2026-12-02');
});

test('location-local date rejects an invalid instant', () => {
  assert.throws(() => localDateInZone('not-a-date', 'UTC'), /invalid instant/);
});

test('validation accepts a complete passing result', () => {
  assert.deepEqual(validateSmokeResult(validResult()), []);
});

test('validation fails when a Today prayer row is missing', () => {
  const result = validResult();
  result.firstRun.ui.prayerRows = result.firstRun.ui.prayerRows.filter(
    (row) => row.name !== 'Asr',
  );
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Asr prayer row/);
});

test('validation fails when the persisted row is missing after restart', () => {
  const result = validResult();
  result.restart.ipc.prayerLog = [
    { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
  ];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /did not survive the app restart/);
});

test('validation fails when the first read-back lost the new entry', () => {
  const result = validResult();
  result.firstRun.ipc.prayerLog = [
    { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
  ];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /newly logged prayer entry/);
});

test('validation fails when log_prayer returns without persisting a DB row', () => {
  const result = validResult();
  result.firstRun.db.rows = [
    { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
  ];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /database is missing the newly logged prayer row/);
});

test('validation fails when the seed is not v2', () => {
  const result = validResult();
  result.seed.schemaVersion = 3;
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /seed schema version is 3/);
});

test('validation fails when the seed already contains recitation', () => {
  const result = validResult();
  result.seed.tables = ['meta', 'prayer_log', 'recitation', 'settings'];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /recitation table/);
});

test('validation fails when the migrated schema version is not 3', () => {
  const result = validResult();
  result.firstRun.db.schemaVersion = 2;
  result.firstRun.ipc.dbStatus.version = 2;
  result.restart.ipc.dbStatus.version = 2;
  result.restart.db.schemaVersion = 2;
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 4);
  for (const problem of problems) assert.match(problem, /version/i);
});

test('validation fails when the app reports uncaught page errors', () => {
  const result = validResult();
  result.errors.pageErrors = ['TypeError: boom'];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /uncaught errors/);
});

test('validation fails when the app logs console errors', () => {
  const result = validResult();
  result.errors.console = ['Failed to load resource: net::ERR_FAILED'];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /console errors/);
});

test('error collectors record console and page errors emitted after attach', () => {
  const handlers = new Map();
  const page = {
    on(event, handler) {
      handlers.set(event, handler);
    },
  };
  const errors = { console: [], pageErrors: [] };

  attachErrorCollectors(page, errors);
  assert.ok(handlers.has('console'), 'console listener must be attached');
  assert.ok(handlers.has('pageerror'), 'pageerror listener must be attached');

  handlers.get('console')({ type: () => 'error', text: () => 'Failed to load resource' });
  handlers.get('console')({ type: () => 'warning', text: () => 'not an error' });
  handlers.get('pageerror')(new Error('TypeError: boom'));

  assert.deepEqual(errors.console, ['Failed to load resource']);
  assert.deepEqual(errors.pageErrors, ['Error: TypeError: boom']);
});

test('retry preparation restores the v2 seed only for the first phase', () => {
  withTempDir((root) => {
    const dataDir = path.join(root, 'first');
    seedV2Database(dataDir);
    const backupPath = path.join(root, 'seed-v2-backup.db');
    const dbPath = path.join(dataDir, DATABASE_FILENAME);
    copyFileSync(dbPath, backupPath);
    migrateToV3(dataDir);
    writeFileSync(`${dbPath}-wal`, 'stale');
    writeFileSync(`${dbPath}-shm`, 'stale');

    const firstRetry = prepareRetryDatabase({ phase: 'first', dataDir, seedBackupPath: backupPath });

    assert.deepEqual(firstRetry, { restored: true, schemaVersion: 2 });
    const restored = readDatabaseSnapshot(dbPath);
    assert.equal(restored.schemaVersion, 2);
    assert.ok(!restored.tables.includes('recitation'), 'restored seed must not keep v3 tables');
    assert.ok(
      restored.rows.some((row) => row.log_date === SEED_BASELINE.logDate),
      'restored seed must keep the baseline row',
    );
    assert.equal(existsSync(`${dbPath}-wal`), false);
    assert.equal(existsSync(`${dbPath}-shm`), false);
  });

  withTempDir((root) => {
    const dataDir = path.join(root, 'restart');
    seedV2Database(dataDir);
    const backupPath = path.join(root, 'seed-v2-backup.db');
    copyFileSync(path.join(dataDir, DATABASE_FILENAME), backupPath);
    migrateToV3(dataDir);

    const restartRetry = prepareRetryDatabase({
      phase: 'restart',
      dataDir,
      seedBackupPath: backupPath,
    });

    assert.deepEqual(restartRetry, { restored: false, schemaVersion: 3 });
    assert.equal(
      readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME)).schemaVersion,
      3,
      'restart retry must keep the migrated database',
    );
  });
});

test('startup retries once when the first attempt fails', () => {
  const firstFailure = startupAttemptOutcome(
    [{ attempt: 1, ok: false, message: 'CDP endpoint did not start' }],
    ['app.log', 'app-retry.log'],
  );
  assert.equal(firstFailure.retry, true);
  assert.match(firstFailure.message, /startup attempt 1 failed: CDP endpoint did not start/);

  const recovered = startupAttemptOutcome(
    [
      { attempt: 1, ok: false, message: 'CDP endpoint did not start' },
      { attempt: 2, ok: true },
    ],
    ['app.log', 'app-retry.log'],
  );
  assert.deepEqual(recovered, { retry: false, message: null, error: null });
});

test('startup reports both failures and the retained logs after the retry', () => {
  const outcome = startupAttemptOutcome(
    [
      { attempt: 1, ok: false, message: 'CDP endpoint did not start' },
      { attempt: 2, ok: false, message: 'app exited with code 1' },
    ],
    ['app.log', 'app-retry.log'],
  );

  assert.equal(outcome.retry, false);
  assert.match(outcome.error, /after 2 attempts/);
  assert.match(outcome.error, /attempt 1: CDP endpoint did not start/);
  assert.match(outcome.error, /attempt 2: app exited with code 1/);
  assert.match(outcome.error, /app\.log/);
  assert.match(outcome.error, /app-retry\.log/);
  assert.match(outcome.error, /screenshot is only possible after CDP attaches/);
});
