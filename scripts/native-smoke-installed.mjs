#!/usr/bin/env node
/**
 * Windows installed-package smoke gate.
 *
 * Unlike `native-smoke.mjs` (which launches the exe from the build tree), this
 * harness builds an unsigned NSIS setup, installs it to a temp prefix OUTSIDE
 * the workspace, and launches ONLY the installed exe with an isolated app-data
 * dir. That layout is what exposed the 1.7.0 startup panic: a build-tree launch
 * still sees the compile-time `CARGO_MANIFEST_DIR` path, while a real install
 * does not.
 *
 * Assertions: clean startup (fail fast on an early exit / panic), CDP page on
 * `http://tauri.localhost`, Today version text, migrated schema v4, and a
 * Quran bookmark write/read round trip through real Tauri IPC.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  DATABASE_FILENAME,
  SEED_BASELINE,
  readDatabaseSnapshot,
  seedV2Database,
} from './seed-v2-db.mjs';
import {
  captureLogTail,
  createArtifactsDir,
  writeLogFile,
  writeResultJson,
} from './native/artifacts.mjs';
import { parseArgs, platformGate } from './native/cli.mjs';
import {
  APP_VERSION_TEXT,
  MIGRATED_SCHEMA_VERSION,
  SMOKE_BOOKMARK,
  hasBookmark,
} from './native/db.mjs';
import { delay, getFreePort, stopApp } from './native/process.mjs';
import {
  connectToApp,
  invoke,
  readTodayUi,
  waitForCdp,
  writeSmokeConfig,
} from './native-smoke.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INSTALLED_EXE_NAME = 'Rafiq.exe';
const NSIS_BUNDLE_DIR = path.join(ROOT, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const FAILURE_LOG_TAIL_LINES = 60;

export { INSTALLED_EXE_NAME };

/**
 * Refuses an install prefix that lives inside the workspace. Installing into
 * the repo would let a build-tree fallback resolve and hide the defect this
 * gate exists to catch, and would pollute the checkout with a second app copy.
 *
 * @param {string} prefix Requested install destination.
 * @param {string} root Workspace root to compare against.
 * @returns {string} The resolved, verified prefix.
 */
export function assertInstallPrefixOutsideWorkspace(prefix, root) {
  const resolvedPrefix = path.resolve(prefix);
  const resolvedRoot = path.resolve(root);
  const relative = path.relative(resolvedRoot, resolvedPrefix);
  // Windows paths are case-insensitive; compare lower-cased there.
  const comparable = process.platform === 'win32' ? relative.toLowerCase() : relative;
  const inside =
    comparable === '' ||
    comparable === '..' ||
    (!comparable.startsWith(`..${path.sep}`) && !path.isAbsolute(comparable));
  if (inside) {
    throw new Error(
      `install prefix must be outside the workspace: ${resolvedPrefix} (workspace ${resolvedRoot})`,
    );
  }
  return resolvedPrefix;
}

/**
 * NSIS silent-install arguments. `/D` goes last and stays unquoted so the
 * installer receives the prefix exactly as supplied.
 *
 * @param {string} prefix
 * @returns {string[]}
 */
export function silentInstallArgs(prefix) {
  return ['/S', `/D=${prefix}`];
}

/**
 * Picks the product exe from an installed prefix, ignoring the uninstaller.
 *
 * @param {string} prefix Install prefix (used only to build the returned path).
 * @param {string[]} entries Directory entries of the prefix.
 * @returns {string}
 */
export function findInstalledExe(prefix, entries) {
  const executables = entries
    .filter(
      (name) =>
        /\.exe$/i.test(name) && !/uninstall/i.test(name) && !/^unins\d*\.exe$/i.test(name),
    )
    .sort((a, b) => a.localeCompare(b));
  if (executables.length === 0) {
    throw new Error(`no installed executable found under ${prefix}`);
  }
  const preferred = executables.find(
    (name) => name.toLowerCase() === INSTALLED_EXE_NAME.toLowerCase(),
  );
  if (preferred) return path.join(prefix, preferred);
  if (executables.length > 1) {
    throw new Error(`ambiguous installed executables under ${prefix}: ${executables.join(', ')}`);
  }
  return path.join(prefix, executables[0]);
}

/**
 * Turns a child's early-exit outcome into a failure message. Exit 101 is the
 * Rust panic signature, so it is called out explicitly for log correlation.
 *
 * @param {{exited: boolean, code: number | null, signal: string | null} | null} outcome
 * @returns {string | null}
 */
export function startupExitDescription(outcome) {
  if (!outcome || !outcome.exited) return null;
  const code = outcome.code === null ? 'none' : String(outcome.code);
  const signal = outcome.signal ?? 'none';
  const panic = outcome.code === 101 ? ' (Rust panic signature: exit 101)' : '';
  return `installed app exited during startup (code ${code}, signal ${signal})${panic}`;
}

/**
 * @param {{failure: string, logLines: string[], count?: number}} options
 * @returns {{failure: string, tail: string[]}}
 */
export function failureDiagnostics({ failure, logLines, count = FAILURE_LOG_TAIL_LINES }) {
  return { failure, tail: captureLogTail(logLines, count) };
}

function logLine(log, lines, message) {
  const line = `[installed-smoke] ${message}`;
  console.log(line);
  lines.push(line);
}

function writeInstallListing(prefix, artifactsDir) {
  const lines = [];
  const walk = (directory, relative) => {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const childRelative = relative ? path.join(relative, entry.name) : entry.name;
      const childPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(childPath, childRelative);
      } else {
        lines.push(`${childRelative}\t${statSync(childPath).size}`);
      }
    }
  };
  walk(prefix, '');
  const filePath = path.join(artifactsDir, 'install-listing.txt');
  writeFileSync(filePath, `${lines.join('\n')}\n`);
  return filePath;
}

function findInstaller() {
  if (!existsSync(NSIS_BUNDLE_DIR)) {
    throw new Error(`NSIS bundle directory missing: ${NSIS_BUNDLE_DIR}`);
  }
  const candidates = readdirSync(NSIS_BUNDLE_DIR)
    .filter((name) => /\.exe$/i.test(name) && /setup/i.test(name))
    .map((name) => ({
      name,
      mtimeMs: statSync(path.join(NSIS_BUNDLE_DIR, name)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));
  if (candidates.length === 0) {
    throw new Error(`no NSIS setup exe found under ${NSIS_BUNDLE_DIR}`);
  }
  return path.join(NSIS_BUNDLE_DIR, candidates[0].name);
}

function runBundleBuild(log, configPath) {
  const command = `pnpm tauri build --config "${configPath}" --bundles nsis`;
  log(`Building unsigned NSIS bundle (${command})`);
  // shell:true mirrors native-smoke.mjs: on Windows pnpm resolves to a .cmd
  // shim that spawnSync cannot launch directly without a shell.
  const startedAt = Date.now();
  const outcome = spawnSync(command, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: true,
    windowsHide: true,
  });
  if (outcome.status !== 0) {
    throw new Error(`pnpm tauri build failed (status ${outcome.status})`);
  }
  const buildMs = Date.now() - startedAt;
  log(`Unsigned NSIS bundle built in ${buildMs}ms`);
  return buildMs;
}

function silentInstall(installer, prefix, log) {
  log(`Silent-installing ${installer} to ${prefix}`);
  const outcome = spawnSync(installer, silentInstallArgs(prefix), {
    windowsHide: true,
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (outcome.status !== 0) {
    throw new Error(
      `NSIS silent install failed (status ${outcome.status}): ${outcome.stderr?.trim() ?? ''}`,
    );
  }
  if (!existsSync(prefix)) {
    throw new Error(`install prefix ${prefix} was not created by the installer`);
  }
  log(`Installed app present at ${prefix}`);
}

function launchInstalled(exePath, { dataDir, logPath, appLogLines }) {
  const output = createWriteStream(logPath, { flags: 'a' });
  const record = (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line.trim() !== '') appLogLines.push(line);
    }
    output.write(chunk);
  };
  const child = spawn(exePath, [], {
    env: {
      ...process.env,
      TAURI_E2E_APP_DATA_DIR: dataDir,
      WEBVIEW2_USER_DATA_FOLDER: path.join(dataDir, 'webview2'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.on('data', record);
  child.stderr.on('data', record);
  child.once('exit', () => output.end());
  return child;
}

/** Resolves when CDP answers OR the child exits first — never both silently. */
async function raceStartup(child, port, log) {
  const cdpReady = waitForCdp(port, log).then(
    () => ({ cdp: true }),
    (error) => ({ cdp: false, error }),
  );
  const childExit = new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve({ exited: true, code: child.exitCode, signal: child.signalCode });
      return;
    }
    child.once('exit', (code, signal) => resolve({ exited: true, code, signal }));
  });
  const outcome = await Promise.race([cdpReady, childExit]);
  if (outcome.cdp) return;
  throw new Error(
    outcome.error
      ? `CDP never started: ${outcome.error.message ?? outcome.error}`
      : (startupExitDescription(outcome) ?? 'installed app exited during startup'),
  );
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const gate = platformGate('win32', process.platform);
  if (gate.skip) {
    console.log(gate.message);
    return;
  }

  const startedAt = Date.now();
  const { dir: artifactsDir, stamp } = createArtifactsDir({
    root: ROOT,
    baseDir: options.artifacts,
    prefix: 'native-smoke-installed',
  });
  const logLines = [];
  const appLogLines = [];
  const log = (message) => logLine(log, logLines, message);
  const errors = { console: [], pageErrors: [] };
  const result = {
    startedAt: new Date(startedAt).toISOString(),
    ok: false,
    mode: 'installed',
    build: options.skipBuild ? 'reused' : 'built',
    buildInfo: null,
    timings: { buildMs: null, launchToMigrationMs: null, totalMs: null },
    installPrefix: null,
    dataDir: null,
    installer: null,
    installedExe: null,
    cdpPort: null,
    assertions: {},
    errors,
    failure: null,
    diagnostics: null,
    cleanup: { killed: false, installPrefixDeleted: false, dataDirDeleted: false },
  };

  let child = null;
  let browser = null;
  let installPrefix = null;
  let dataDir = null;

  try {
    log(`Artifacts: ${artifactsDir}`);

    // Prove the unsigned setting is inherited from the checked-in config, then
    // write one generated config combining it with the CDP browser argument.
    const unsigned = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'tauri-unsigned.json'), 'utf8'));
    assert.equal(unsigned.bundle?.createUpdaterArtifacts, false, 'unsigned config must disable updater artifacts');
    const port = await getFreePort();
    result.cdpPort = port;
    const configPath = writeSmokeConfig(port, artifactsDir);
    const generated = JSON.parse(readFileSync(configPath, 'utf8'));
    assert.equal(generated.bundle?.createUpdaterArtifacts, false, 'generated config must stay unsigned');
    assert.ok(
      generated.app.windows.every((window) =>
        window.additionalBrowserArgs?.includes(`--remote-debugging-port=${port}`),
      ),
      'every window must receive the CDP port',
    );
    log(`Using free CDP port ${port} with unsigned config ${configPath}`);

    result.buildInfo = {
      skipped: options.skipBuild,
      configPath,
      command: `pnpm tauri build --config "${configPath}" --bundles nsis`,
      profileEnv: {
        optLevel: process.env.CARGO_PROFILE_RELEASE_OPT_LEVEL ?? null,
        codegenUnits: process.env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS ?? null,
        lto: process.env.CARGO_PROFILE_RELEASE_LTO ?? null,
        splitDebugInfo: process.env.CARGO_PROFILE_RELEASE_SPLIT_DEBUGINFO ?? null,
        debug: process.env.CARGO_PROFILE_RELEASE_DEBUG ?? null,
        rustcWrapper: process.env.RUSTC_WRAPPER ?? null,
      },
    };
    if (!options.skipBuild) result.timings.buildMs = runBundleBuild(log, configPath);

    const installer = findInstaller();
    result.installer = installer;
    log(`Installer: ${installer}`);

    // Guard BEFORE touching the filesystem: an in-workspace prefix would
    // invalidate the installed-layout proof.
    installPrefix = assertInstallPrefixOutsideWorkspace(
      path.join(os.tmpdir(), `rafiq-installed-smoke-${stamp}`, 'install'),
      ROOT,
    );
    result.installPrefix = installPrefix;
    if (existsSync(installPrefix)) {
      rmSync(installPrefix, { recursive: true, force: true });
    }
    silentInstall(installer, installPrefix, log);
    result.assertions.installListing = writeInstallListing(installPrefix, artifactsDir);

    const installedExe = findInstalledExe(installPrefix, readdirSync(installPrefix));
    assert.ok(existsSync(installedExe), `installed exe must exist at ${installedExe}`);
    result.installedExe = installedExe;
    log(`Launching installed exe ${installedExe}`);

    dataDir = mkdtempSync(path.join(os.tmpdir(), `rafiq-installed-smoke-data-${stamp}-`));
    result.dataDir = dataDir;
    log(`Isolated app-data dir ${dataDir}`);

    const seed = seedV2Database(dataDir);
    const seedSnapshot = readDatabaseSnapshot(path.join(dataDir, DATABASE_FILENAME));
    assert.equal(seedSnapshot.schemaVersion, 2, 'seed must start at schema version 2');
    assert.equal(seed.dbPath, path.join(dataDir, DATABASE_FILENAME));
    assert.equal(seedSnapshot.rows.length, 1, 'seed must contain one baseline row');
    assert.equal(seedSnapshot.rows[0].log_date, SEED_BASELINE.logDate);
    assert.equal(seedSnapshot.rows[0].prayer, SEED_BASELINE.prayer);
    result.assertions.seed = {
      schemaVersion: seedSnapshot.schemaVersion,
      baselineRow: { logDate: SEED_BASELINE.logDate, prayer: SEED_BASELINE.prayer },
    };
    log(`Seeded v2 database (${seedSnapshot.tables.join(', ')})`);

    const launchedAt = Date.now();
    child = launchInstalled(installedExe, {
      dataDir,
      logPath: path.join(artifactsDir, 'installed-app.log'),
      appLogLines,
    });
    log(`Launched installed pid ${child.pid}`);

    // Fail fast on a startup panic instead of waiting out the CDP timeout.
    await raceStartup(child, port, log);
    const connection = await connectToApp({ port, log, errors });
    browser = connection.browser;
    const page = connection.page;

    const ui = await readTodayUi(page, log);
    assert.equal(ui.appVersionText, APP_VERSION_TEXT, 'Today must show the packaged app version');
    result.assertions.today = ui;

    const dbStatus = await invoke(page, 'db_status');
    assert.equal(
      dbStatus?.version,
      MIGRATED_SCHEMA_VERSION,
      `installed app must report schema version ${MIGRATED_SCHEMA_VERSION}`,
    );
    result.assertions.dbStatus = dbStatus;
    result.timings.launchToMigrationMs = Date.now() - launchedAt;
    log(`Installed app reports db_status.version=${dbStatus?.version}`);

    const bookmarkArgs = { surahId: SMOKE_BOOKMARK.surahId };
    const initial = await invoke(page, 'get_quran_bookmarks_for_surah', bookmarkArgs);
    assert.deepEqual(initial, [], 'installed app must start with no Quran bookmarks');
    const added = await invoke(page, 'add_quran_bookmark', {
      ...bookmarkArgs,
      ayahNumber: SMOKE_BOOKMARK.ayahNumber,
      note: SMOKE_BOOKMARK.note,
    });
    assert.equal(added?.surah_id, SMOKE_BOOKMARK.surahId);
    assert.equal(added?.ayah_number, SMOKE_BOOKMARK.ayahNumber);
    const fetched = await invoke(page, 'get_quran_bookmarks_for_surah', bookmarkArgs);
    assert.ok(
      hasBookmark(fetched, SMOKE_BOOKMARK),
      'installed app must read back the new Quran bookmark',
    );
    result.assertions.quran = { initial, added, fetched };
    log(
      `Quran bookmark round trip ok (surah ${SMOKE_BOOKMARK.surahId}, ayah ${SMOKE_BOOKMARK.ayahNumber})`,
    );

    assert.deepEqual(errors.pageErrors, [], 'installed app raised uncaught page errors');
    result.timings.totalMs = Date.now() - startedAt;
    log(
      `Timings build_ms=${result.timings.buildMs ?? 'null'} launch_to_migration_ms=${result.timings.launchToMigrationMs ?? 'null'} total_ms=${result.timings.totalMs}`,
    );
    log('All installed-package smoke assertions passed');
  } catch (error) {
    result.failure = { message: String(error?.message ?? error), stack: String(error?.stack ?? '') };
    result.diagnostics = failureDiagnostics({
      failure: result.failure.message,
      logLines: appLogLines,
    });
    log(`FAILED: ${result.failure.message}`);
    // Keep the failure signature visible in the command output, not just in a
    // file that has to be downloaded from CI.
    for (const line of result.diagnostics.tail) console.error(`[installed-app] ${line}`);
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
        log(`Keeping isolated app-data dir ${dataDir} (--keep-data)`);
      } else {
        // WebView2 releases profile handles slightly after the process exits.
        for (let attempt = 0; attempt < 10 && existsSync(dataDir); attempt += 1) {
          if (attempt > 0) await delay(500);
          try {
            rmSync(dataDir, { recursive: true, force: true });
          } catch (error) {
            if (attempt === 9) log(`cleanup: could not delete ${dataDir}: ${error.message}`);
          }
        }
        result.cleanup.dataDirDeleted = !existsSync(dataDir);
        log(`Deleted isolated app-data dir (deleted=${result.cleanup.dataDirDeleted})`);
      }
    }
    if (installPrefix) {
      if (options.keepData) {
        log(`Keeping install prefix ${installPrefix} (--keep-data)`);
      } else {
        for (let attempt = 0; attempt < 10 && existsSync(installPrefix); attempt += 1) {
          if (attempt > 0) await delay(500);
          try {
            rmSync(installPrefix, { recursive: true, force: true });
          } catch (error) {
            if (attempt === 9) log(`cleanup: could not delete ${installPrefix}: ${error.message}`);
          }
        }
        result.cleanup.installPrefixDeleted = !existsSync(installPrefix);
        log(`Deleted install prefix (deleted=${result.cleanup.installPrefixDeleted})`);
      }
    }
    result.ok = result.failure === null && process.exitCode !== 1;
    result.finishedAt = new Date().toISOString();
    result.durationMs = Date.now() - startedAt;
    if (result.timings.totalMs === null) result.timings.totalMs = result.durationMs;
    writeResultJson(artifactsDir, result);
    writeLogFile(artifactsDir, logLines);
    writeLogFile(artifactsDir, appLogLines, 'installed-app.log');
    console.log(`Artifacts: ${artifactsDir}`);
  }
}

const invokedAsScript =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedAsScript) {
  await main();
}
