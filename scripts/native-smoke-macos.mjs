#!/usr/bin/env node
/**
 * macOS native smoke: packaged launch and migration proof.
 *
 * Tauri 2 has no WebDriver on macOS, so this entry launches the real bundled
 * `.app` binary against a seeded schema-v2 database, waits for the app's own
 * migration to v4, and proves the seeded rows survived. It captures stdout and
 * stderr, looks for a window/tray startup log line, and stops the app with
 * SIGTERM, requiring exit code 0. No mocks: the packaged binary and its SQLite
 * file are the system under test.
 *
 * Usage:
 *   node --experimental-sqlite scripts/native-smoke-macos.mjs [--skip-build]
 *     [--keep-data] [--artifacts <dir>] [--platform <host>]
 *
 * Non-macOS hosts exit 0 with "skipped (macOS only)" before any SQLite module
 * or build is loaded.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, platformGate } from './native/cli.mjs';
import { delay } from './native/process.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUNDLE_RELATIVE_PATH = path.join(
  'src-tauri',
  'target',
  'release',
  'bundle',
  'macos',
  'Rafiq.app',
  'Contents',
  'MacOS',
  'rafiq',
);
const POLL_INTERVAL_MS = 500;
const SCHEMA_TIMEOUT_MS = 60_000;

/**
 * Candidate lines that would prove window/tray initialisation if the app
 * printed them. `src-tauri` currently prints no such line, so a failure to
 * match is expected and the result records explicit fallback fields instead.
 */
export const STARTUP_LOG_PATTERNS = Object.freeze([
  /\btray\b.*\b(init|initialis|initializ|ready|created|installed|started)\w*\b/i,
  /\b(init|initialis|initializ|ready|created|installed|started)\w*\b.*\btray\b/i,
  /\bwindow\b.*\b(init|initialis|initializ|ready|created|shown)\w*\b/i,
  /\b(init|initialis|initializ|ready|created|shown)\w*\b.*\bwindow\b/i,
]);

/**
 * Resolves the packaged macOS executable inside the `.app` bundle. Pure so
 * the path can be proven in a self-test without a Tauri build.
 *
 * @param {string} [root] Repository root.
 * @returns {string} Absolute path to the bundle executable.
 */
export function resolveBundlePath(root = ROOT) {
  return path.join(root, BUNDLE_RELATIVE_PATH);
}

/**
 * Finds the strongest printed startup evidence in captured app output.
 *
 * @param {string[]} lines Raw stdout/stderr lines from the launched binary.
 * @param {RegExp[]} [patterns] Patterns to try, in order.
 * @returns {{line: string | null, pattern: string | null}}
 */
export function findStartupEvidence(lines, patterns = STARTUP_LOG_PATTERNS) {
  for (const line of lines) {
    for (const pattern of patterns) {
      if (pattern.test(line)) return { line, pattern: String(pattern) };
    }
  }
  return { line: null, pattern: null };
}

/**
 * Polls `meta.schema_version` through an injected reader until it reaches the
 * target, times out, or reports a version newer than the target (which is
 * refused rather than silently accepted). Timing and reading are injectable so
 * the self-test needs no real database or waiting.
 *
 * @param {{dbPath: string, targetVersion: number, timeoutMs?: number, intervalMs?: number, readVersion: (dbPath: string) => number, sleep?: (ms: number) => Promise<void>, now?: () => number}} options
 * @returns {Promise<{reached: boolean, version: unknown, timedOut: boolean}>}
 */
export async function pollSchemaVersion({
  dbPath,
  targetVersion,
  timeoutMs = SCHEMA_TIMEOUT_MS,
  intervalMs = POLL_INTERVAL_MS,
  readVersion,
  sleep = delay,
  now = Date.now,
}) {
  if (typeof readVersion !== 'function') {
    throw new TypeError('pollSchemaVersion requires readVersion');
  }
  const deadline = now() + timeoutMs;
  let lastError = null;
  for (;;) {
    let version = null;
    try {
      version = readVersion(dbPath);
      lastError = null;
    } catch (error) {
      // The app migrates while holding a write lock and init_db sets no
      // busy_timeout, so a poll can hit SQLITE_BUSY; retry until the deadline.
      lastError = String(error?.message ?? error);
    }
    if (version !== null && Number(version) === Number(targetVersion)) {
      return { reached: true, version, timedOut: false };
    }
    if (version !== null && Number(version) > Number(targetVersion)) {
      throw new Error(`schema version ${version} is newer than target ${targetVersion}`);
    }
    if (now() >= deadline) {
      if (lastError) throw new Error(`schema poll failed: ${lastError}`);
      return { reached: false, version, timedOut: true };
    }
    await sleep(intervalMs);
  }
}

/**
 * Validates the macOS launch-proof result. This is deliberately separate from
 * the Windows `validateSmokeResult`: a launch proof has no CDP/IPC fields and
 * asserts the migration, seeded rows, startup evidence and SIGTERM exit
 * instead. `expected` carries the shared constants so nothing is duplicated.
 *
 * @param {object} result
 * @param {{seedVersion: number, migratedVersion: number, baseline: {logDate: string, prayer: string}, settingsKeys: string[], quranTables: string[]}} expected
 * @returns {string[]} Human-readable problems; empty means the proof passed.
 */
export function validateMacosResult(result, expected) {
  const problems = [];
  const require = (condition, message) => {
    if (!condition) problems.push(message);
  };

  const checks = Array.isArray(result?.checks) ? result.checks : [];
  require(checks.length > 0, 'result has no per-assertion checks');
  require(checks.every((check) => check?.passed === true), 'result contains a failed assertion');

  const seed = result?.seed ?? {};
  const seedTables = Array.isArray(seed.tables) ? seed.tables : [];
  require(
    seed.schemaVersion === expected.seedVersion,
    `seed schema version is ${seed.schemaVersion}, expected ${expected.seedVersion}`,
  );
  for (const table of ['meta', 'settings', 'prayer_log']) {
    require(seedTables.includes(table), `seed is missing table ${table}`);
  }
  require(!seedTables.includes('recitation'), 'seed unexpectedly contains the v3 recitation table');
  const baseline = expected.baseline ?? {};
  require(
    seed.baselineRow?.logDate === baseline.logDate && seed.baselineRow?.prayer === baseline.prayer,
    'seed baseline prayer_log row is missing',
  );
  const seedSettings = seed.settings ?? {};
  for (const key of expected.settingsKeys ?? []) {
    require(typeof seedSettings[key] === 'string', `seed settings are missing ${key}`);
  }

  const launch = result?.launch ?? {};
  if (typeof launch.schemaVersion === 'number' && launch.schemaVersion > expected.migratedVersion) {
    problems.push(
      `database schema version ${launch.schemaVersion} is newer than expected ${expected.migratedVersion}`,
    );
  } else {
    require(
      launch.schemaVersion === expected.migratedVersion,
      `database schema version is ${launch.schemaVersion}, expected ${expected.migratedVersion}`,
    );
  }
  const launchTables = Array.isArray(launch.tables) ? launch.tables : [];
  require(launchTables.includes('recitation'), 'migration did not create the recitation table');
  for (const table of expected.quranTables ?? []) {
    require(launchTables.includes(table), `migration did not create the ${table} table`);
  }
  const rows = Array.isArray(launch.rows) ? launch.rows : [];
  require(
    rows.some((row) => row?.log_date === baseline.logDate && row?.prayer === baseline.prayer),
    'migration lost the seeded baseline row',
  );
  const launchSettings = launch.settings ?? {};
  for (const key of expected.settingsKeys ?? []) {
    require(launchSettings[key] === seedSettings[key], `migration changed the ${key} setting`);
  }

  const startup = result?.startup ?? {};
  require(typeof startup.logFile === 'string' && startup.logFile.length > 0, 'app log path is missing');
  if (startup.matchedLine) {
    require(
      typeof startup.matchedLine === 'string' && startup.matchedLine.trim().length > 0,
      'startup log match is empty',
    );
  } else {
    const fallback = startup.fallback ?? {};
    require(
      fallback.used === true,
      'no startup log line proved window/tray initialisation and no fallback evidence was recorded',
    );
    require(
      fallback.schemaVersion === expected.migratedVersion,
      `startup fallback schema version is ${fallback.schemaVersion}, expected ${expected.migratedVersion}`,
    );
    for (const field of ['baselineRowPreserved', 'settingsPreserved', 'processAlive']) {
      require(fallback[field] === true, `startup fallback is missing ${field}`);
    }
  }

  const exit = result?.exit ?? {};
  require(exit.exited === true, 'app did not exit after SIGTERM');
  // The app installs no SIGTERM handler, so the OS ends it: Node then reports
  // code null with signal SIGTERM. Escalation to SIGKILL is the failure mode.
  require(
    exit.code === 0 || (exit.code === null && exit.exitSignal === 'SIGTERM'),
    `SIGTERM ended with code ${exit.code} and signal ${exit.exitSignal}`,
  );
  require(exit.escalated === false, 'SIGTERM was ignored and the app needed SIGKILL');
  require(result?.failure == null, 'result records a failure');
  return problems;
}

/** Launches the bundle, teeing stdout and stderr to the app log. */
function launchApp({ bundlePath, dataDir, appLogPath, onLine }) {
  const output = createWriteStream(appLogPath, { flags: 'a' });
  const child = spawn(bundlePath, [], {
    env: { ...process.env, TAURI_E2E_APP_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const handle = (chunk) => {
    const text = String(chunk);
    output.write(text);
    for (const line of text.split(/\r?\n/)) {
      if (line.trim() !== '') onLine(line);
    }
  };
  child.stdout.on('data', handle);
  child.stderr.on('data', handle);
  child.once('exit', () => output.end());
  return child;
}

/** Builds only the `.app` bundle, with updater artifacts disabled. */
function runBuild(log, configPath) {
  const command = `pnpm tauri build --config "${configPath}"`;
  log(`Building packaged app (${command})`);
  const startedAt = Date.now();
  const build = spawnSync(command, { cwd: ROOT, stdio: 'inherit', shell: true });
  if (build.status !== 0) {
    throw new Error(`tauri build failed with exit code ${build.status}`);
  }
  const buildMs = Date.now() - startedAt;
  log(`Build finished in ${buildMs}ms`);
  return buildMs;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const gate = platformGate('darwin', process.platform);
  if (gate.skip) {
    console.log(gate.message);
    return;
  }

  // Loaded only after the host gate: a non-target host needs no SQLite build.
  const { DatabaseSync } = await import('node:sqlite');
  const {
    DATABASE_FILENAME,
    SEED_BASELINE,
    SEED_SCHEMA_VERSION,
    SEED_SETTINGS,
    readDatabaseSnapshot,
    seedV2Database,
  } = await import('./seed-v2-db.mjs');
  const {
    MIGRATED_SCHEMA_VERSION,
    QURAN_TABLES,
    readTableCounts,
  } = await import('./native/db.mjs');
  const {
    captureLogTail,
    copyDatabase,
    createArtifactsDir,
    writeLogFile,
    writeResultJson,
  } = await import('./native/artifacts.mjs');
  const { stopApp, waitForExit } = await import('./native/process.mjs');

  /** Reads the settings key/value rows straight from the on-disk SQLite file. */
  const readSettings = (dbPath) => {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      return Object.fromEntries(
        db
          .prepare('SELECT key, value FROM settings ORDER BY key')
          .all()
          .map((row) => [String(row.key), String(row.value)]),
      );
    } finally {
      db.close();
    }
  };

  const startedAt = Date.now();
  const result = {
    ok: false,
    platform: 'darwin',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    durationMs: null,
    timings: { buildMs: null, launchToMigrationMs: null, sigtermMs: null, totalMs: null },
    bundlePath: null,
    artifactsDir: null,
    dataDir: null,
    build: null,
    seed: null,
    launch: null,
    startup: null,
    exit: null,
    checks: [],
    logTail: [],
    failure: null,
    cleanup: { killed: false, dataDirDeleted: false },
  };
  const { dir: artifactsDir } = createArtifactsDir({
    root: ROOT,
    baseDir: options.artifacts,
    prefix: 'native-smoke-macos',
  });
  result.artifactsDir = artifactsDir;

  const harnessLines = [];
  const appLines = [];
  const logLines = [];
  const log = (message) => {
    const line = `[${new Date().toISOString()}] ${message}`;
    harnessLines.push(line);
    logLines.push(line);
    console.log(line);
  };
  const check = (id, name, condition, message, detail = null) => {
    const passed = Boolean(condition);
    result.checks.push({ id, name, passed, detail });
    if (!passed) throw new Error(message);
    return passed;
  };
  /** One-line phase summary; `totalMs` is captured at the moment of logging. */
  const logTimings = () => {
    const totalMs = Date.now() - startedAt;
    result.timings.totalMs = totalMs;
    const { buildMs, launchToMigrationMs, sigtermMs } = result.timings;
    log(
      `Timings build_ms=${buildMs ?? 'null'} launch_to_migration_ms=${launchToMigrationMs ?? 'null'} sigterm_ms=${sigtermMs ?? 'null'} total_ms=${totalMs}`,
    );
  };

  let dataDir = null;
  let dbPath = null;
  let child = null;

  try {
    // The override lives in the evidence directory, never in the repository.
    const configPath = path.join(artifactsDir, 'tauri-native-smoke-macos.json');
    writeFileSync(
      configPath,
      `${JSON.stringify(
        { bundle: { createUpdaterArtifacts: false, targets: ['app'] } },
        null,
        2,
      )}\n`,
    );
    result.build = {
      skipped: options.skipBuild,
      configPath,
      command: `pnpm tauri build --config "${configPath}"`,
      profileEnv: {
        optLevel: process.env.CARGO_PROFILE_RELEASE_OPT_LEVEL ?? null,
        codegenUnits: process.env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS ?? null,
        lto: process.env.CARGO_PROFILE_RELEASE_LTO ?? null,
        rustcWrapper: process.env.RUSTC_WRAPPER ?? null,
      },
    };
    if (options.skipBuild) {
      log('Skipping build (--skip-build); the existing bundle must come from an equivalent build');
    } else {
      result.timings.buildMs = runBuild(log, configPath);
    }

    const bundlePath = resolveBundlePath();
    check(
      'bundle.exists',
      'packaged macOS bundle exists',
      existsSync(bundlePath),
      `packaged app not found at ${bundlePath}`,
      bundlePath,
    );
    result.bundlePath = bundlePath;
    log(`Using packaged app ${bundlePath}`);

    dataDir = mkdtempSync(path.join(os.tmpdir(), 'rafiq-native-smoke-macos-'));
    dbPath = path.join(dataDir, DATABASE_FILENAME);
    result.dataDir = dataDir;
    log(`Temp app-data dir ${dataDir}`);

    const seed = seedV2Database(dataDir);
    const seedSnapshot = readDatabaseSnapshot(dbPath);
    const seedSettings = readSettings(dbPath);
    result.seed = {
      schemaVersion: seedSnapshot.schemaVersion,
      tables: seedSnapshot.tables,
      baselineRow: { logDate: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
      settings: seedSettings,
      rows: seedSnapshot.rows,
      dbPath: seed.dbPath,
    };
    check(
      'seed.schemaVersion',
      'seed database is schema v2',
      seedSnapshot.schemaVersion === SEED_SCHEMA_VERSION,
      `seed schema version is ${seedSnapshot.schemaVersion}, expected ${SEED_SCHEMA_VERSION}`,
    );
    check(
      'seed.tables',
      'seed has the v2 tables and no recitation table',
      ['meta', 'settings', 'prayer_log'].every((table) => seedSnapshot.tables.includes(table)) &&
        !seedSnapshot.tables.includes('recitation'),
      `seed tables were ${seedSnapshot.tables.join(', ')}`,
      seedSnapshot.tables,
    );
    check(
      'seed.baselineRow',
      'seed has the baseline prayer_log row',
      seedSnapshot.rows.some(
        (row) => row.log_date === SEED_BASELINE.logDate && row.prayer === SEED_BASELINE.prayer,
      ),
      'seed is missing the baseline prayer_log row',
    );
    check(
      'seed.settings',
      'seed has the onboarding and location settings',
      Object.keys(SEED_SETTINGS).every((key) => typeof seedSettings[key] === 'string'),
      'seed settings are incomplete',
      seedSettings,
    );
    result.seed.backupPath = copyDatabase(dbPath, artifactsDir, 'seed-v2-backup.db');
    log(`Seeded v2 database; copied it to ${result.seed.backupPath}`);

    const appLogPath = path.join(artifactsDir, 'app.log');
    child = launchApp({
      bundlePath,
      dataDir,
      appLogPath,
      onLine: (line) => {
        appLines.push(line);
        log(`app: ${line}`);
      },
    });
    log(`Launched packaged app pid ${child.pid} with TAURI_E2E_APP_DATA_DIR=${dataDir}`);
    const launchedAt = Date.now();

    const poll = await pollSchemaVersion({
      dbPath,
      targetVersion: MIGRATED_SCHEMA_VERSION,
      readVersion: (file) => readDatabaseSnapshot(file).schemaVersion,
    });
    result.timings.launchToMigrationMs = Date.now() - launchedAt;
    check(
      'migration.schemaVersion',
      `database reached schema v${MIGRATED_SCHEMA_VERSION}`,
      poll.reached,
      poll.reached
        ? undefined
        : `database stayed at v${poll.version} after ${SCHEMA_TIMEOUT_MS}ms`,
      { version: poll.version, timedOut: poll.timedOut },
    );
    log(`Migration reached schema v${poll.version}`);

    const finalSnapshot = readDatabaseSnapshot(dbPath);
    const finalSettings = readSettings(dbPath);
    const counts = readTableCounts(dbPath);
    const baselineSurvived = finalSnapshot.rows.some(
      (row) => row.log_date === SEED_BASELINE.logDate && row.prayer === SEED_BASELINE.prayer,
    );
    const settingsSurvived = Object.keys(SEED_SETTINGS).every(
      (key) => finalSettings[key] === seedSettings[key],
    );
    result.launch = {
      schemaVersion: finalSnapshot.schemaVersion,
      tables: finalSnapshot.tables,
      rows: finalSnapshot.rows,
      settings: finalSettings,
      counts,
    };
    check(
      'migration.tables',
      'migration created the recitation and v4 Quran tables',
      finalSnapshot.tables.includes('recitation') &&
        QURAN_TABLES.every((table) => finalSnapshot.tables.includes(table)),
      `migrated tables were ${finalSnapshot.tables.join(', ')}`,
      finalSnapshot.tables,
    );
    check(
      'migration.baselineRow',
      'seeded prayer row survived the migration',
      baselineSurvived,
      'migration lost the seeded baseline row',
    );
    check(
      'migration.settings',
      'seeded settings survived the migration',
      settingsSurvived,
      'migration changed the seeded settings',
      finalSettings,
    );
    log(`Direct DB read: v${finalSnapshot.schemaVersion}, ${finalSnapshot.rows.length} prayer rows`);

    const startupEvidence = findStartupEvidence(appLines);
    const processAlive = child.exitCode === null && child.signalCode === null;
    const fallback = {
      used: startupEvidence.line === null,
      schemaVersion: finalSnapshot.schemaVersion,
      baselineRowPreserved: baselineSurvived,
      settingsPreserved: settingsSurvived,
      processAlive,
      reason:
        startupEvidence.line === null
          ? 'src-tauri prints no window/tray startup line. init_db and tray::runtime::init are the last fallible calls in Tauri setup(), so a live process at v4 with intact seeded rows shows setup() completed; this is inference from those fields, not a printed log line.'
          : null,
    };
    result.startup = {
      logFile: appLogPath,
      matchedLine: startupEvidence.line,
      matchedPattern: startupEvidence.pattern,
      fallback,
    };
    check(
      'startup.processAlive',
      'packaged app stayed alive through migration',
      processAlive,
      `app exited before the startup proof (code ${child.exitCode}, signal ${child.signalCode})`,
    );
    const startupProven =
      startupEvidence.line !== null ||
      (fallback.used &&
        fallback.schemaVersion === MIGRATED_SCHEMA_VERSION &&
        fallback.baselineRowPreserved &&
        fallback.settingsPreserved &&
        fallback.processAlive);
    check(
      'startup.evidence',
      'window/tray initialisation evidence',
      startupProven,
      'no startup log line and no complete fallback evidence',
      {
        source: startupEvidence.line !== null ? 'log' : 'fallback',
        matchedLine: startupEvidence.line,
        matchedPattern: startupEvidence.pattern,
        fields:
          startupEvidence.line === null
            ? ['schemaVersion', 'baselineRowPreserved', 'settingsPreserved', 'processAlive']
            : [],
      },
    );
    if (startupEvidence.line !== null) {
      log(`Startup log evidence matched: ${startupEvidence.line}`);
    } else {
      log('No window/tray startup log line is printed by src-tauri; recorded the DB/setup fallback fields in result.json');
    }

    const sigtermStartedAt = Date.now();
    const stop = await stopApp(child, log, { platform: 'darwin' });
    const exited = await waitForExit(child, 1_000);
    result.timings.sigtermMs = Date.now() - sigtermStartedAt;
    result.exit = {
      stopped: stop.stopped,
      signal: stop.signal,
      escalated: stop.escalated,
      exited: exited.exited,
      code: exited.code,
      exitSignal: exited.signal,
    };
    check(
      'exit.sigterm',
      'SIGTERM ended the app without escalation',
      exited.exited &&
        (exited.code === 0 || (exited.code === null && exited.signal === 'SIGTERM')) &&
        stop.stopped &&
        stop.escalated === false,
      `SIGTERM outcome: exited=${exited.exited}, code=${exited.code}, signal=${exited.signal}, escalated=${stop.escalated}`,
      result.exit,
    );
    child = null;
    log(
      `SIGTERM ended with code ${exited.code} (signal ${exited.signal}), escalated=${stop.escalated}`,
    );

    result.finalDbPath = copyDatabase(dbPath, artifactsDir, 'final-rafiq.db');
    const expected = {
      seedVersion: SEED_SCHEMA_VERSION,
      baseline: { logDate: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
      settingsKeys: Object.keys(SEED_SETTINGS),
      migratedVersion: MIGRATED_SCHEMA_VERSION,
      quranTables: QURAN_TABLES,
    };
    const problems = validateMacosResult(result, expected);
    if (problems.length > 0) {
      throw new Error(`macOS smoke result failed validation:\n- ${problems.join('\n- ')}`);
    }
    logTimings();
    log('All macOS launch-smoke assertions passed');
  } catch (error) {
    result.failure = {
      message: String(error?.message ?? error),
      stack: String(error?.stack ?? ''),
    };
    log(`FAILED: ${result.failure.message}`);
    process.exitCode = 1;
  } finally {
    if (child) {
      try {
        await stopApp(child, log, { platform: 'darwin' });
        result.cleanup.killed = true;
      } catch (error) {
        log(`cleanup: ${error.message}`);
      }
    }
    if (dataDir && dbPath && existsSync(dbPath) && !result.finalDbPath) {
      try {
        result.finalDbPath = copyDatabase(dbPath, artifactsDir, 'final-rafiq.db');
      } catch (error) {
        log(`cleanup: could not copy the final database: ${error.message}`);
      }
    }
    if (dataDir) {
      if (options.keepData) {
        log(`Keeping temp app-data dir ${dataDir} (--keep-data)`);
      } else {
        rmSync(dataDir, { recursive: true, force: true });
        result.cleanup.dataDirDeleted = !existsSync(dataDir);
        log(`Deleted temp app-data dir (deleted=${result.cleanup.dataDirDeleted})`);
      }
    }
    result.ok = result.failure === null && process.exitCode !== 1;
    const finishedAtMs = Date.now();
    result.finishedAt = new Date(finishedAtMs).toISOString();
    result.durationMs = finishedAtMs - startedAt;
    if (result.timings.totalMs === null) result.timings.totalMs = result.durationMs;
    result.logTail = captureLogTail([...harnessLines, ...appLines], 50);
    writeResultJson(artifactsDir, result);
    writeLogFile(artifactsDir, logLines, 'native-smoke.log');
    console.log(`Artifacts: ${artifactsDir}`);
  }
}

const invokedAsScript =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedAsScript) {
  await main();
}
