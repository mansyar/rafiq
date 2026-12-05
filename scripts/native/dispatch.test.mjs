/**
 * Self-tests for the host dispatcher. They assert the host table, flag table,
 * argument forwarding and the unsupported-platform message without spawning.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { resolveEntry, spawnArgs } from '../native-smoke-dispatch.mjs';

/** platform id -> entry -> required Node flags */
const HOST_TABLE = [
  ['win32', 'scripts/native-smoke.mjs', ['--experimental-sqlite']],
  ['darwin', 'scripts/native-smoke-macos.mjs', ['--experimental-sqlite']],
  ['linux', 'scripts/native-smoke-linux.mjs', []],
];

test('resolveEntry maps every supported host to its own entry', () => {
  for (const [platform, entry, nodeFlags] of HOST_TABLE) {
    assert.deepEqual(resolveEntry(platform), { entry, nodeFlags }, platform);
  }
});

test('Windows and macOS need --experimental-sqlite; Linux needs no flags', () => {
  for (const platform of ['win32', 'darwin']) {
    assert.deepEqual(resolveEntry(platform).nodeFlags, ['--experimental-sqlite'], platform);
  }
  assert.deepEqual(resolveEntry('linux').nodeFlags, []);
});

test('spawnArgs forwards every argument after the script name unchanged', () => {
  const forwarded = ['--skip-build', '--keep-data', '--artifacts', 'evidence/native'];
  for (const [platform, entry, nodeFlags] of HOST_TABLE) {
    assert.deepEqual(
      spawnArgs(resolveEntry(platform), forwarded, '/repo'),
      [...nodeFlags, path.join('/repo', entry), ...forwarded],
      platform,
    );
  }
  assert.deepEqual(spawnArgs(resolveEntry('linux'), [], '/repo'), [
    path.join('/repo', 'scripts/native-smoke-linux.mjs'),
  ]);
});

test('resolveEntry rejects unsupported platforms with the exact message', () => {
  for (const platform of ['freebsd', 'android', 'unknown']) {
    assert.throws(
      () => resolveEntry(platform),
      { message: `native-smoke: unsupported platform ${platform}` },
      platform,
    );
  }
});
