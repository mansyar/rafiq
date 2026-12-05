/**
 * Self-tests for the macOS packaged launch proof.
 *
 * These are pure tests of the entry's path resolution, schema poll, startup-log
 * matcher and result validator. They run on every host; the packaged flow
 * itself can only run on macOS.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { platformGate } from './cli.mjs';
import {
  findStartupEvidence,
  pollSchemaVersion,
  resolveBundlePath,
  validateMacosResult,
} from '../native-smoke-macos.mjs';

const EXPECTED = {
  seedVersion: 2,
  migratedVersion: 4,
  baseline: { logDate: '2026-07-01', prayer: 'fajr' },
  settingsKeys: ['onboarding_complete', 'locale', 'prayer_location'],
  quranTables: ['quran_bookmarks', 'quran_surah_notes', 'quran_progress'],
};

/** Complete passing result using the fallback startup evidence path. */
function validResult() {
  const settings = {
    onboarding_complete: 'true',
    locale: 'en',
    prayer_location: '{"city_id":"melbourne-au-119","latitude":null,"longitude":null}',
  };
  const baselineRow = { log_date: '2026-07-01', prayer: 'fajr', status: 'on_time' };
  return {
    ok: true,
    failure: null,
    checks: [
      { id: 'seed.schemaVersion', name: 'seed database is schema v2', passed: true, detail: null },
      { id: 'migration.schemaVersion', name: 'database reached schema v4', passed: true, detail: null },
    ],
    seed: {
      schemaVersion: 2,
      tables: ['meta', 'settings', 'prayer_log'],
      baselineRow: { logDate: '2026-07-01', prayer: 'fajr' },
      settings: { ...settings },
      rows: [{ ...baselineRow }],
    },
    launch: {
      schemaVersion: 4,
      tables: [
        'meta',
        'settings',
        'prayer_log',
        'recitation',
        ...EXPECTED.quranTables,
      ],
      rows: [{ ...baselineRow }],
      settings: { ...settings },
      counts: { meta: 1, settings: 3, prayer_log: 1 },
    },
    startup: {
      logFile: '/evidence/app.log',
      matchedLine: null,
      matchedPattern: null,
      fallback: {
        used: true,
        schemaVersion: 4,
        baselineRowPreserved: true,
        settingsPreserved: true,
        processAlive: true,
        reason: 'fallback',
      },
    },
    exit: {
      stopped: true,
      signal: 'SIGTERM',
      escalated: false,
      exited: true,
      code: 0,
      exitSignal: null,
    },
  };
}

/** Deep clone through JSON so no test can leak a mutation into another. */
function cloneResult() {
  return JSON.parse(JSON.stringify(validResult()));
}

test('resolves the packaged macOS binary inside Rafiq.app', () => {
  assert.equal(
    resolveBundlePath('/repo'),
    path.join(
      '/repo',
      'src-tauri',
      'target',
      'release',
      'bundle',
      'macos',
      'Rafiq.app',
      'Contents',
      'MacOS',
      'rafiq',
    ),
  );
});

test('host gate skips the macOS entry on every other host', () => {
  assert.deepEqual(platformGate('darwin', 'win32'), {
    skip: true,
    message: 'native-smoke: skipped (macOS only)',
  });
  assert.deepEqual(platformGate('darwin', 'linux'), {
    skip: true,
    message: 'native-smoke: skipped (macOS only)',
  });
  assert.deepEqual(platformGate('darwin', 'darwin'), { skip: false, message: null });
});

test('startup matcher returns the exact window/tray line it matched', () => {
  const lines = [
    '2026-07-01T00:00:00Z INFO unrelated startup work',
    '2026-07-01T00:00:01Z INFO tray initialised',
    '2026-07-01T00:00:02Z INFO main window ready',
  ];
  const tray = findStartupEvidence(lines);
  assert.equal(tray.line, lines[1]);
  assert.match(tray.pattern, /tray/);
  const window = findStartupEvidence([lines[0], lines[2]]);
  assert.equal(window.line, lines[2]);
  assert.match(window.pattern, /window/);
});

test('startup matcher returns nulls when no window/tray line exists', () => {
  assert.deepEqual(findStartupEvidence(['[scheduler] notification failed', 'migration v2 to v4']), {
    line: null,
    pattern: null,
  });
  assert.deepEqual(findStartupEvidence([]), { line: null, pattern: null });
});

test('schema poll reaches the target version', async () => {
  const versions = [2, 2, 4];
  const outcome = await pollSchemaVersion({
    dbPath: '/tmp/rafiq.db',
    targetVersion: 4,
    intervalMs: 0,
    timeoutMs: 1_000,
    readVersion: () => versions.shift() ?? 4,
    sleep: async () => {},
  });
  assert.deepEqual(outcome, { reached: true, version: 4, timedOut: false });
});

test('schema poll times out at the bounded deadline', async () => {
  let clock = 0;
  const outcome = await pollSchemaVersion({
    dbPath: '/tmp/rafiq.db',
    targetVersion: 4,
    timeoutMs: 50,
    intervalMs: 10,
    readVersion: () => 2,
    sleep: async () => {
      clock += 20;
    },
    now: () => clock,
  });
  assert.deepEqual(outcome, { reached: false, version: 2, timedOut: true });
});

test('schema poll refuses a newer schema instead of accepting it', async () => {
  await assert.rejects(
    () =>
      pollSchemaVersion({
        dbPath: '/tmp/rafiq.db',
        targetVersion: 4,
        readVersion: () => 5,
        sleep: async () => {},
      }),
    /schema version 5 is newer than target 4/,
  );
  await assert.rejects(
    () => pollSchemaVersion({ dbPath: '/tmp/rafiq.db', targetVersion: 4 }),
    /requires readVersion/,
  );
});

test('macOS validator accepts a passing proof with fallback startup evidence', () => {
  assert.deepEqual(validateMacosResult(validResult(), EXPECTED), []);
});

test('macOS validator accepts a proof with a real startup log line', () => {
  const result = cloneResult();
  result.startup.matchedLine = 'INFO tray initialised';
  result.startup.matchedPattern = '/tray/';
  result.startup.fallback = { used: false };
  assert.deepEqual(validateMacosResult(result, EXPECTED), []);
});

test('macOS validator refuses a newer schema, lost rows and changed settings', () => {
  const newer = cloneResult();
  newer.launch.schemaVersion = 5;
  assert.match(validateMacosResult(newer, EXPECTED).join('\n'), /newer than expected 4/);

  const lostRow = cloneResult();
  lostRow.launch.rows = [];
  assert.match(validateMacosResult(lostRow, EXPECTED).join('\n'), /lost the seeded baseline row/);

  const changedSettings = cloneResult();
  changedSettings.launch.settings.locale = 'fr';
  assert.match(validateMacosResult(changedSettings, EXPECTED).join('\n'), /changed the locale setting/);

  const missingTable = cloneResult();
  missingTable.launch.tables = missingTable.launch.tables.filter(
    (table) => table !== 'quran_bookmarks',
  );
  assert.match(
    validateMacosResult(missingTable, EXPECTED).join('\n'),
    /did not create the quran_bookmarks table/,
  );
});

test('schema poll survives a transient lock and still refuses a newer schema (F3)', async () => {
  let calls = 0;
  const outcome = await pollSchemaVersion({
    dbPath: '/tmp/rafiq.db',
    targetVersion: 4,
    intervalMs: 0,
    timeoutMs: 1_000,
    readVersion: () => {
      calls += 1;
      if (calls === 1) throw new Error('database is locked');
      return 4;
    },
    sleep: async () => {},
  });
  assert.deepEqual(outcome, { reached: true, version: 4, timedOut: false });
  assert.equal(calls, 2);

  let clock = 0;
  await assert.rejects(
    () =>
      pollSchemaVersion({
        dbPath: '/tmp/rafiq.db',
        targetVersion: 4,
        timeoutMs: 50,
        intervalMs: 10,
        readVersion: () => {
          throw new Error('database is locked');
        },
        sleep: async () => {
          clock += 20;
        },
        now: () => clock,
      }),
    /database is locked/,
  );
});

test('macOS validator refuses absent startup evidence and a non-zero SIGTERM exit', () => {
  const noEvidence = cloneResult();
  noEvidence.startup.fallback.used = false;
  assert.match(
    validateMacosResult(noEvidence, EXPECTED).join('\n'),
    /no fallback evidence was recorded/,
  );

  const badExit = cloneResult();
  badExit.exit.code = 1;
  assert.match(validateMacosResult(badExit, EXPECTED).join('\n'), /ended with code 1/);

  const signalled = cloneResult();
  signalled.exit.code = null;
  signalled.exit.exitSignal = 'SIGTERM';
  assert.deepEqual(validateMacosResult(signalled, EXPECTED), []);

  const killed = cloneResult();
  killed.exit.code = null;
  killed.exit.exitSignal = 'SIGKILL';
  assert.match(validateMacosResult(killed, EXPECTED).join('\n'), /ended with code null/);

  const escalated = cloneResult();
  escalated.exit.escalated = true;
  assert.match(validateMacosResult(escalated, EXPECTED).join('\n'), /needed SIGKILL/);
});

test('macOS validator refuses a failed assertion and a recorded failure', () => {
  const failedCheck = cloneResult();
  failedCheck.checks[0].passed = false;
  assert.match(validateMacosResult(failedCheck, EXPECTED).join('\n'), /failed assertion/);

  const failed = cloneResult();
  failed.failure = { message: 'bundle missing' };
  assert.match(validateMacosResult(failed, EXPECTED).join('\n'), /records a failure/);
});
