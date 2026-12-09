import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  assertInstallPrefixOutsideWorkspace,
  failureDiagnostics,
  findInstalledExe,
  INSTALLED_EXE_NAME,
  silentInstallArgs,
  startupExitDescription,
} from './native-smoke-installed.mjs';

function withTempDir(run) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'rafiq-installed-smoke-test-'));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('install prefix guard accepts a path outside the workspace', () => {
  withTempDir((root) => {
    const prefix = path.join(os.tmpdir(), `rafiq-prefix-${path.basename(root)}`);
    assert.equal(assertInstallPrefixOutsideWorkspace(prefix, root), path.resolve(prefix));
  });
});

test('install prefix guard rejects the workspace itself and any descendant', () => {
  withTempDir((root) => {
    assert.throws(
      () => assertInstallPrefixOutsideWorkspace(root, root),
      /outside the workspace/,
    );
    const child = path.join(root, 'install');
    assert.throws(
      () => assertInstallPrefixOutsideWorkspace(child, root),
      /outside the workspace/,
    );
    // Windows paths are case-insensitive: a differently-cased descendant is
    // still inside the workspace and must not slip past the guard.
    if (process.platform === 'win32') {
      assert.throws(
        () => assertInstallPrefixOutsideWorkspace(path.join(root.toUpperCase(), 'install'), root),
        /outside the workspace/,
      );
    }
  });
});

test('install prefix guard accepts a sibling of the workspace, not a child', () => {
  withTempDir((root) => {
    const sibling = `${root}-sibling`;
    // A sibling sharing a name prefix must not be treated as inside: the
    // guard compares path segments via path.relative, not string prefixes.
    assert.equal(assertInstallPrefixOutsideWorkspace(sibling, root), path.resolve(sibling));
    if (process.platform === 'win32') {
      const rootDrive = path.parse(path.resolve(root)).root;
      const otherDrive = rootDrive.toUpperCase().startsWith('C:') ? 'D:\\' : 'C:\\';
      assert.equal(
        assertInstallPrefixOutsideWorkspace(path.join(otherDrive, 'rafiq-prefix'), root),
        path.resolve(path.join(otherDrive, 'rafiq-prefix')),
      );
    }
  });
});

test('silent install args put the unquoted /D prefix last', () => {
  const prefix = path.join(os.tmpdir(), 'rafiq install prefix');
  const args = silentInstallArgs(prefix);
  assert.deepEqual(args, ['/S', `/D=${prefix}`]);
  assert.equal(args.at(-1), `/D=${prefix}`);
  assert.equal(args.at(-1).includes('"'), false);
  assert.equal(args[0], '/S');
});

test('installed exe discovery prefers the product exe and excludes uninstallers', () => {
  withTempDir((prefix) => {
    const chosen = findInstalledExe(prefix, [
      'unins000.exe',
      INSTALLED_EXE_NAME,
      'README.txt',
    ]);
    assert.equal(chosen, path.join(prefix, INSTALLED_EXE_NAME));
  });
});

test('installed exe discovery matches the product exe case-insensitively', () => {
  withTempDir((prefix) => {
    assert.equal(
      findInstalledExe(prefix, ['unins000.exe', 'rafiq.exe']),
      path.join(prefix, 'rafiq.exe'),
    );
    assert.equal(
      findInstalledExe(prefix, ['uninstall.exe', 'Rafiq.exe']),
      path.join(prefix, 'Rafiq.exe'),
    );
    assert.throws(() => findInstalledExe(prefix, ['uninstall.exe']), /no installed executable/);
  });
});

test('installed exe discovery falls back to a single non-uninstaller exe', () => {
  withTempDir((prefix) => {
    assert.equal(
      findInstalledExe(prefix, ['unins000.exe', 'Rafiq.exe.bak', 'Rafiq.exe']),
      path.join(prefix, 'Rafiq.exe'),
    );
    assert.equal(findInstalledExe(prefix, ['Rafiq-1.7.1.exe']), path.join(prefix, 'Rafiq-1.7.1.exe'));
  });
});

test('installed exe discovery fails loudly on missing or ambiguous exes', () => {
  withTempDir((prefix) => {
    assert.throws(() => findInstalledExe(prefix, ['unins000.exe']), /no installed executable/);
    assert.throws(
      () => findInstalledExe(prefix, ['one.exe', 'two.exe']),
      /ambiguous installed executables/,
    );
  });
});

test('startup exit description flags a Rust panic by exit code 101', () => {
  const panic = startupExitDescription({ exited: true, code: 101, signal: null });
  assert.match(panic, /exited during startup/);
  assert.match(panic, /code 101/);
  assert.match(panic, /panic/i);

  const other = startupExitDescription({ exited: true, code: 1, signal: null });
  assert.match(other, /code 1/);
  assert.doesNotMatch(other, /panic/i);

  const signalled = startupExitDescription({ exited: true, code: null, signal: 'SIGKILL' });
  assert.match(signalled, /signal SIGKILL/);

  assert.equal(startupExitDescription({ exited: false, code: null, signal: null }), null);
  assert.equal(startupExitDescription(null), null);
});

test('failure diagnostics keep a bounded tail of the app log', () => {
  const lines = ['one', 'two', 'three', 'PANIC: boom'];
  assert.deepEqual(failureDiagnostics({ failure: 'bad', logLines: lines, count: 2 }), {
    failure: 'bad',
    tail: ['three', 'PANIC: boom'],
  });
  assert.deepEqual(failureDiagnostics({ failure: 'bad', logLines: [] }).tail, []);
});
