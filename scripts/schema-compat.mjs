import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

const BEFORE_SCHEMA_VERSION = 3;
const AFTER_SCHEMA_VERSION = 4;
const BEFORE_TABLES = ['meta', 'prayer_log', 'recitation', 'settings'];
const QURAN_TABLES = ['quran_bookmarks', 'quran_progress', 'quran_surah_notes'];
const POLL_INTERVAL_MS = 250;
const SETTLE_MS = 1500;

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Decides whether the live run saw the app actually start. Exported so
 * `schema-compat.test.mjs` can prove a missing child or WebView2 profile fails.
 *
 * @param {{childAlive?: boolean, webview2Seen?: boolean}} evidence
 * @returns {{ok: boolean, failures: string[]}}
 */
export function evaluateStartupEvidence({ childAlive, webview2Seen } = {}) {
  const failures = [];
  if (childAlive !== true) {
    failures.push('startup evidence missing: the app process was not observed alive');
  }
  if (webview2Seen !== true) {
    failures.push('startup evidence missing: the isolated WebView2 profile was not created');
  }
  return { ok: failures.length === 0, failures };
}

/**
 * Decides whether an existing schema-v3 data directory survived a launch of
 * this build and was forward-migrated to v4: legacy rows preserved, only the
 * three Quran tables added, and nothing written into them. An empty
 * `failures` array means the run passed.
 *
 * @param {{
 *   before?: {schemaVersion?: number, tables?: string[], prayers?: number, settings?: number,
 *     quranBookmarks?: number | null, quranSurahNotes?: number | null, quranProgress?: number | null} | null,
 *   after?: {schemaVersion?: number, tables?: string[], prayers?: number, settings?: number,
 *     quranBookmarks?: number | null, quranSurahNotes?: number | null, quranProgress?: number | null} | null,
 *   binaryVersion?: string | null,
 *   expectedVersion?: string,
 *   startup?: {childAlive?: boolean, webview2Seen?: boolean, waitedMs?: number},
 * }} input
 * @returns {{ok: boolean, failures: string[]}}
 */
export function evaluateCompatibility({
  before,
  after,
  binaryVersion,
  expectedVersion,
  startup,
} = {}) {
  const failures = [...evaluateStartupEvidence(startup).failures];
  const require = (condition, message) => {
    if (!condition) failures.push(message);
  };

  const beforeTables = Array.isArray(before?.tables) ? before.tables : null;
  const afterTables = Array.isArray(after?.tables) ? after.tables : null;

  require(
    before?.schemaVersion === BEFORE_SCHEMA_VERSION,
    `before schema version is ${before?.schemaVersion}, expected ${BEFORE_SCHEMA_VERSION}`,
  );
  require(
    after?.schemaVersion === AFTER_SCHEMA_VERSION,
    `after schema version is ${after?.schemaVersion}, expected ${AFTER_SCHEMA_VERSION}`,
  );
  for (const table of BEFORE_TABLES) {
    require(
      beforeTables?.includes(table) === true,
      `before table list is missing the v3 ${table} table`,
    );
    require(
      afterTables?.includes(table) === true,
      `after table list lost the v3 ${table} table`,
    );
  }
  for (const table of QURAN_TABLES) {
    require(
      afterTables?.includes(table) === true,
      `migration did not create the ${table} table`,
    );
  }
  require(
    beforeTables !== null &&
      afterTables !== null &&
      JSON.stringify(afterTables) ===
        JSON.stringify([...beforeTables, ...QURAN_TABLES].sort()),
    `table list changed: before ${JSON.stringify(before?.tables)}, after ${JSON.stringify(after?.tables)}`,
  );
  require(
    before?.prayers === after?.prayers,
    `prayer_log row count changed from ${before?.prayers} to ${after?.prayers}`,
  );
  require(
    before?.settings === after?.settings,
    `settings row count changed from ${before?.settings} to ${after?.settings}`,
  );
  require(
    after?.quranBookmarks === 0,
    `quran_bookmarks has ${after?.quranBookmarks} row(s) after migrating a legacy database`,
  );
  require(
    after?.quranSurahNotes === 0,
    `quran_surah_notes has ${after?.quranSurahNotes} row(s) after migrating a legacy database`,
  );
  require(
    after?.quranProgress === 0,
    `quran_progress has ${after?.quranProgress} row(s) after migrating a legacy database`,
  );
  require(
    binaryVersion === expectedVersion,
    `binary ProductVersion is ${binaryVersion}, expected ${expectedVersion}`,
  );

  return { ok: failures.length === 0, failures };
}

function readDb(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const meta = db.prepare('SELECT schema_version FROM meta WHERE id = 1').get();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((row) => row.name);
    const count = (table) =>
      tables.includes(table)
        ? db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n
        : null;
    return {
      schemaVersion: meta.schema_version,
      tables,
      prayers: count('prayer_log'),
      settings: count('settings'),
      quranBookmarks: count('quran_bookmarks'),
      quranSurahNotes: count('quran_surah_notes'),
      quranProgress: count('quran_progress'),
    };
  } finally {
    db.close();
  }
}

/** `rafiq-YYYYMMDDTHHMMSSZ-<reason>.db`, the core's snapshot filename. */
const SNAPSHOT_FILENAME = /^rafiq-\d{8}T\d{6}Z-(.+)\.db$/;

/**
 * Reads the snapshot directory beside the database. Each snapshot is opened
 * read-only so the run can prove the pre-migration copy is the old schema.
 *
 * @param {string} dir
 * @returns {Array<{name: string, reason: string, schemaVersion: number | null}>}
 */
function readSnapshots(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => SNAPSHOT_FILENAME.test(name))
    .sort()
    .map((name) => {
      let schemaVersion = null;
      try {
        schemaVersion = readDb(join(dir, name)).schemaVersion;
      } catch {}
      return { name, reason: SNAPSHOT_FILENAME.exec(name)?.[1] ?? '', schemaVersion };
    });
}

function productVersion(path) {
  const escaped = path.replaceAll("'", "''");
  return execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${escaped}').VersionInfo.ProductVersion`],
    { encoding: 'utf8' },
  ).trim();
}

/**
 * Launches the app and waits (bounded by `waitMs`) for both a live child and
 * the isolated WebView2 profile. The evidence is the pass condition: if either
 * is missing the caller fails instead of comparing an untouched database.
 *
 * @param {{
 *   exe: string,
 *   cwd: string,
 *   env: Record<string, string | undefined>,
 *   webview2Dir: string,
 *   waitMs: number,
 *   pollMs?: number,
 *   settleMs?: number,
 * }} options
 * @returns {Promise<{child: import('node:child_process').ChildProcess | null, startup: {childAlive: boolean, webview2Seen: boolean, waitedMs: number}}>}
 */
async function collectStartupEvidence({
  exe,
  cwd,
  env,
  webview2Dir,
  waitMs,
  pollMs = POLL_INTERVAL_MS,
  settleMs = SETTLE_MS,
}) {
  if (!(waitMs > 0)) {
    return {
      child: null,
      startup: { childAlive: false, webview2Seen: false, waitedMs: 0 },
    };
  }

  const startedAt = Date.now();
  const child = spawn(exe, [], { cwd, env, detached: true, stdio: 'ignore' });
  child.unref();

  let exited = false;
  child.once('exit', () => {
    exited = true;
  });
  child.once('error', () => {
    exited = true;
  });
  const isAlive = () => !exited && child.exitCode === null && child.signalCode === null;

  let webview2Seen = existsSync(webview2Dir);
  while (!webview2Seen && isAlive() && Date.now() - startedAt < waitMs) {
    await delay(pollMs);
    webview2Seen = existsSync(webview2Dir);
  }

  // Give the started app a moment to settle before the process tree is stopped
  // and the database is re-read, then require it to still be alive.
  if (webview2Seen && isAlive()) await delay(settleMs);

  return {
    child,
    startup: {
      childAlive: isAlive(),
      webview2Seen: existsSync(webview2Dir),
      waitedMs: Date.now() - startedAt,
    },
  };
}

async function stopChild(child) {
  if (!child?.pid) return;
  try {
    execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {}
  await delay(SETTLE_MS);
}

function parseArgs(argv) {
  return new Map(
    argv
      .filter((arg) => arg.startsWith('--') && arg.includes('='))
      .map((arg) => {
        const [key, ...rest] = arg.slice(2).split('=');
        return [key, rest.join('=')];
      }),
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = process.cwd();
  const source = args.get('source') ?? join(process.env.APPDATA ?? '', 'com.rafiqcompanion.app');
  const exe = args.get('exe') ?? join(root, 'src-tauri', 'target', 'release', 'rafiq.exe');
  const waitMs = Number(args.get('wait-ms') ?? 8000);
  const expectedVersion =
    args.get('expected-version') ?? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

  if (!existsSync(source)) throw new Error(`missing source data directory: ${source}`);
  if (!existsSync(exe)) throw new Error(`missing executable: ${exe}`);

  const work = mkdtempSync(join(tmpdir(), 'rafiq-compat-'));
  const data = join(work, 'data');
  const webview2Dir = join(work, 'webview2');
  const dbPath = join(data, 'rafiq.db');

  const result = {
    source,
    copiedTo: data,
    exe,
    expectedVersion,
    binaryVersion: null,
    before: null,
    after: null,
    snapshots: [],
    startup: { childAlive: false, webview2Seen: false, waitedMs: 0 },
    ok: false,
    failures: [],
  };
  const extraFailures = [];
  let child = null;

  try {
    cpSync(source, data, { recursive: true });
    result.before = readDb(dbPath);
    result.binaryVersion = productVersion(exe);
    if (waitMs <= 0) {
      extraFailures.push(
        `startup wait budget is ${waitMs}ms; no startup evidence can be collected`,
      );
    } else {
      const evidence = await collectStartupEvidence({
        exe,
        cwd: root,
        env: {
          ...process.env,
          TAURI_E2E_APP_DATA_DIR: data,
          WEBVIEW2_USER_DATA_FOLDER: webview2Dir,
        },
        webview2Dir,
        waitMs,
      });
      child = evidence.child;
      result.startup = evidence.startup;
    }
  } catch (error) {
    extraFailures.push(`compatibility run failed: ${error?.message ?? error}`);
  } finally {
    await stopChild(child);
    try {
      result.after = readDb(dbPath);
    } catch (error) {
      extraFailures.push(`after read failed: ${error?.message ?? error}`);
    }
    try {
      result.snapshots = readSnapshots(join(data, 'snapshots'));
    } catch (error) {
      extraFailures.push(`snapshot read failed: ${error?.message ?? error}`);
    }
    try {
      rmSync(work, { recursive: true, force: true });
    } catch {}
  }

  const migrationSnapshot = (result.snapshots ?? []).find((snapshot) =>
    /^rafiq-\d{8}T\d{6}Z-pre-migration-v3-to-v4\.db$/.test(snapshot.name),
  );
  if (!migrationSnapshot) {
    extraFailures.push(
      'no rafiq-<timestamp>-pre-migration-v3-to-v4.db snapshot was created beside the database',
    );
  } else if (migrationSnapshot.schemaVersion !== BEFORE_SCHEMA_VERSION) {
    extraFailures.push(
      `pre-migration snapshot schema version is ${migrationSnapshot.schemaVersion}, expected ${BEFORE_SCHEMA_VERSION}`,
    );
  }

  const evaluation = evaluateCompatibility(result);
  result.failures = [...new Set([...extraFailures, ...evaluation.failures])];
  result.ok = evaluation.ok && extraFailures.length === 0;
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.ok ? 0 : 1;
}

const invokedAsScript =
  process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url;

if (invokedAsScript) {
  await main();
}
