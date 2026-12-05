#!/usr/bin/env node
/**
 * Linux native smoke test.
 *
 * On a Linux host this builds the packaged binary, seeds a schema-v2 database
 * in a fresh temp directory, starts it under Xvfb, drives the real UI through
 * tauri-driver + WebKitWebDriver, logs one prayer, bookmarks ayah 2:255,
 * restarts against the same data directory, and proves both writes are still
 * present in the UI and in SQLite. No mocks are involved.
 *
 * Usage:
 *   node scripts/native-smoke-linux.mjs [--skip-build]
 *     [--keep-data] [--artifacts <dir>] [--platform <host>]
 *
 * Non-Linux hosts exit 0 with "skipped (Linux only)". The gate runs before any
 * dynamic import so this entry works with plain `node` (no --experimental-sqlite):
 * db.mjs and seed-v2-db.mjs import node:sqlite at module scope.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, platformGate } from './native/cli.mjs';
import { delay, getFreePort, stopApp } from './native/process.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BINARY_PATH = path.join(ROOT, 'src-tauri', 'target', 'release', 'rafiq');
const UI_TIMEOUT_MS = 60_000;
const DRIVER_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 500;
const TODAY_PRAYERS_SELECTOR =
  'section[aria-labelledby="page-today"] [aria-label="Prayer times"] li';
const BOOKMARK_SELECTOR =
  '[data-ayah="255"] [data-testid="ayah-bookmark-controls-255"] button[aria-pressed]';

export const CHECK_IDS = [
  'seed-schema-v2',
  'seed-baseline',
  'seed-settings',
  'migration-schema-v4',
  'migration-quran-tables',
  'today-prayer-times',
  'fajr-logged-ui',
  'fajr-logged-db',
  'bookmark-written-ui',
  'bookmark-written-db',
  'restart-today-prayer-times',
  'restart-prayer-ui',
  'restart-bookmark-ui',
  'restart-prayer-db',
  'restart-bookmark-db',
];

/** A run gets its own directory; a restart of that run reuses it. */
export function dataDirForRun(tempRoot, stamp) {
  return path.join(tempRoot, `app-data-${stamp}`);
}

/** @param {(filePath: string) => boolean} exists injectable for self-tests */
export function isFreshDataDir(dir, exists = existsSync) {
  return !exists(path.join(dir, 'rafiq.db'));
}

export function resolveDriverPath(env = process.env) {
  return env.TAURI_DRIVER_PATH || path.join(os.homedir(), '.cargo', 'bin', 'tauri-driver');
}

export function resolveDriverPort(env, freePort) {
  const raw = env.TAURI_DRIVER_PORT;
  if (raw === undefined || raw === '') return freePort;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`invalid TAURI_DRIVER_PORT: ${raw}`);
  }
  return port;
}

/**
 * Requires an X display instead of spawning one per command: CI wraps the whole
 * `pnpm native:smoke:linux` step in `xvfb-run`, so every child inherits DISPLAY
 * and teardown can signal the real tauri-driver pid rather than a wrapper shell.
 */
export function requireDisplay(env = process.env) {
  if (env.DISPLAY || env.WAYLAND_DISPLAY) return;
  throw new Error(
    'no X display: run this entry under `xvfb-run -a` (CI does), e.g. `xvfb-run -a pnpm native:smoke:linux`',
  );
}

/**
 * Splits a prayer row's text into its name and time.
 *
 * WebDriver's `getText` joins the row's inline children without adding a space,
 * so the packaged UI reports `Fajr03:59`. The time is the first run of digits, so
 * splitting there keeps `Fajr 03:59`, `Fajr03:59` and a bare `Fajr` all correct.
 */
export function splitPrayerRowText(text) {
  const trimmed = String(text ?? '').trim();
  const match = trimmed.match(/^(.+?)\s*(\d{1,2}[:.]\d{2}.*)$/);
  if (!match) return { name: trimmed, time: '' };
  return { name: match[1].trim(), time: match[2].trim() };
}

/** Parses `Fajr — Missed (4 Dec)` (both hyphen and em dash are accepted). */
export function statusFromGridLabel(label) {
  const match = /^(\S+)\s+[—–-]\s+(.+?)\s+\(([^)]+)\)$/.exec(label ?? '');
  if (!match) return null;
  return { prayer: match[1], status: match[2], day: match[3] };
}

export function hasAyahBookmark(rows, { surahId, ayahNumber }) {
  return (
    Array.isArray(rows) &&
    rows.some((row) => row?.surah_id === surahId && row?.ayah_number === ayahNumber)
  );
}

function hasPrayerRowForDate(rows, logDate, prayer) {
  return (
    Array.isArray(rows) &&
    rows.some((row) => row?.log_date === logDate && row?.prayer === prayer)
  );
}

/**
 * Linux-specific result validator. The Windows validator expects IPC payloads
 * and a note-bearing bookmark; this entry proves the same claims through UI
 * labels plus SQLite, so it deliberately uses its own shape.
 *
 * @returns {string[]} human-readable problems; empty means the run passed
 */
export function validateLinuxResult(result, expected) {
  const problems = [];
  const require = (condition, message) => {
    if (!condition) problems.push(message);
  };

  require(result?.ok === true, 'result.ok is not true');
  require(result?.platform === 'linux', `result.platform is ${result?.platform}, expected linux`);
  require(result?.failure == null, `run failed: ${result?.failure?.message ?? 'unknown'}`);

  const checks = Array.isArray(result?.checks) ? result.checks : [];
  const requiredChecks = expected.checkIds ?? CHECK_IDS;
  require(
    checks.length >= requiredChecks.length,
    `result has ${checks.length} checks, expected at least ${requiredChecks.length}`,
  );
  for (const id of requiredChecks) {
    require(
      checks.some((entry) => entry?.id === id && entry.passed === true),
      `check ${id} is missing or failed`,
    );
  }

  const seed = result?.seed ?? {};
  require(
    seed.schemaVersion === expected.seedSchemaVersion,
    `seed schema version is ${seed.schemaVersion}, expected ${expected.seedSchemaVersion}`,
  );
  require(
    seed.baselineRow?.logDate === expected.baseline.logDate &&
      seed.baselineRow?.prayer === expected.baseline.prayer,
    'seed baseline prayer_log row is missing',
  );
  require(
    seed.settings?.onboarding_complete === 'true' &&
      seed.settings?.location?.city_id === 'melbourne-au-119',
    'seed settings must skip onboarding and resolve Melbourne',
  );

  for (const [phase, ui] of [
    ['firstRun', result?.firstRun?.ui ?? {}],
    ['restart', result?.restart?.ui ?? {}],
  ]) {
    for (const prayer of expected.requiredPrayers) {
      require(
        Array.isArray(ui.prayerRows) &&
          ui.prayerRows.some((row) => row?.name === prayer && row?.time),
        `${phase} Today UI is missing the ${prayer} prayer row`,
      );
    }
  }

  const firstDb = result?.firstRun?.db ?? {};
  const restartDb = result?.restart?.db ?? {};
  for (const [phase, db] of [
    ['firstRun', firstDb],
    ['restart', restartDb],
  ]) {
    require(
      db.schemaVersion === expected.migratedSchemaVersion,
      `${phase} database schema version is ${db.schemaVersion}, expected ${expected.migratedSchemaVersion}`,
    );
    for (const table of ['recitation', ...(expected.quranTables ?? [])]) {
      require(db.tables?.includes(table), `${phase} database is missing the ${table} table`);
    }
  }

  const logDate = result?.firstRun?.fajr?.logDate;
  require(
    typeof logDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(logDate),
    `logged fajr date is invalid: ${logDate}`,
  );
  require(
    hasPrayerRowForDate(firstDb.rows, logDate, 'fajr'),
    'the logged fajr row is missing from the first-run database',
  );
  require(
    hasPrayerRowForDate(restartDb.rows, logDate, 'fajr'),
    'the logged fajr row is missing from the database after restart',
  );
  require(
    hasAyahBookmark(firstDb.bookmarks, expected.bookmark),
    'the 2:255 bookmark is missing from the first-run database',
  );
  require(
    hasAyahBookmark(restartDb.bookmarks, expected.bookmark),
    'the 2:255 bookmark is missing from the database after restart',
  );

  const firstBookmarkLabel = result?.firstRun?.bookmark?.label;
  require(
    firstBookmarkLabel === expected.bookmarkLabel,
    `first-run bookmark control is "${firstBookmarkLabel}", expected "${expected.bookmarkLabel}"`,
  );
  const restartBookmarkLabel = result?.restart?.ui?.bookmarkLabel;
  require(
    restartBookmarkLabel === expected.bookmarkLabel,
    `restart bookmark control is "${restartBookmarkLabel}", expected "${expected.bookmarkLabel}"`,
  );

  const gridLabel = result?.restart?.ui?.gridLabel;
  const gridStatus = statusFromGridLabel(gridLabel);
  require(
    gridStatus?.prayer === 'Fajr' && gridStatus.status !== 'Missed',
    `restart Fajr grid status is "${gridLabel}", expected a logged status`,
  );
  const firstGridLabel = result?.firstRun?.fajr?.gridLabel;
  const firstGridStatus = statusFromGridLabel(firstGridLabel);
  require(
    firstGridStatus?.prayer === 'Fajr' && firstGridStatus.status !== 'Missed',
    `first-run Fajr grid status is "${firstGridLabel}", expected a logged status`,
  );

  return problems;
}

function spawnWithLog({ command, args, env, logPath }) {
  const output = createWriteStream(logPath, { flags: 'a' });
  const child = spawn(command, args, {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    // Own process group so stopApp can signal the driver and everything it spawns.
    // tauri-driver launches the app, and those children keep the X display open, which
    // leaves `xvfb-run` waiting for an Xvfb it can never shut down.
    detached: true,
  });
  child.stdout.on('data', (chunk) => output.write(chunk));
  child.stderr.on('data', (chunk) => output.write(chunk));
  child.on('error', (error) => output.write(`spawn failed: ${error.message}\n`));
  child.once('exit', () => output.end());
  return child;
}

/**
 * Starts tauri-driver. The app itself is launched by the WebDriver session, not
 * here: a second launch would trip tauri-plugin-single-instance and hand the
 * automation target to the manually started process.
 */
function launchDriver({ port, dataDir, driverPath, logPath }) {
  const env = { ...process.env, TAURI_E2E_APP_DATA_DIR: dataDir };
  return spawnWithLog({ command: driverPath, args: ['--port', String(port)], env, logPath });
}

async function waitForDriver({ port, child, buildDriverUrl, log }) {
  const deadline = Date.now() + DRIVER_TIMEOUT_MS;
  let last = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`tauri-driver exited before becoming ready (code ${child.exitCode})`);
    }
    try {
      const response = await fetch(`${buildDriverUrl(port)}/status`, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) {
        log(`tauri-driver ready on port ${port}`);
        return;
      }
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = String(error?.message ?? error);
    }
    await delay(POLL_INTERVAL_MS);
  }
  throw new Error(`tauri-driver did not become ready within ${DRIVER_TIMEOUT_MS}ms: ${last}`);
}

/** Migration happens in the app process, so poll the file rather than sleeping. */
async function waitForSchema(dbPath, expectedVersion, readDatabaseSnapshot) {
  const deadline = Date.now() + UI_TIMEOUT_MS;
  let last = null;
  while (Date.now() < deadline) {
    try {
      last = readDatabaseSnapshot(dbPath).schemaVersion;
      if (last === expectedVersion) return last;
    } catch (error) {
      last = String(error?.message ?? error);
    }
    await delay(POLL_INTERVAL_MS);
  }
  throw new Error(
    `database did not migrate to v${expectedVersion} within ${UI_TIMEOUT_MS}ms (last: ${last})`,
  );
}

async function waitForElement(driver, selector, label) {
  const deadline = Date.now() + UI_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const element = await driver.findElement(selector);
    if (element) return element;
    await delay(POLL_INTERVAL_MS);
  }
  throw new Error(`${label} not found within ${UI_TIMEOUT_MS}ms (${selector})`);
}

/**
 * Polls the real DOM rather than sleeping for a fixed time. `predicate` gets
 * the aria-label, so an element re-render cannot leave us holding a stale ref.
 */
async function waitForGridCell(driver, predicate, label, requireEnabled = true) {
  const deadline = Date.now() + UI_TIMEOUT_MS;
  let last = null;
  while (Date.now() < deadline) {
    const elements = await driver.findElements('button[aria-label^="Fajr"]');
    for (const element of elements) {
      const value = await driver.getAttribute(element, 'aria-label');
      last = value;
      if (requireEnabled) {
        const disabled = await driver.getAttribute(element, 'disabled');
        const enabled = disabled === null || disabled === 'false' || disabled === '';
        if (!enabled) continue;
      }
      if (typeof value === 'string' && predicate(statusFromGridLabel(value), value)) {
        return { element, label: value };
      }
    }
    await delay(POLL_INTERVAL_MS);
  }
  throw new Error(`${label} did not appear within ${UI_TIMEOUT_MS}ms (last aria-label: ${last ?? 'none'})`);
}

async function readTodayUi(driver, log) {
  await waitForElement(
    driver,
    'section[aria-labelledby="page-today"] [aria-label="Prayer times"]',
    'Today prayer times region',
  );
  const elements = await driver.findElements(TODAY_PRAYERS_SELECTOR);
  const prayerRows = [];
  for (const element of elements) {
    const text = ((await driver.getText(element)) ?? '').trim();
    prayerRows.push(splitPrayerRowText(text));
  }
  log(`Today UI prayers: ${prayerRows.map((row) => `${row.name} ${row.time}`).join(', ')}`);
  return { prayerRows };
}

async function clickNav(driver, href, label) {
  const link = await waitForElement(driver, `nav a[href="${href}"]`, `${label} nav link`);
  await driver.click(link);
}

async function openBookmarkInReader(driver) {
  await clickNav(driver, '/quran', 'Quran');
  // Surah 2 is Al-Baqara. Its href is stable across locales, unlike its name.
  const surah = await waitForElement(driver, 'ul[aria-label="Quran"] a[href="/quran/2"]', 'Al-Baqara link');
  await driver.click(surah);
  return waitForElement(driver, BOOKMARK_SELECTOR, 'ayah 255 bookmark control');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const gate = platformGate('linux', process.platform);
  if (gate.skip) {
    console.log(gate.message);
    return;
  }

  // Everything below the gate is Linux-only. node:sqlite is never imported on
  // a non-Linux host because these modules are loaded dynamically.
  const artifactsLib = await import('./native/artifacts.mjs');
  const seedLib = await import('./seed-v2-db.mjs');
  const dbLib = await import('./native/db.mjs');
  const { createWebDriverClient, buildDriverUrl } = await import('./native/webdriver.mjs');

  const {
    createArtifactsDir,
    writeResultJson,
    writeLogFile,
    captureLogTail,
    copyDatabase,
  } = artifactsLib;
  const {
    DATABASE_FILENAME,
    readDatabaseSnapshot,
    SEED_BASELINE,
    SEED_SCHEMA_VERSION,
    SEED_SETTINGS,
    seedV2Database,
  } = seedLib;
  const {
    hasBookmark,
    hasPrayerRow,
    MIGRATED_SCHEMA_VERSION,
    QURAN_TABLES,
    readQuranBookmarkRows,
    REQUIRED_PRAYERS,
    SMOKE_BOOKMARK,
  } = dbLib;

  const bookmarkLabel = `Remove bookmark for ayah ${SMOKE_BOOKMARK.ayahNumber}`;
  // The reader's bookmark toggle stores a null note; accept an empty one too.
  const hasUiBookmark = (rows) =>
    hasBookmark(rows, { ...SMOKE_BOOKMARK, note: null }) ||
    hasBookmark(rows, { ...SMOKE_BOOKMARK, note: '' });
  const expected = {
    checkIds: CHECK_IDS,
    seedSchemaVersion: SEED_SCHEMA_VERSION,
    migratedSchemaVersion: MIGRATED_SCHEMA_VERSION,
    quranTables: QURAN_TABLES,
    requiredPrayers: REQUIRED_PRAYERS,
    baseline: SEED_BASELINE,
    bookmark: { surahId: SMOKE_BOOKMARK.surahId, ayahNumber: SMOKE_BOOKMARK.ayahNumber },
    bookmarkLabel,
  };

  const { dir: artifactsDir, stamp } = createArtifactsDir({
    root: ROOT,
    baseDir: options.artifacts,
    prefix: 'native-smoke-linux',
  });
  const result = {
    ok: false,
    platform: 'linux',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    durationMs: null,
    binary: BINARY_PATH,
    artifactsDir,
    dataDir: null,
    driver: null,
    seed: null,
    checks: [],
    firstRun: null,
    restart: null,
    failure: null,
    logTail: null,
    cleanup: {
      sessionDeleted: false,
      driverStopped: false,
      dataDirDeleted: false,
      screenshot: null,
    },
  };

  const logLines = [];
  const log = (message) => {
    const line = `[${new Date().toISOString()}] ${message}`;
    logLines.push(line);
    console.log(line);
  };
  let step = 'setup';
  let dataDir = null;
  let tempRoot = null;
  let driverProcess = null;
  let driver = null;

  const check = (id, name, condition, detail = null) => {
    step = id;
    const passed = Boolean(condition);
    result.checks.push({ id, name, passed, detail });
    log(`${passed ? 'PASS' : 'FAIL'} ${id}: ${name}${detail ? ` (${JSON.stringify(detail)})` : ''}`);
    if (!passed) throw new Error(`${id}: ${name}${detail ? ` (${JSON.stringify(detail)})` : ''}`);
  };

  try {
    requireDisplay();
    const freePort = await getFreePort();
    const port = resolveDriverPort(process.env, freePort);
    const driverPath = resolveDriverPath(process.env);
    result.driver = { port, path: driverPath };
    log(`Using tauri-driver ${driverPath} on port ${port}`);

    if (options.skipBuild) {
      log('Skipping build (--skip-build); the existing release binary must be current');
    } else {
      step = 'build';
      log('Building packaged app (pnpm tauri build --no-bundle)');
      const build = spawnSync('pnpm', ['tauri', 'build', '--no-bundle'], {
        cwd: ROOT,
        stdio: 'inherit',
      });
      if (build.status !== 0) throw new Error(`tauri build failed with exit code ${build.status}`);
      log('Build finished');
    }
    if (!existsSync(BINARY_PATH)) throw new Error(`packaged binary not found at ${BINARY_PATH}`);

    tempRoot = mkdtempSync(path.join(os.tmpdir(), 'rafiq-native-smoke-linux-'));
    dataDir = dataDirForRun(tempRoot, stamp);
    result.dataDir = dataDir;
    log(`Fresh app-data dir ${dataDir}`);
    if (!isFreshDataDir(dataDir)) throw new Error(`app-data dir is not fresh: ${dataDir}`);

    const seed = seedV2Database(dataDir);
    const seeded = readDatabaseSnapshot(seed.dbPath);
    result.seed = {
      dbPath: seed.dbPath,
      schemaVersion: seeded.schemaVersion,
      tables: seeded.tables,
      baselineRow: { logDate: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
      settings: { ...SEED_SETTINGS, location: JSON.parse(SEED_SETTINGS.prayer_location) },
    };
    copyDatabase(seed.dbPath, artifactsDir, 'seed-v2.db');
    check(
      'seed-schema-v2',
      'seed starts at schema v2',
      seeded.schemaVersion === SEED_SCHEMA_VERSION,
      { schemaVersion: seeded.schemaVersion },
    );
    check(
      'seed-baseline',
      'seed contains the baseline fajr row',
      hasPrayerRow(seeded.rows, SEED_BASELINE.logDate, SEED_BASELINE.prayer),
    );
    check(
      'seed-settings',
      'seed skips onboarding and resolves Melbourne',
      result.seed.settings.onboarding_complete === 'true' &&
        result.seed.settings.location.city_id === 'melbourne-au-119',
      result.seed.settings.location,
    );

    step = 'driver-start';
    driverProcess = launchDriver({
      port,
      dataDir,
      driverPath,
      logPath: path.join(artifactsDir, 'tauri-driver.log'),
    });
    log(`Launched tauri-driver pid ${driverProcess.pid}`);
    await waitForDriver({ port, child: driverProcess, buildDriverUrl, log });

    step = 'first-session';
    driver = createWebDriverClient({ port });
    // tauri-driver launches the packaged app itself, inheriting DISPLAY and
    // TAURI_E2E_APP_DATA_DIR from the driver process (F1).
    await driver.createSession(BINARY_PATH);
    log(`WebDriver session ${driver.sessionId}`);

    step = 'migration-schema-v4';
    const firstDbPath = path.join(dataDir, DATABASE_FILENAME);
    await waitForSchema(firstDbPath, MIGRATED_SCHEMA_VERSION, readDatabaseSnapshot);
    const firstSnapshot = readDatabaseSnapshot(firstDbPath);
    check(
      'migration-schema-v4',
      `app migrated the seed to schema v${MIGRATED_SCHEMA_VERSION}`,
      firstSnapshot.schemaVersion === MIGRATED_SCHEMA_VERSION,
      { schemaVersion: firstSnapshot.schemaVersion },
    );
    check(
      'migration-quran-tables',
      'migration created the recitation and Quran tables',
      ['recitation', ...QURAN_TABLES].every((table) => firstSnapshot.tables.includes(table)),
      firstSnapshot.tables,
    );

    step = 'today-prayer-times';
    const todayUi = await readTodayUi(driver, log);
    check(
      'today-prayer-times',
      'Today renders the five prayer times',
      REQUIRED_PRAYERS.every((prayer) =>
        todayUi.prayerRows.some((row) => row.name === prayer && row.time),
      ),
      todayUi.prayerRows,
    );

    step = 'fajr-logged-ui';
    await clickNav(driver, '/log', 'Log');
    // Pick an enabled "Missed" Fajr cell. Today's own button is disabled until
    // the Fajr window has passed, so a past day keeps this deterministic.
    const missedCell = await waitForGridCell(
      driver,
      (status) => status?.prayer === 'Fajr' && status.status === 'Missed',
      'an enabled missed Fajr grid cell',
    );
    log(`Clicking Fajr grid cell: ${missedCell.label}`);
    await driver.click(missedCell.element);
    const day = statusFromGridLabel(missedCell.label)?.day;
    const loggedCell = await waitForGridCell(
      driver,
      (status) => status?.prayer === 'Fajr' && status.day === day && status.status !== 'Missed',
      `Fajr grid cell for ${day} to show a logged status`,
      false,
    );
    check(
      'fajr-logged-ui',
      'the weekly grid shows the logged Fajr',
      statusFromGridLabel(loggedCell.label)?.status !== 'Missed',
      { before: missedCell.label, after: loggedCell.label },
    );

    step = 'bookmark-written-ui';
    const bookmarkControl = await openBookmarkInReader(driver);
    const beforeBookmark = await driver.getAttribute(bookmarkControl, 'aria-label');
    log(`Bookmark control before click: ${beforeBookmark}`);
    await driver.click(bookmarkControl);
    const deadline = Date.now() + UI_TIMEOUT_MS;
    let afterBookmark = beforeBookmark;
    while (Date.now() < deadline && afterBookmark !== bookmarkLabel) {
      const current = await driver.findElement(BOOKMARK_SELECTOR);
      afterBookmark = current ? await driver.getAttribute(current, 'aria-label') : null;
      if (afterBookmark !== bookmarkLabel) await delay(POLL_INTERVAL_MS);
    }
    check(
      'bookmark-written-ui',
      'the bookmark control reports the saved bookmark',
      afterBookmark === bookmarkLabel,
      { before: beforeBookmark, after: afterBookmark },
    );

    result.firstRun = {
      ui: { prayerRows: todayUi.prayerRows },
      fajr: { logDate: null, gridLabel: loggedCell.label },
      bookmark: { label: afterBookmark },
      db: null,
    };

    step = 'first-session-teardown';
    // deleteSession is what stops the app tauri-driver started (F1).
    await driver.deleteSession();
    driver = null;
    // Only what was actually observed: the session was deleted, so the app the
    // driver owned is gone. The process itself is never inspected directly.
    result.cleanup.sessionDeleted = true;

    step = 'db-checks';
    const afterFirst = readDatabaseSnapshot(firstDbPath);
    const fajrRow = afterFirst.rows.find(
      (row) => row.prayer === 'fajr' && row.log_date !== SEED_BASELINE.logDate,
    );
    result.firstRun.fajr.logDate = fajrRow?.log_date ?? null;
    result.firstRun.db = {
      schemaVersion: afterFirst.schemaVersion,
      tables: afterFirst.tables,
      rows: afterFirst.rows,
      bookmarks: readQuranBookmarkRows(firstDbPath),
    };
    copyDatabase(firstDbPath, artifactsDir, 'db-before.db');
    check(
      'fajr-logged-db',
      'the logged Fajr row is present in SQLite',
      hasPrayerRow(afterFirst.rows, fajrRow?.log_date, 'fajr'),
      { logDate: fajrRow?.log_date ?? null },
    );
    check(
      'bookmark-written-db',
      'the 2:255 bookmark is present in SQLite',
      hasUiBookmark(result.firstRun.db.bookmarks),
      result.firstRun.db.bookmarks,
    );

    step = 'restart-session';
    // A second session against the same app-data dir is the restart: the
    // previous deleteSession stopped the app, and createSession starts a new one.
    driver = createWebDriverClient({ port });
    await driver.createSession(BINARY_PATH);
    log(`Restarted app through WebDriver session ${driver.sessionId} on ${dataDir}`);

    const restartUi = await readTodayUi(driver, log);
    await clickNav(driver, '/log', 'Log');
    const restartCell = await waitForGridCell(
      driver,
      (status) =>
        status?.prayer === 'Fajr' &&
        status.day === day &&
        status.status !== 'Missed',
      `logged Fajr grid cell for ${day} after restart`,
      false,
    );
    const restartBookmarkControl = await openBookmarkInReader(driver);
    const restartBookmarkLabel = await driver.getAttribute(restartBookmarkControl, 'aria-label');
    const restartPressed = await driver.getAttribute(restartBookmarkControl, 'aria-pressed');

    result.restart = {
      ui: {
        prayerRows: restartUi.prayerRows,
        gridLabel: restartCell.label,
        bookmarkLabel: restartBookmarkLabel,
        bookmarkPressed: restartPressed,
      },
      db: null,
    };
    check(
      'restart-today-prayer-times',
      'Today still renders the five prayer times after restart',
      REQUIRED_PRAYERS.every((prayer) =>
        restartUi.prayerRows.some((row) => row.name === prayer && row.time),
      ),
      restartUi.prayerRows,
    );
    check(
      'restart-prayer-ui',
      'the logged Fajr is visible after restart',
      statusFromGridLabel(restartCell.label)?.status !== 'Missed',
      { gridLabel: restartCell.label },
    );
    check(
      'restart-bookmark-ui',
      'the 2:255 bookmark is visible after restart',
      restartBookmarkLabel === bookmarkLabel && restartPressed === 'true',
      { label: restartBookmarkLabel, pressed: restartPressed },
    );

    step = 'restart-session-teardown';
    await driver.deleteSession();
    driver = null;

    const afterRestart = readDatabaseSnapshot(firstDbPath);
    result.restart.db = {
      schemaVersion: afterRestart.schemaVersion,
      tables: afterRestart.tables,
      rows: afterRestart.rows,
      bookmarks: readQuranBookmarkRows(firstDbPath),
    };
    copyDatabase(firstDbPath, artifactsDir, 'db-after.db');
    check(
      'restart-prayer-db',
      'the Fajr row survives the restart in SQLite',
      hasPrayerRow(afterRestart.rows, result.firstRun.fajr.logDate, 'fajr'),
      { logDate: result.firstRun.fajr.logDate },
    );
    check(
      'restart-bookmark-db',
      'the 2:255 bookmark survives the restart in SQLite',
      hasUiBookmark(result.restart.db.bookmarks),
      result.restart.db.bookmarks,
    );

    step = 'validate';
    const problems = validateLinuxResult(result, expected);
    if (problems.length > 0) throw new Error(`result validation failed: ${problems.join('; ')}`);
    result.ok = true;
    log('Linux packaged smoke passed');
  } catch (error) {
    result.failure = {
      step,
      message: String(error?.message ?? error),
      stack: typeof error?.stack === 'string' ? error.stack : null,
    };
    log(`FAILED at ${step}: ${result.failure.message}`);
    if (driver?.sessionId) {
      try {
        const screenshot = await driver.screenshot();
        const screenshotPath = path.join(artifactsDir, 'failure.png');
        writeFileSync(screenshotPath, Buffer.from(screenshot, 'base64'));
        result.cleanup.screenshot = screenshotPath;
        log(`Saved failure screenshot ${screenshotPath}`);
      } catch (screenshotError) {
        log(`Could not capture screenshot: ${screenshotError.message}`);
      }
    } else {
      log('No WebDriver session was active, so no failure screenshot is possible');
    }
  } finally {
    if (driver?.sessionId) {
      try {
        await driver.deleteSession();
      } catch (error) {
        log(`session cleanup: ${error.message}`);
      }
    }
    if (driverProcess && driverProcess.exitCode === null && driverProcess.signalCode === null) {
      try {
        const stopped = await stopApp(driverProcess, log, { platform: 'linux', group: true });
        result.cleanup.driverStopped = stopped.stopped;
      } catch (error) {
        log(`driver cleanup: ${error.message}`);
      }
    }
    if (dataDir && !options.keepData) {
      rmSync(dataDir, { recursive: true, force: true });
      rmSync(tempRoot, { recursive: true, force: true });
      result.cleanup.dataDirDeleted = true;
      log(`Removed temp app-data dir ${dataDir}`);
    } else if (dataDir) {
      log(`Kept app-data dir ${dataDir} (--keep-data)`);
    }

    result.finishedAt = new Date().toISOString();
    result.durationMs = Date.parse(result.finishedAt) - Date.parse(result.startedAt);
    result.logTail = captureLogTail(logLines, 50);
    writeResultJson(artifactsDir, result);
    writeLogFile(artifactsDir, logLines, 'native-smoke-linux.log');
    log(`Evidence written to ${artifactsDir}`);
  }

  if (!result.ok) process.exitCode = 1;
}

const invokedAsScript = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedAsScript) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
