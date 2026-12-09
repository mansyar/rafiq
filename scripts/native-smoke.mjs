#!/usr/bin/env node
/**
 * Windows native smoke test.
 *
 * Seeds a schema-v2 database, builds and launches the real packaged app
 * (WebView2), lets it migrate to v4, drives the Today UI and real Tauri IPC
 * through CDP, logs a prayer, writes a Quran bookmark, restarts the app, and
 * proves both writes persisted. It then exports the live database, checks the
 * envelope's counts against SQLite, wipes every user table, restores, and
 * asserts the seven table counts came back. No mocks: the packaged exe, its
 * SQLite file, and the WebView2 bridge are the ones under test.
 *
 * Usage:
 *   node --experimental-sqlite scripts/native-smoke.mjs [--skip-build]
 *     [--keep-data] [--artifacts <dir>] [--platform <host>]
 *
 * Non-Windows hosts exit 0 with "skipped (Windows only)".
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  DATABASE_FILENAME,
  localDateInZone,
  readDatabaseSnapshot,
  SEED_BASELINE,
  SEED_SCHEMA_VERSION,
  seedV2Database,
} from './seed-v2-db.mjs';
import { parseArgs, platformGate } from './native/cli.mjs';
import {
  APP_VERSION_TEXT,
  BACKUP_TABLES,
  MIGRATED_SCHEMA_VERSION,
  PRAYER_TIME_FIELDS,
  QURAN_TABLES,
  SMOKE_BOOKMARK,
  hasBookmark,
  hasPrayerRow,
  isIsoTimestamp,
  readQuranBookmarkRows,
  readTableCounts,
  validateSmokeResult,
  wipeUserTables,
} from './native/db.mjs';
import {
  copyDatabase,
  createArtifactsDir,
  writeLogFile,
  writeResultJson,
} from './native/artifacts.mjs';
import { delay, getFreePort, stopApp } from './native/process.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE_PATH = path.join(ROOT, 'src-tauri', 'target', 'release', 'rafiq.exe');
const APP_URL_PREFIX = 'http://tauri.localhost';
const PRAYER_LIST_SELECTOR = 'ul[aria-label="Prayer times"] li';
const STARTUP_TIMEOUT_MS = 120_000;
const UI_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 500;
const SEED_BACKUP_FILENAME = 'seed-v2-backup.db';
/** Export file the round trip writes into the artifacts directory. */
export const SMOKE_BACKUP_FILENAME = 'native-smoke-backup.json';

function createEmptyResult() {
  return {
    ok: false,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    durationMs: null,
    timings: { buildMs: null, launchToMigrationMs: null, totalMs: null },
    build: null,
    exe: EXE_PATH,
    artifactsDir: null,
    dataDir: null,
    seed: null,
    firstRun: null,
    restart: null,
    backup: null,
    restore: null,
    errors: { console: [], pageErrors: [] },
    cleanup: { killed: false, dataDirDeleted: false },
    startupAttempts: [],
    failure: null,
  };
}

async function waitForCdp(port, log) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.ok) {
        const version = await response.json();
        log(`CDP ready on port ${port} (${version.Browser ?? 'unknown'})`);
        return version;
      }
      lastError = new Error(`CDP endpoint returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(POLL_INTERVAL_MS);
  }
  throw new Error(
    `WebView2 CDP endpoint on port ${port} did not start within ${STARTUP_TIMEOUT_MS}ms: ${lastError}`,
  );
}

async function findAppPage(browser, log) {
  const deadline = Date.now() + UI_TIMEOUT_MS;
  while (Date.now() < deadline) {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        if (page.url().startsWith(APP_URL_PREFIX)) {
          log(`Attached to ${page.url()}`);
          return page;
        }
      }
    }
    await delay(POLL_INTERVAL_MS);
  }
  const urls = browser
    .contexts()
    .flatMap((context) => context.pages().map((page) => page.url()));
  throw new Error(`no ${APP_URL_PREFIX} page appeared within ${UI_TIMEOUT_MS}ms (saw ${urls.join(', ')})`);
}

function launchApp({ dataDir, logPath }) {
  const output = createWriteStream(logPath, { flags: 'a' });
  const child = spawn(EXE_PATH, [], {
    env: {
      ...process.env,
      TAURI_E2E_APP_DATA_DIR: dataDir,
      // Keep the WebView2 profile in the ephemeral dir: no app data in the repo.
      WEBVIEW2_USER_DATA_FOLDER: path.join(dataDir, 'webview2'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', (chunk) => output.write(chunk));
  child.stderr.on('data', (chunk) => output.write(chunk));
  child.once('exit', () => output.end());
  return child;
}

/**
 * Records console errors and uncaught page errors from a page into `errors`.
 * Exported so the attachment path can be proven without the packaged app: the
 * fake page only needs Playwright's `on` surface.
 *
 * @param {import('@playwright/test').Page} page
 * @param {{console: string[], pageErrors: string[]}} errors
 */
export function attachErrorCollectors(page, errors) {
  page.on('console', (message) => {
    if (message.type() === 'error') errors.console.push(message.text());
  });
  page.on('pageerror', (error) => errors.pageErrors.push(String(error)));
}

async function connectToApp({ port, log, errors }) {
  await waitForCdp(port, log);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  try {
    const page = await findAppPage(browser, log);
    // Attach before the load is observed: `findAppPage` returns as soon as the
    // app URL exists, and the reload below replays the initial document load
    // with these listeners active. Entries collected before the reload starts
    // are discarded afterwards so a replayed error is counted once.
    const consoleBaseline = errors.console.length;
    const pageErrorBaseline = errors.pageErrors.length;
    attachErrorCollectors(page, errors);
    await page.waitForLoadState('domcontentloaded').catch(() => {});
    const consoleBeforeReload = errors.console.length;
    const pageErrorsBeforeReload = errors.pageErrors.length;
    await page.reload({ waitUntil: 'domcontentloaded', timeout: UI_TIMEOUT_MS });
    errors.console.splice(consoleBaseline, consoleBeforeReload - consoleBaseline);
    errors.pageErrors.splice(pageErrorBaseline, pageErrorsBeforeReload - pageErrorBaseline);
    return { browser, page };
  } catch (error) {
    await browser.close().catch(() => {});
    throw error;
  }
}

/**
 * Starts the packaged app once: a free CDP port, the process, the CDP
 * connection, and the app page. On failure the spawned tree and any browser
 * are cleaned up before the error propagates so the retry starts fresh.
 */
async function launchAndConnect({ dataDir, logPath, log, label, errors, port }) {
  const child = launchApp({ dataDir, logPath });
  log(`Launched ${label} pid ${child.pid} on CDP port ${port}`);
  try {
    const connection = await connectToApp({ port, log, errors });
    return { child, browser: connection.browser, page: connection.page, port };
  } catch (error) {
    try {
      await stopApp(child, log);
    } catch (stopError) {
      log(`startup cleanup: ${stopError.message}`);
    }
    throw error;
  }
}

/**
 * Pure retry decision: one free retry; after the second
 * failure report both messages and where the retained logs live. A screenshot
 * is impossible before CDP attaches, so it is never promised here.
 */
export function startupAttemptOutcome(attempts, logPaths = []) {
  const last = attempts[attempts.length - 1];
  if (!last || last.ok) return { retry: false, message: null, error: null };

  if (attempts.length === 1) {
    return {
      retry: true,
      message: `startup attempt 1 failed: ${last.message}`,
      error: null,
    };
  }

  const detail = attempts
    .map((attempt, index) => `attempt ${index + 1}: ${attempt.message ?? 'unknown error'}`)
    .join('; ');
  const logs = logPaths.length > 0 ? ` (see ${logPaths.join(' and ')})` : '';
  return {
    retry: false,
    message: `startup failed after ${attempts.length} attempts: ${detail}${logs}`,
    error:
      `app failed to start after ${attempts.length} attempts: ${detail}${logs}. ` +
      'A screenshot is only possible after CDP attaches; WebView2/app logs were kept.',
  };
}

const STARTUP_LOGS = {
  first: ['app.log', 'app-retry.log'],
  restart: ['app-restart.log', 'app-restart-retry.log'],
  restore: ['app-restore.log', 'app-restore-retry.log'],
};

/**
 * Prepares the data directory for a retry. A failed first launch may already
 * have migrated the v2 seed to v4, so the first phase restores the post-seed
 * backup (and drops stale `-wal`/`-shm` files) and asserts schema 2 before the
 * relaunch. The restart and restore phases keep the database on disk: the
 * restart read-back verifies the first run's writes, and the restore retry must
 * still face the wiped tables so the restore itself is exercised.
 *
 * @param {{phase: 'first'|'restart'|'restore', dataDir: string, seedBackupPath: string}} options
 * @returns {{restored: boolean, schemaVersion: number}}
 */
export function prepareRetryDatabase({ phase, dataDir, seedBackupPath }) {
  const dbPath = path.join(dataDir, DATABASE_FILENAME);
  if (phase !== 'first') {
    return { restored: false, schemaVersion: readDatabaseSnapshot(dbPath).schemaVersion };
  }

  copyFileSync(seedBackupPath, dbPath);
  for (const suffix of ['-wal', '-shm']) rmSync(`${dbPath}${suffix}`, { force: true });
  const snapshot = readDatabaseSnapshot(dbPath);
  assert.equal(
    snapshot.schemaVersion,
    SEED_SCHEMA_VERSION,
    'restored retry seed must be schema version 2',
  );
  return { restored: true, schemaVersion: snapshot.schemaVersion };
}

/** Starts the app, retrying once with a separate log file. */
async function startApp({ dataDir, artifactsDir, log, phase, errors, port }) {
  const logPaths = STARTUP_LOGS[phase].map((name) => path.join(artifactsDir, name));
  const seedBackupPath = path.join(artifactsDir, SEED_BACKUP_FILENAME);
  const attempts = [];

  for (let attempt = 1; attempt <= logPaths.length; attempt += 1) {
    let seedSchema = readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME)).schemaVersion;
    if (attempt > 1) {
      const retry = prepareRetryDatabase({ phase, dataDir, seedBackupPath });
      seedSchema = retry.schemaVersion;
      log(
        retry.restored
          ? `Restored the v2 seed for ${phase} attempt ${attempt} (schema ${retry.schemaVersion})`
          : `Kept the migrated database for ${phase} attempt ${attempt} (schema ${retry.schemaVersion})`,
      );
    }

    try {
      const session = await launchAndConnect({
        dataDir,
        logPath: logPaths[attempt - 1],
        log,
        label: `${phase} app attempt ${attempt}`,
        errors,
        port,
      });
      attempts.push({ phase, attempt, ok: true, port: session.port, seedSchema });
      return { ...session, attempts };
    } catch (error) {
      attempts.push({
        phase,
        attempt,
        ok: false,
        message: String(error?.message ?? error),
        seedSchema,
      });
      const outcome = startupAttemptOutcome(attempts, logPaths);
      if (outcome.message) log(outcome.message);
      if (!outcome.retry) throw new Error(outcome.error);
    }
  }

  throw new Error(`startup failed for ${phase}`);
}

/**
 * Invokes a Tauri command on the page's real IPC bridge. The packaged app
 * exposes `__TAURI_INTERNALS__`; `__TAURI__` is used when present.
 */
async function invoke(page, command, args) {
  return page.evaluate(
    async ({ command: name, args: payload }) => {
      const tauri = window.__TAURI__;
      if (tauri?.core?.invoke) return await tauri.core.invoke(name, payload);
      const internals = window.__TAURI_INTERNALS__;
      if (internals?.invoke) return await internals.invoke(name, payload);
      throw new Error('no Tauri IPC bridge on the page');
    },
    { command, args },
  );
}

async function readTodayUi(page, log) {
  await page.waitForFunction(
    (expected) => document.querySelector('[data-testid="app-version"]')?.textContent?.trim() === expected,
    APP_VERSION_TEXT,
    { timeout: UI_TIMEOUT_MS },
  );
  const appVersionText = (
    await page.locator('[data-testid="app-version"]').textContent()
  )?.trim();

  await page.waitForFunction(
    (selector) => document.querySelectorAll(selector).length >= 5,
    PRAYER_LIST_SELECTOR,
    { timeout: UI_TIMEOUT_MS },
  );
  const prayerRows = await page.$$eval(PRAYER_LIST_SELECTOR, (items) =>
    items.map((item) => ({
      name: item.querySelector('span')?.textContent?.trim() ?? '',
      time: item.querySelector('time')?.textContent?.trim() ?? '',
      dateTime: item.querySelector('time')?.getAttribute('datetime') ?? '',
    })),
  );

  const bodyText = await page.evaluate(() => document.body.innerText);
  const timezoneLabel =
    bodyText
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.includes('Australia/Melbourne')) ?? '';
  const dateLines = bodyText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /\d{4}|\d{1,2}:\d{2}/.test(line))
    .slice(0, 5);

  log(
    `Today UI: ${appVersionText ?? '(no version)'}; prayers ${prayerRows
      .map((row) => `${row.name} ${row.time}`)
      .join(', ')}`,
  );
  return { appVersionText, prayerRows, timezoneLabel, dateLines };
}

/**
 * Writes a build-time config whose window passes `--remote-debugging-port`
 * through WebView2's API. The env var is ignored by current WebView2 builds
 * (and on elevated hosts), so the test port must be an explicit browser arg.
 * The base window array is copied in full because Tauri merges arrays by
 * replacement, not element-wise.
 */
function writeSmokeConfig(port, artifactsDir) {
  const basePath = path.join(ROOT, 'src-tauri', 'tauri.conf.json');
  const base = JSON.parse(readFileSync(basePath, 'utf8'));
  const windows = base.app.windows.map((window) => ({
    ...window,
    additionalBrowserArgs: `${window.additionalBrowserArgs ?? ''} --remote-debugging-port=${port}`.trim(),
  }));
  const configPath = path.join(artifactsDir, 'tauri-native-smoke.json');
  writeFileSync(
    configPath,
    `${JSON.stringify(
      {
        app: { windows },
        bundle: { createUpdaterArtifacts: false },
      },
      null,
      2,
    )}\n`,
  );
  return configPath;
}

function runBuild(log, configPath) {
  const command = `pnpm tauri build --config "${configPath}" --no-bundle`;
  log(`Building packaged app (${command})`);
  const startedAt = Date.now();
  const build = spawnSync(command, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
  });
  if (build.status !== 0) {
    throw new Error(`tauri build failed with exit code ${build.status}`);
  }
  const buildMs = Date.now() - startedAt;
  log(`Build finished in ${buildMs}ms`);
  return buildMs;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const gate = platformGate('win32', process.platform);
  if (gate.skip) {
    console.log(gate.message);
    return;
  }

  const result = createEmptyResult();
  const startedAt = Date.now();
  const { dir: artifactsDir } = createArtifactsDir({
    root: ROOT,
    baseDir: options.artifacts,
    prefix: 'native-smoke',
  });
  result.artifactsDir = artifactsDir;
  const logLines = [];
  const log = (message) => {
    const line = `[${new Date().toISOString()}] ${message}`;
    logLines.push(line);
    console.log(line);
  };

  let dataDir = null;
  let child = null;
  let browser = null;

  try {
    const port = await getFreePort();
    const smokeConfig = writeSmokeConfig(port, artifactsDir);
    result.build = {
      skipped: options.skipBuild,
      configPath: smokeConfig,
      command: `pnpm tauri build --config "${smokeConfig}" --no-bundle`,
      profileEnv: {
        optLevel: process.env.CARGO_PROFILE_RELEASE_OPT_LEVEL ?? null,
        codegenUnits: process.env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS ?? null,
        lto: process.env.CARGO_PROFILE_RELEASE_LTO ?? null,
        splitDebugInfo: process.env.CARGO_PROFILE_RELEASE_SPLIT_DEBUGINFO ?? null,
        debug: process.env.CARGO_PROFILE_RELEASE_DEBUG ?? null,
        rustcWrapper: process.env.RUSTC_WRAPPER ?? null,
      },
    };
    if (options.skipBuild) {
      log('Skipping build (--skip-build); the existing exe must have been built with the same CDP port');
    } else {
      result.timings.buildMs = runBuild(log, smokeConfig);
    }
    assert.ok(existsSync(EXE_PATH), `packaged exe not found at ${EXE_PATH}`);
    log(`Using packaged exe ${EXE_PATH}`);

    dataDir = mkdtempSync(path.join(os.tmpdir(), 'rafiq-native-smoke-'));
    result.dataDir = dataDir;
    log(`Temp app-data dir ${dataDir}`);

    const seed = seedV2Database(dataDir);
    const seedSnapshot = readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME));
    result.seed = {
      schemaVersion: seedSnapshot.schemaVersion,
      tables: seedSnapshot.tables,
      baselineRow: { logDate: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
      rows: seedSnapshot.rows,
    };
    assert.equal(seedSnapshot.schemaVersion, 2, 'seed must start at schema version 2');
    for (const table of ['meta', 'settings', 'prayer_log']) {
      assert.ok(seedSnapshot.tables.includes(table), `seed is missing table ${table}`);
    }
    assert.ok(!seedSnapshot.tables.includes('recitation'), 'v2 seed must not have recitation');
    assert.equal(seedSnapshot.rows.length, 1, 'seed must contain exactly one baseline row');
    assert.equal(seedSnapshot.rows[0].log_date, SEED_BASELINE.logDate);
    assert.equal(seedSnapshot.rows[0].prayer, SEED_BASELINE.prayer);
    assert.equal(seed.dbPath, path.join(dataDir, DATABASE_FILENAME));
    const seedBackupPath = copyDatabase(seed.dbPath, artifactsDir, SEED_BACKUP_FILENAME);
    result.seed.backupPath = seedBackupPath;
    log(`Seeded v2 database: ${seedSnapshot.tables.join(', ')}`);
    log(`Backed up the v2 seed to ${seedBackupPath}`);

    // ---- First run: migrate, render, IPC, write ----
    const firstLaunchAt = Date.now();
    const firstApp = await startApp({
      dataDir,
      artifactsDir,
      log,
      phase: 'first',
      errors: result.errors,
      port,
    });
    result.startupAttempts.push(...firstApp.attempts);
    child = firstApp.child;
    browser = firstApp.browser;
    const page = firstApp.page;

    const ui = await readTodayUi(page, log);
    await page.screenshot({ path: path.join(artifactsDir, 'today.png'), fullPage: true });
    log('Saved today.png');

    const location = await invoke(page, 'get_resolved_location');
    assert.equal(location?.city?.name, 'Melbourne', 'get_resolved_location must resolve Melbourne');
    assert.equal(location?.timezone, 'Australia/Melbourne', 'resolved timezone must be Melbourne');
    const localDate = localDateInZone(new Date(), location.timezone);
    log(`Location-local date ${localDate}`);

    const dbStatus = await invoke(page, 'db_status');
    assert.equal(
      dbStatus?.version,
      MIGRATED_SCHEMA_VERSION,
      `db_status must report schema version ${MIGRATED_SCHEMA_VERSION} after migration`,
    );
    result.timings.launchToMigrationMs = Date.now() - firstLaunchAt;

    const prayerTimes = await invoke(page, 'get_prayer_times', {
      date: localDate,
      coordinates: { latitude: location.latitude, longitude: location.longitude },
    });
    for (const field of PRAYER_TIME_FIELDS) {
      assert.ok(isIsoTimestamp(prayerTimes?.[field]), `get_prayer_times.${field} must be an ISO timestamp`);
    }

    const loggedAt = new Date().toISOString();
    const loggedEntry = await invoke(page, 'log_prayer', {
      prayer: 'fajr',
      logDate: localDate,
      loggedAt,
    });
    assert.equal(loggedEntry?.log_date, localDate, 'log_prayer must return the location-local date');
    assert.equal(loggedEntry?.prayer, 'fajr');
    log(`log_prayer persisted ${loggedEntry.log_date} ${loggedEntry.prayer} (${loggedEntry.status})`);

    const prayerLog = await invoke(page, 'get_prayer_log', {
      from: SEED_BASELINE.logDate,
      to: localDate,
    });
    assert.ok(
      hasPrayerRow(prayerLog, SEED_BASELINE.logDate, SEED_BASELINE.prayer),
      'get_prayer_log must still return the seeded baseline row',
    );
    assert.ok(
      hasPrayerRow(prayerLog, localDate, 'fajr'),
      'get_prayer_log must return the newly logged entry',
    );

    // Quran bookmark write/read through the same real IPC bridge.
    const bookmarkArgs = { surahId: SMOKE_BOOKMARK.surahId };
    const bookmarkInitial = await invoke(page, 'get_quran_bookmarks_for_surah', bookmarkArgs);
    assert.deepEqual(
      bookmarkInitial,
      [],
      'the migrated legacy database must start with no Quran bookmarks',
    );
    const bookmarkAdded = await invoke(page, 'add_quran_bookmark', {
      ...bookmarkArgs,
      ayahNumber: SMOKE_BOOKMARK.ayahNumber,
      note: SMOKE_BOOKMARK.note,
    });
    assert.equal(bookmarkAdded?.surah_id, SMOKE_BOOKMARK.surahId);
    assert.equal(bookmarkAdded?.ayah_number, SMOKE_BOOKMARK.ayahNumber);
    assert.equal(bookmarkAdded?.note, SMOKE_BOOKMARK.note);
    const bookmarkFetched = await invoke(page, 'get_quran_bookmarks_for_surah', bookmarkArgs);
    assert.ok(
      hasBookmark(bookmarkFetched, SMOKE_BOOKMARK),
      'get_quran_bookmarks_for_surah must return the new bookmark',
    );
    log(
      `add_quran_bookmark persisted surah ${SMOKE_BOOKMARK.surahId} ayah ${SMOKE_BOOKMARK.ayahNumber}`,
    );

    result.firstRun = {
      ui,
      ipc: {
        location,
        localDate,
        dbStatus,
        prayerTimes,
        loggedEntry,
        prayerLog,
        quran: { initial: bookmarkInitial, added: bookmarkAdded, fetched: bookmarkFetched },
      },
      db: null,
    };

    await stopApp(child, log);
    result.cleanup.killed = true;
    await browser.close().catch(() => {});
    browser = null;

    const migrated = readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME));
    migrated.quranBookmarks = readQuranBookmarkRows(path.join(dataDir, DATABASE_FILENAME));
    result.firstRun.db = migrated;
    assert.equal(
      migrated.schemaVersion,
      MIGRATED_SCHEMA_VERSION,
      `migration must bring the database to version ${MIGRATED_SCHEMA_VERSION}`,
    );
    assert.ok(migrated.tables.includes('recitation'), 'migration must create the recitation table');
    for (const table of QURAN_TABLES) {
      assert.ok(migrated.tables.includes(table), `migration must create the ${table} table`);
    }
    assert.ok(
      hasPrayerRow(migrated.rows, SEED_BASELINE.logDate, SEED_BASELINE.prayer),
      'migration must preserve the baseline row',
    );
    assert.ok(
      hasPrayerRow(migrated.rows, localDate, 'fajr'),
      'database must contain the newly logged prayer row',
    );
    assert.ok(
      hasBookmark(migrated.quranBookmarks, SMOKE_BOOKMARK),
      'database must contain the new Quran bookmark row',
    );
    log(`Direct DB read: v${migrated.schemaVersion}, ${migrated.rows.length} prayer_log rows`);

    // ---- Restart: read the entry back through real IPC ----
    const restartApp = await startApp({
      dataDir,
      artifactsDir,
      log,
      phase: 'restart',
      errors: result.errors,
      port,
    });
    result.startupAttempts.push(...restartApp.attempts);
    child = restartApp.child;
    browser = restartApp.browser;
    const restartPage = restartApp.page;

    await readTodayUi(restartPage, log);
    await restartPage.screenshot({
      path: path.join(artifactsDir, 'restart-today.png'),
      fullPage: true,
    });
    const restartDbStatus = await invoke(restartPage, 'db_status');
    assert.equal(
      restartDbStatus?.version,
      MIGRATED_SCHEMA_VERSION,
      `schema version must remain ${MIGRATED_SCHEMA_VERSION} after restart`,
    );
    const restartPrayerLog = await invoke(restartPage, 'get_prayer_log', {
      from: SEED_BASELINE.logDate,
      to: localDate,
    });
    assert.ok(
      hasPrayerRow(restartPrayerLog, localDate, 'fajr'),
      'the logged entry must survive the app restart',
    );
    const restartBookmarks = await invoke(restartPage, 'get_quran_bookmarks_for_surah', {
      surahId: SMOKE_BOOKMARK.surahId,
    });
    assert.ok(
      hasBookmark(restartBookmarks, SMOKE_BOOKMARK),
      'the Quran bookmark must survive the app restart',
    );
    log('Restart read-back found the logged prayer and Quran bookmark');

    // ---- Export the real database through the app's own IPC path ----
    const backupPath = path.join(artifactsDir, SMOKE_BACKUP_FILENAME);
    await invoke(restartPage, 'export_backup', { path: backupPath });
    assert.ok(existsSync(backupPath), 'export_backup must write the backup file');
    const envelope = JSON.parse(readFileSync(backupPath, 'utf8'));
    assert.equal(envelope.format, 'rafiq.backup', 'backup format is not rafiq.backup');
    assert.equal(envelope.format_version, 1, 'backup format version is not 1');
    assert.equal(
      envelope.schema_version,
      MIGRATED_SCHEMA_VERSION,
      `backup schema_version is ${envelope.schema_version}, expected ${MIGRATED_SCHEMA_VERSION}`,
    );
    for (const table of BACKUP_TABLES) {
      assert.ok(
        Array.isArray(envelope.data?.[table]),
        `backup payload is missing the ${table} table`,
      );
      assert.equal(
        envelope.data[table].length,
        envelope.counts?.[table],
        `${table} payload length must match its declared count`,
      );
    }
    result.backup = {
      path: backupPath,
      format: envelope.format,
      formatVersion: envelope.format_version,
      schemaVersion: envelope.schema_version,
      exportedAt: envelope.exported_at,
      counts: envelope.counts,
    };
    log(`export_backup wrote ${backupPath} (${JSON.stringify(envelope.counts)})`);

    await stopApp(child, log);
    await browser.close().catch(() => {});
    browser = null;

    const restarted = readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME));
    restarted.quranBookmarks = readQuranBookmarkRows(path.join(dataDir, DATABASE_FILENAME));
    result.restart = {
      ipc: {
        dbStatus: restartDbStatus,
        prayerLog: restartPrayerLog,
        quranBookmarks: restartBookmarks,
      },
      db: restarted,
    };

    // AC-1: the envelope's declared counts equal the live file on disk.
    const dbPath = path.join(dataDir, DATABASE_FILENAME);
    const liveCounts = readTableCounts(dbPath);
    assert.deepEqual(
      envelope.counts,
      liveCounts,
      'backup counts must match the live database',
    );
    log(`Backup counts match the live database (${JSON.stringify(liveCounts)})`);

    // ---- Wipe every user table, then restore over the empty database ----
    wipeUserTables(dbPath);
    const wipedCounts = readTableCounts(dbPath);
    for (const table of BACKUP_TABLES.filter((name) => name !== 'meta')) {
      assert.equal(wipedCounts[table], 0, `${table} must be empty after the wipe`);
    }
    result.backup.wipedCounts = wipedCounts;
    log(`Wiped the database (${JSON.stringify(wipedCounts)})`);

    const restoreApp = await startApp({
      dataDir,
      artifactsDir,
      log,
      phase: 'restore',
      errors: result.errors,
      port,
    });
    result.startupAttempts.push(...restoreApp.attempts);
    child = restoreApp.child;
    browser = restoreApp.browser;
    const restorePage = restoreApp.page;

    const restoredSummary = await invoke(restorePage, 'restore_backup', { path: backupPath });
    assert.equal(
      restoredSummary?.source_schema_version,
      MIGRATED_SCHEMA_VERSION,
      `restore reported source schema ${restoredSummary?.source_schema_version}`,
    );
    assert.deepEqual(
      restoredSummary?.counts,
      envelope.counts,
      'restore summary must report the backup counts',
    );
    const restoredPrayerLog = await invoke(restorePage, 'get_prayer_log', {
      from: SEED_BASELINE.logDate,
      to: localDate,
    });
    assert.ok(
      hasPrayerRow(restoredPrayerLog, SEED_BASELINE.logDate, SEED_BASELINE.prayer),
      'restore must bring the seeded baseline row back',
    );
    assert.ok(
      hasPrayerRow(restoredPrayerLog, localDate, 'fajr'),
      'restore must bring the logged prayer row back',
    );
    const restoredBookmarks = await invoke(restorePage, 'get_quran_bookmarks_for_surah', {
      surahId: SMOKE_BOOKMARK.surahId,
    });
    assert.ok(
      hasBookmark(restoredBookmarks, SMOKE_BOOKMARK),
      'restore must bring the Quran bookmark back',
    );
    log('restore_backup read-back found the wiped prayer and bookmark rows');

    await stopApp(child, log);
    await browser.close().catch(() => {});
    child = null;
    browser = null;

    const restoredCounts = readTableCounts(dbPath);
    assert.deepEqual(
      restoredCounts,
      envelope.counts,
      'restored database counts must match the backup',
    );
    result.restore = {
      ipc: {
        summary: restoredSummary,
        prayerLog: restoredPrayerLog,
        quranBookmarks: restoredBookmarks,
      },
      counts: restoredCounts,
    };
    log(`restore_backup reproduced all seven tables (${JSON.stringify(restoredCounts)})`);

    const problems = validateSmokeResult(result);
    if (problems.length > 0) {
      throw new Error(`smoke result failed validation:\n- ${problems.join('\n- ')}`);
    }
    result.timings.totalMs = Date.now() - startedAt;
    log(
      `Timings build_ms=${result.timings.buildMs ?? 'null'} launch_to_migration_ms=${result.timings.launchToMigrationMs ?? 'null'} total_ms=${result.timings.totalMs}`,
    );
    log('All native smoke assertions passed');
  } catch (error) {
    result.failure = { message: String(error?.message ?? error), stack: String(error?.stack ?? '') };
    log(`FAILED: ${result.failure.message}`);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (child) {
      try {
        await stopApp(child, log);
        result.cleanup.killed = true;
      } catch (error) {
        log(`cleanup: ${error.message}`);
      }
    }
    if (dataDir) {
      if (options.keepData) {
        log(`Keeping temp app-data dir ${dataDir} (--keep-data)`);
      } else {
        // WebView2 can hold profile handles for a moment after the process tree
        // is killed, so retry before giving up on cleanup.
        for (let attempt = 0; attempt < 10 && existsSync(dataDir); attempt += 1) {
          if (attempt > 0) await delay(500);
          try {
            rmSync(dataDir, { recursive: true, force: true });
          } catch (error) {
            if (attempt === 9) log(`cleanup: could not delete ${dataDir}: ${error.message}`);
          }
        }
        result.cleanup.dataDirDeleted = !existsSync(dataDir);
        log(`Deleted temp app-data dir (deleted=${result.cleanup.dataDirDeleted})`);
      }
    }
    result.ok = result.failure === null && process.exitCode !== 1;
    result.finishedAt = new Date().toISOString();
    result.durationMs = Date.now() - startedAt;
    if (result.timings.totalMs === null) result.timings.totalMs = result.durationMs;
    writeResultJson(artifactsDir, result);
    writeLogFile(artifactsDir, logLines);
    console.log(`Artifacts: ${artifactsDir}`);
  }
}

// Additive exports for the installed-package smoke harness. These are pure
// building blocks; this module's CLI and runtime behaviour are unchanged.
export {
  connectToApp,
  findAppPage,
  invoke,
  readTodayUi,
  waitForCdp,
  writeSmokeConfig,
};

const invokedAsScript =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedAsScript) {
  await main();
}
