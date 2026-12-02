import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const args = new Map(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith('--') && arg.includes('='))
    .map((arg) => {
      const [key, ...rest] = arg.slice(2).split('=');
      return [key, rest.join('=')];
    }),
);

const root = process.cwd();
const source = args.get('source') ?? join(process.env.APPDATA ?? '', 'com.rafiqcompanion.app');
const exe = args.get('exe') ?? join(root, 'src-tauri', 'target', 'release', 'rafiq.exe');
const waitMs = Number(args.get('wait-ms') ?? 8000);
const expectedVersion = args.get('expected-version') ?? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

if (!existsSync(source)) throw new Error(`missing source data directory: ${source}`);
if (!existsSync(exe)) throw new Error(`missing executable: ${exe}`);

const work = mkdtempSync(join(tmpdir(), 'rafiq-compat-'));
const data = join(work, 'data');
cpSync(source, data, { recursive: true });

const dbPath = join(data, 'rafiq.db');

function readDb(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  const meta = db.prepare('SELECT schema_version FROM meta WHERE id = 1').get();
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    .all()
    .map((row) => row.name);
  const prayers = db.prepare('SELECT COUNT(*) AS n FROM prayer_log').get().n;
  const settings = db.prepare('SELECT COUNT(*) AS n FROM settings').get().n;
  db.close();
  return { schemaVersion: meta.schema_version, tables, prayers, settings };
}

function productVersion(path) {
  const escaped = path.replaceAll("'", "''");
  return execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${escaped}').VersionInfo.ProductVersion`],
    { encoding: 'utf8' },
  ).trim();
}

const before = readDb(dbPath);
const binaryVersion = productVersion(exe);
const env = {
  ...process.env,
  TAURI_E2E_APP_DATA_DIR: data,
  WEBVIEW2_USER_DATA_FOLDER: join(work, 'webview2'),
};
const child = spawn(exe, [], { cwd: root, env, detached: true, stdio: 'ignore' });
child.unref();

let result;
try {
  await new Promise((resolve) => setTimeout(resolve, waitMs));
} finally {
  try {
    if (child.pid) execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

try {
  const after = readDb(dbPath);
  result = {
    source,
    copiedTo: data,
    exe,
    expectedVersion,
    binaryVersion,
    before,
    after,
    ok:
      before.schemaVersion === 3 &&
      after.schemaVersion === 3 &&
      JSON.stringify(before.tables) === JSON.stringify(after.tables) &&
      before.prayers === after.prayers &&
      before.settings === after.settings &&
      binaryVersion === expectedVersion,
  };
  console.log(JSON.stringify(result, null, 2));
} finally {
  try {
    rmSync(work, { recursive: true, force: true });
  } catch {}
}

process.exit(result?.ok ? 0 : 1);
