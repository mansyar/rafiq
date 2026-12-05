import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { parseArgs, platformGate } from './native/cli.mjs';
import {
  hasBookmark,
  hasPrayerRow,
  isIsoTimestamp,
  readQuranBookmarkRows,
  readTableCounts,
  validateSmokeResult,
  wipeUserTables,
} from './native/db.mjs';
import {
  captureLogTail,
  copyDatabase,
  createArtifactsDir,
  writeLogFile,
  writeResultJson,
} from './native/artifacts.mjs';
import { stopApp, waitForExit } from './native/process.mjs';
import {
  attachErrorCollectors,
  prepareRetryDatabase,
  startupAttemptOutcome,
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
const BOOKMARK = { surah_id: 2, ayah_number: 255, note: 'native smoke bookmark' };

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
        dbStatus: { version: 4 },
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
        quran: {
          initial: [],
          added: BOOKMARK,
          fetched: [BOOKMARK],
        },
      },
      db: {
        schemaVersion: 4,
        tables: [
          'meta',
          'prayer_log',
          'quran_bookmarks',
          'quran_progress',
          'quran_surah_notes',
          'recitation',
          'settings',
        ],
        rows: [
          { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
          { log_date: LOCAL_DATE, prayer: 'fajr' },
        ],
        quranBookmarks: [BOOKMARK],
      },
    },
    restart: {
      ipc: {
        dbStatus: { version: 4 },
        prayerLog: [
          { log_date: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
          { log_date: LOCAL_DATE, prayer: 'fajr' },
        ],
        quranBookmarks: [BOOKMARK],
      },
      db: { schemaVersion: 4, quranBookmarks: [BOOKMARK] },
    },
    errors: { console: [], pageErrors: [] },
  };
}

/** Simulates the app's full v2 -> v4 migration so a retry has a live database to fix. */
function migrateToV4(dataDir) {
  const db = new DatabaseSync(path.join(dataDir, DATABASE_FILENAME));
  try {
    db.exec(`
      CREATE TABLE recitation (id INTEGER PRIMARY KEY);
      CREATE TABLE quran_bookmarks (surah_id INTEGER, ayah_number INTEGER, note TEXT, created_at TEXT, updated_at TEXT);
      CREATE TABLE quran_surah_notes (surah_id INTEGER PRIMARY KEY, note TEXT);
      CREATE TABLE quran_progress (surah_id INTEGER PRIMARY KEY, last_ayah INTEGER);
      UPDATE meta SET schema_version = 4;
    `);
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

test('validation fails when the migrated schema version is not 4', () => {
  const result = validResult();
  result.firstRun.db.schemaVersion = 3;
  result.firstRun.ipc.dbStatus.version = 3;
  result.restart.ipc.dbStatus.version = 3;
  result.restart.db.schemaVersion = 3;
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 4);
  for (const problem of problems) assert.match(problem, /version/i);
});

test('validation fails when a v4 Quran table is missing', () => {
  const result = validResult();
  result.firstRun.db.tables = result.firstRun.db.tables.filter(
    (table) => table !== 'quran_progress',
  );
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /quran_progress table/);
});

test('validation fails when the bookmark write did not round-trip over IPC', () => {
  const result = validResult();
  result.firstRun.ipc.quran.fetched = [];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /get_quran_bookmarks_for_surah/);
});

test('validation fails when the bookmark write is missing from SQLite', () => {
  const result = validResult();
  result.firstRun.db.quranBookmarks = [];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /database is missing the new Quran bookmark row/);
});

test('validation fails when the bookmark did not survive the restart', () => {
  const result = validResult();
  result.restart.ipc.quranBookmarks = [];
  const problems = validateSmokeResult(result);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Quran bookmark did not survive the app restart/);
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

test('bookmark rows are read straight from the migrated SQLite file', () => {
  withTempDir((dir) => {
    seedV2Database(dir);
    migrateToV4(dir);
    const dbPath = path.join(dir, DATABASE_FILENAME);
    const db = new DatabaseSync(dbPath);
    try {
      db.prepare(
        `INSERT INTO quran_bookmarks (surah_id, ayah_number, note, created_at, updated_at)
         VALUES (2, 255, 'note', '2026-12-03T00:00:00Z', '2026-12-03T00:00:00Z')`,
      ).run();
    } finally {
      db.close();
    }

    assert.deepEqual(readQuranBookmarkRows(dbPath), [
      { surah_id: 2, ayah_number: 255, note: 'note' },
    ]);
  });
});

test('retry preparation restores the v2 seed only for the first phase', () => {
  withTempDir((root) => {
    const dataDir = path.join(root, 'first');
    seedV2Database(dataDir);
    const backupPath = path.join(root, 'seed-v2-backup.db');
    const dbPath = path.join(dataDir, DATABASE_FILENAME);
    copyFileSync(dbPath, backupPath);
    migrateToV4(dataDir);
    writeFileSync(`${dbPath}-wal`, 'stale');
    writeFileSync(`${dbPath}-shm`, 'stale');

    const firstRetry = prepareRetryDatabase({ phase: 'first', dataDir, seedBackupPath: backupPath });

    assert.deepEqual(firstRetry, { restored: true, schemaVersion: 2 });
    const restored = readDatabaseSnapshot(dbPath);
    assert.equal(restored.schemaVersion, 2);
    assert.ok(!restored.tables.includes('recitation'), 'restored seed must not keep v3 tables');
    assert.ok(
      !restored.tables.includes('quran_bookmarks'),
      'restored seed must not keep v4 tables',
    );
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
    migrateToV4(dataDir);

    const restartRetry = prepareRetryDatabase({
      phase: 'restart',
      dataDir,
      seedBackupPath: backupPath,
    });

    assert.deepEqual(restartRetry, { restored: false, schemaVersion: 4 });
    assert.equal(
      readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME)).schemaVersion,
      4,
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

test('parseArgs accepts the shared flags and keeps their defaults', () => {
  assert.deepEqual(parseArgs([]), {
    skipBuild: false,
    keepData: false,
    artifacts: '.conductor/evidence',
    platform: null,
  });
  assert.deepEqual(
    parseArgs([
      '--skip-build',
      '--keep-data',
      '--artifacts',
      'tmp/evidence',
      '--platform',
      'linux',
    ]),
    {
      skipBuild: true,
      keepData: true,
      artifacts: 'tmp/evidence',
      platform: 'linux',
    },
  );
});

test('parseArgs rejects unknown flags and flags without values', () => {
  assert.throws(() => parseArgs(['--skip-buil']), /unknown argument: --skip-buil/);
  assert.throws(() => parseArgs(['--artifacts']), /--artifacts requires a directory/);
  assert.throws(() => parseArgs(['--platform']), /--platform requires a platform/);
});

test('platformGate skips only on a non-target host', () => {
  assert.deepEqual(platformGate('win32', 'win32'), { skip: false, message: null });
  assert.deepEqual(platformGate('win32', 'darwin'), {
    skip: true,
    message: 'native-smoke: skipped (Windows only)',
  });
  assert.deepEqual(platformGate('darwin', 'linux'), {
    skip: true,
    message: 'native-smoke: skipped (macOS only)',
  });
  assert.deepEqual(platformGate('linux', 'win32'), {
    skip: true,
    message: 'native-smoke: skipped (Linux only)',
  });
});

test('artifact helpers keep the evidence layout and serialization', () => {
  withTempDir((root) => {
    const { dir, stamp } = createArtifactsDir({ root, baseDir: 'evidence' });
    assert.equal(path.basename(dir), `native-smoke-${stamp}`);
    assert.match(stamp, /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/);
    assert.equal(existsSync(dir), true);

    const resultPath = writeResultJson(dir, { ok: true });
    assert.equal(readFileSync(resultPath, 'utf8'), `${JSON.stringify({ ok: true }, null, 2)}\n`);
    const logPath = writeLogFile(dir, ['first', 'second']);
    assert.equal(readFileSync(logPath, 'utf8'), 'first\nsecond\n');

    const source = path.join(root, 'source.db');
    writeFileSync(source, 'database bytes');
    const copied = copyDatabase(source, dir, 'seed-v2-backup.db');
    assert.equal(copied, path.join(dir, 'seed-v2-backup.db'));
    assert.equal(readFileSync(copied, 'utf8'), 'database bytes');
  });
});

test('captureLogTail bounds the retained log to its last lines', () => {
  const lines = ['one', 'two', 'three'];
  assert.deepEqual(captureLogTail(lines, 2), ['two', 'three']);
  assert.deepEqual(captureLogTail(lines, 0), []);
  assert.deepEqual(captureLogTail(lines), lines);
});

test('db row predicates and timestamp check match only exact values', () => {
  assert.equal(isIsoTimestamp('2026-12-02T04:12:00+11:00'), true);
  assert.equal(isIsoTimestamp('2026-12-02'), false);
  assert.equal(isIsoTimestamp(null), false);
  assert.equal(hasPrayerRow([{ log_date: LOCAL_DATE, prayer: 'fajr' }], LOCAL_DATE, 'fajr'), true);
  assert.equal(hasPrayerRow([], LOCAL_DATE, 'fajr'), false);
  const bookmarkMatch = { surahId: 2, ayahNumber: 255, note: 'native smoke bookmark' };
  assert.equal(hasBookmark([BOOKMARK], bookmarkMatch), true);
  assert.equal(hasBookmark([], bookmarkMatch), false);
});

test('db helpers count every user table and wipe all but meta', () => {
  withTempDir((dir) => {
    seedV2Database(dir);
    migrateToV4(dir);
    const dbPath = path.join(dir, DATABASE_FILENAME);
    const counts = readTableCounts(dbPath);
    assert.equal(counts.meta, 1);
    assert.equal(counts.settings, 3);
    assert.equal(counts.prayer_log, 1);
    assert.equal(counts.recitation, 0);

    wipeUserTables(dbPath);
    const wiped = readTableCounts(dbPath);
    assert.equal(wiped.meta, counts.meta);
    for (const table of Object.keys(counts).filter((name) => name !== 'meta')) {
      assert.equal(wiped[table], 0, `${table} must be empty after the wipe`);
    }
  });
});

/** Minimal fake child: enough `EventEmitter` surface for the process helpers. */
function fakeChild({ termExits = false } = {}) {
  const listeners = new Map();
  const child = {
    pid: 4242,
    exitCode: null,
    signalCode: null,
    killCalls: [],
    once(event, handler) {
      listeners.set(event, handler);
    },
    off(event, handler) {
      if (listeners.get(event) === handler) listeners.delete(event);
    },
    kill(signal) {
      child.killCalls.push(signal);
      if (signal === 'SIGKILL' || (signal === 'SIGTERM' && termExits)) {
        child.exit(null, signal);
      }
    },
    exit(code, signal) {
      child.exitCode = code;
      child.signalCode = signal;
      listeners.get('exit')?.(code, signal);
    },
  };
  return child;
}

test('waitForExit reports the code and signal that ended the child', async () => {
  const child = fakeChild();
  const pending = waitForExit(child, 1_000);
  child.exit(0, 'SIGTERM');
  assert.deepEqual(await pending, { exited: true, code: 0, signal: 'SIGTERM' });
});

test('stopApp reports the terminating signal and escalates when SIGTERM is ignored', async () => {
  const graceful = fakeChild({ termExits: true });
  const gracefulLog = [];
  assert.deepEqual(
    await stopApp(graceful, (message) => gracefulLog.push(message), {
      platform: 'linux',
      termTimeoutMs: 20,
      killTimeoutMs: 20,
    }),
    { stopped: true, signal: 'SIGTERM', escalated: false },
  );
  assert.deepEqual(graceful.killCalls, ['SIGTERM']);
  assert.match(gracefulLog[0], /Stopping process tree \(pid 4242\)/);

  const stubborn = fakeChild();
  const outcome = await stopApp(stubborn, () => {}, {
    platform: 'linux',
    termTimeoutMs: 5,
    killTimeoutMs: 50,
  });
  assert.deepEqual(outcome, { stopped: true, signal: 'SIGKILL', escalated: true });
  assert.deepEqual(stubborn.killCalls, ['SIGTERM', 'SIGKILL']);
});
