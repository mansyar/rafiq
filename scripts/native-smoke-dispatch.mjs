#!/usr/bin/env node
/**
 * Host dispatcher for the packaged native smoke entries.
 *
 * `pnpm native:smoke` calls this plain-Node script; it selects the entry for the
 * current host, adds the runtime flags that entry needs, and forwards every
 * remaining argument unchanged. stdio and the child's exit code are inherited
 * so CI sees the real smoke result. The dispatcher itself never imports
 * `node:sqlite`, which keeps it runnable on any host.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Entry script and Node flags per platform id. Kept as data so a self-test can
 * assert the whole table without spawning a process.
 */
const HOST_ENTRIES = Object.freeze({
  win32: Object.freeze({
    entry: 'scripts/native-smoke.mjs',
    nodeFlags: Object.freeze(['--experimental-sqlite']),
  }),
  darwin: Object.freeze({
    entry: 'scripts/native-smoke-macos.mjs',
    nodeFlags: Object.freeze(['--experimental-sqlite']),
  }),
  linux: Object.freeze({
    entry: 'scripts/native-smoke-linux.mjs',
    nodeFlags: Object.freeze([]),
  }),
});

/**
 * Resolves the packaged-smoke entry for a Node platform id. Pure: no process,
 * file, or environment access.
 *
 * @param {string} platformId `process.platform` value (`win32`, `darwin`, `linux`).
 * @returns {{entry: string, nodeFlags: string[]}} Repository-relative entry and its flags.
 * @throws {Error} `native-smoke: unsupported platform <id>` for any other id.
 */
export function resolveEntry(platformId) {
  const host = HOST_ENTRIES[platformId];
  if (!host) throw new Error(`native-smoke: unsupported platform ${platformId}`);
  return { entry: host.entry, nodeFlags: [...host.nodeFlags] };
}

/**
 * Builds the child-process argv: runtime flags, then the absolute entry path,
 * then the caller's arguments verbatim.
 *
 * @param {{entry: string, nodeFlags: string[]}} entry Result of `resolveEntry`.
 * @param {string[]} [forwarded] Arguments after the dispatcher script name.
 * @param {string} [root] Repository root, injectable for self-tests.
 * @returns {string[]}
 */
export function spawnArgs(entry, forwarded = [], root = ROOT) {
  return [...entry.nodeFlags, path.join(root, entry.entry), ...forwarded];
}

function main() {
  let entry;
  try {
    entry = resolveEntry(process.platform);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  const child = spawn(process.execPath, spawnArgs(entry, process.argv.slice(2)), {
    stdio: 'inherit',
  });
  child.once('error', (error) => {
    console.error(`native-smoke: ${error.message}`);
    process.exitCode = 1;
  });
  child.once('exit', (code, signal) => {
    process.exitCode = signal ? 1 : typeof code === 'number' ? code : 1;
  });
}

const invokedAsScript =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsScript) main();
