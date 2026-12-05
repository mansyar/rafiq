/** Self-tests for the Linux entry's pure helpers and its own result validator. */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {
  CHECK_IDS,
  dataDirForRun,
  hasAyahBookmark,
  isFreshDataDir,
  resolveDriverPath,
  resolveDriverPort,
  requireDisplay,
  splitPrayerRowText,
  statusFromGridLabel,
  validateLinuxResult,
} from '../native-smoke-linux.mjs';
import { stopApp } from './process.mjs';

const expected = {
  checkIds: CHECK_IDS,
  seedSchemaVersion: 2,
  migratedSchemaVersion: 4,
  quranTables: ['quran_bookmarks', 'quran_surah_notes', 'quran_progress'],
  requiredPrayers: ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'],
  baseline: { logDate: '2026-07-01', prayer: 'fajr' },
  bookmark: { surahId: 2, ayahNumber: 255 },
  bookmarkLabel: 'Remove bookmark for ayah 255',
};

function validResult() {
  const prayerRows = expected.requiredPrayers.map((name) => ({ name, time: '5:12 AM' }));
  const db = {
    schemaVersion: 4,
    tables: ['recitation', ...expected.quranTables],
    rows: [{ log_date: '2026-12-04', prayer: 'fajr', status: 'qada' }],
    bookmarks: [{ surah_id: 2, ayah_number: 255, note: null }],
  };
  return {
    ok: true,
    platform: 'linux',
    failure: null,
    seed: {
      schemaVersion: 2,
      baselineRow: { ...expected.baseline },
      settings: {
        onboarding_complete: 'true',
        location: { city_id: 'melbourne-au-119' },
      },
    },
    checks: expected.checkIds.map((id) => ({ id, name: id, passed: true, detail: null })),
    firstRun: {
      ui: { prayerRows },
      fajr: { logDate: '2026-12-04', gridLabel: 'Fajr — Qada (4 Dec)' },
      bookmark: { label: expected.bookmarkLabel },
      db: structuredClone(db),
    },
    restart: {
      ui: {
        prayerRows,
        gridLabel: 'Fajr — Qada (4 Dec)',
        bookmarkLabel: expected.bookmarkLabel,
        bookmarkPressed: 'true',
      },
      db: structuredClone(db),
    },
  };
}

test('dataDirForRun is unique per stamp and reusable for the same run', () => {
  const first = dataDirForRun('/tmp/rafiq-smoke', '2026-12-05T00-00-00Z');
  const second = dataDirForRun('/tmp/rafiq-smoke', '2026-12-05T01-00-00Z');
  assert.equal(first, path.join('/tmp/rafiq-smoke', 'app-data-2026-12-05T00-00-00Z'));
  assert.notEqual(first, second);
  assert.equal(dataDirForRun('/tmp/rafiq-smoke', '2026-12-05T00-00-00Z'), first);
});

test('isFreshDataDir rejects a directory that already has rafiq.db (AC-10)', () => {
  assert.equal(isFreshDataDir('/tmp/fresh', () => false), true);
  assert.equal(isFreshDataDir('/tmp/reused', () => true), false);
});

test('resolveDriverPath honours TAURI_DRIVER_PATH and defaults to cargo bin', () => {
  assert.equal(resolveDriverPath({ TAURI_DRIVER_PATH: '/opt/bin/tauri-driver' }), '/opt/bin/tauri-driver');
  const fallback = resolveDriverPath({});
  assert.ok(fallback.endsWith(path.join('.cargo', 'bin', 'tauri-driver')), fallback);
});

test('resolveDriverPort honours a valid override and rejects out-of-range values', () => {
  assert.equal(resolveDriverPort({}, 45001), 45001);
  assert.equal(resolveDriverPort({ TAURI_DRIVER_PORT: '' }, 45001), 45001);
  assert.equal(resolveDriverPort({ TAURI_DRIVER_PORT: '4444' }, 45001), 4444);
  assert.throws(() => resolveDriverPort({ TAURI_DRIVER_PORT: '80' }, 45001), /TAURI_DRIVER_PORT/);
  assert.throws(() => resolveDriverPort({ TAURI_DRIVER_PORT: 'abc' }, 45001), /TAURI_DRIVER_PORT/);
});

test('requireDisplay accepts X11 or Wayland and explains the xvfb-run fix otherwise (F5)', () => {
  assert.doesNotThrow(() => requireDisplay({ DISPLAY: ':99' }));
  assert.doesNotThrow(() => requireDisplay({ WAYLAND_DISPLAY: 'wayland-0' }));
  assert.throws(() => requireDisplay({}), /xvfb-run/);
});

test('statusFromGridLabel parses both dash variants and multi-word statuses', () => {
  assert.deepEqual(statusFromGridLabel('Fajr — Missed (4 Dec)'), {
    prayer: 'Fajr',
    status: 'Missed',
    day: '4 Dec',
  });
  assert.deepEqual(statusFromGridLabel('Fajr - On time (4 Dec)'), {
    prayer: 'Fajr',
    status: 'On time',
    day: '4 Dec',
  });
  assert.deepEqual(statusFromGridLabel('Fajr – Qada (4 Dec)'), {
    prayer: 'Fajr',
    status: 'Qada',
    day: '4 Dec',
  });
  assert.equal(statusFromGridLabel('Bookmark ayah 255'), null);
  assert.equal(statusFromGridLabel(null), null);
});

test('hasAyahBookmark matches by surah and ayah regardless of note', () => {
  assert.equal(hasAyahBookmark(null, expected.bookmark), false);
  assert.equal(hasAyahBookmark([{ surah_id: 2, ayah_number: 1 }], expected.bookmark), false);
  assert.equal(
    hasAyahBookmark([{ surah_id: 2, ayah_number: 255, note: null }], expected.bookmark),
    true,
  );
});

test('validateLinuxResult accepts a complete passing result', () => {
  assert.deepEqual(validateLinuxResult(validResult(), expected), []);
});

test('validateLinuxResult reports every distinct missing or failed claim', () => {
  const result = validResult();
  result.checks = result.checks.filter((entry) => entry.id !== 'restart-bookmark-db');
  result.failure = { step: 'validate', message: 'late failure' };
  result.firstRun.db.schemaVersion = 2;
  result.restart.ui.prayerRows = result.restart.ui.prayerRows.filter((row) => row.name !== 'Isha');
  result.restart.ui.bookmarkLabel = 'Bookmark ayah 255';
  result.restart.ui.gridLabel = 'Fajr — Missed (4 Dec)';
  result.restart.db.bookmarks = [];
  const problems = validateLinuxResult(result, expected);
  assert.ok(problems.some((problem) => problem.includes('restart-bookmark-db')));
  assert.ok(problems.some((problem) => problem.includes('run failed')));
  assert.ok(problems.some((problem) => problem.includes('firstRun database schema version')));
  assert.ok(problems.some((problem) => problem.includes('restart Today UI is missing the Isha')));
  assert.ok(problems.some((problem) => problem.includes('restart bookmark control')));
  assert.ok(problems.some((problem) => problem.includes('restart Fajr grid status')));
  assert.ok(problems.some((problem) => problem.includes('bookmark is missing from the database after restart')));
});

test('validateLinuxResult rejects a missing smoke log row', () => {
  const result = validResult();
  result.firstRun.fajr.logDate = 'not-a-date';
  const problems = validateLinuxResult(result, expected);
  assert.ok(problems.some((problem) => problem.includes('logged fajr date is invalid')));
  assert.ok(problems.some((problem) => problem.includes('first-run database')));
});

test('validateLinuxResult requires platform and the seed preconditions', () => {
  const result = validResult();
  result.platform = 'win32';
  result.seed.settings.location.city_id = 'other';
  result.seed.baselineRow.prayer = 'dhuhr';
  const problems = validateLinuxResult(result, expected);
  assert.ok(problems.some((problem) => problem.includes('result.platform')));
  assert.ok(problems.some((problem) => problem.includes('seed settings')));
  assert.ok(problems.some((problem) => problem.includes('seed baseline')));
});

test('validateLinuxResult does not require the flag the caller sets after validation', () => {
  // `main()` sets result.ok only once this function returns no problems, so a validator that
  // demanded ok === true rejected every successful run.
  const result = validResult();
  result.ok = undefined;
  assert.deepEqual(validateLinuxResult(result, expected), []);
});

function fakeChild(pid) {
  const child = {
    pid,
    exitCode: null,
    signalCode: null,
    signals: [],
    exitHandler: null,
    kill(signal) {
      child.signals.push(signal);
      if (signal === 'SIGTERM') setImmediate(() => child.exitHandler?.(null, 'SIGTERM'));
      return true;
    },
    once(event, handler) {
      if (event === 'exit') child.exitHandler = handler;
    },
    off() {},
  };
  return child;
}

test('stopApp signals the whole driver process group so the app cannot outlive it', async () => {
  // tauri-driver owns the app process, and the app keeps the X display open. Killing
  // only the driver leaves the app behind and `xvfb-run` never returns, which is how
  // the first Linux CI run burned a 40-minute job budget on a 4-minute failure.
  const child = fakeChild(4242);
  const calls = [];
  const originalKill = process.kill;
  process.kill = (pid, signal) => {
    calls.push([pid, signal]);
    if (signal === 'SIGTERM') setImmediate(() => child.exitHandler?.(null, 'SIGTERM'));
  };
  try {
    const outcome = await stopApp(child, () => {}, {
      platform: 'linux',
      group: true,
      termTimeoutMs: 1_000,
    });
    assert.deepEqual(calls, [[-4242, 'SIGTERM']], 'the group id is the negated driver pid');
    assert.equal(child.signals.length, 0, 'the driver pid alone is not signalled');
    assert.equal(outcome.stopped, true);
    assert.equal(outcome.escalated, false);
  } finally {
    process.kill = originalKill;
  }
});

test('stopApp keeps signalling the single pid when no group is requested', async () => {
  const child = fakeChild(5151);
  const outcome = await stopApp(child, () => {}, {
    platform: 'linux',
    termTimeoutMs: 1_000,
  });
  assert.deepEqual(child.signals, ['SIGTERM']);
  assert.equal(outcome.stopped, true);
});

test('splitPrayerRowText separates the name from the time the way WebKitWebDriver joins them', () => {
  // getText returns the row's inline children with no separator, so the packaged
  // Today list reads "Fajr03:59". The first CI run that reached this step failed
  // here with every row's name carrying its own time.
  assert.deepEqual(splitPrayerRowText('Fajr03:59'), { name: 'Fajr', time: '03:59' });
  assert.deepEqual(splitPrayerRowText('Fajr 03:59'), { name: 'Fajr', time: '03:59' });
  assert.deepEqual(splitPrayerRowText('  Subuh04:12 '), { name: 'Subuh', time: '04:12' });
  assert.deepEqual(splitPrayerRowText('Maghrib20:30'), { name: 'Maghrib', time: '20:30' });
  assert.deepEqual(splitPrayerRowText('Isha'), { name: 'Isha', time: '' });
  assert.deepEqual(splitPrayerRowText(''), { name: '', time: '' });
});
