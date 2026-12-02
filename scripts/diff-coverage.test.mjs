import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  addUntrackedFiles,
  collectChangedLines,
  evaluateChangedCoverage,
  normalizeCoveragePath,
  parseCobertura,
  parseLcov,
  parseUnifiedDiff,
  rustTestLines,
} from './diff-coverage.mjs';

const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'diff-coverage.mjs');

function newFileDiff(file, lines) {
  return [
    `diff --git a/${file} b/${file}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${file}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((line) => `+${line}`),
    '',
  ].join('\n');
}

function addedHunk(file, start, added, context = []) {
  return [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -${start},${context.length} +${start},${context.length + added.length} @@`,
    ...context.map((line) => ` ${line}`),
    ...added.map((line) => `+${line}`),
    '',
  ].join('\n');
}

function coverageFor(file, lines) {
  return new Map([[file, new Map(lines.map(([line, hits]) => [line, hits]))]]);
}

test('normalizes Windows and POSIX paths to repo-relative POSIX', () => {
  assert.equal(normalizeCoveragePath('C:\\repo\\src\\a.ts', 'C:/repo'), 'src/a.ts');
  assert.equal(normalizeCoveragePath('C:/repo/src/b.tsx', 'C:\\repo'), 'src/b.tsx');
  assert.equal(normalizeCoveragePath('/home/runner/work/x/x/src/c.ts', '/home/runner/work/x/x'), 'src/c.ts');
  assert.equal(normalizeCoveragePath('src/d.ts', 'C:/repo'), 'src/d.ts');
  assert.equal(normalizeCoveragePath('/home/runner/work/x/x/src-tauri/src/lib.rs'), 'src-tauri/src/lib.rs');
  assert.equal(normalizeCoveragePath('C:\\repo\\crates\\rafiq-core\\src\\lib.rs', 'C:/repo'), 'crates/rafiq-core/src/lib.rs');
});

test('parses lcov records with Windows and POSIX paths', () => {
  const lcov = [
    'TN:',
    'SF:C:\\repo\\src\\a.ts',
    'DA:1,1',
    'DA:2,0',
    'end_of_record',
    'SF:src/b.tsx',
    'DA:3,4',
    'end_of_record',
  ].join('\n');

  const parsed = parseLcov(lcov, 'C:/repo');
  assert.deepEqual([...parsed.keys()], ['src/a.ts', 'src/b.tsx']);
  assert.equal(parsed.get('src/a.ts').get(1), 1);
  assert.equal(parsed.get('src/a.ts').get(2), 0);
  assert.equal(parsed.get('src/b.tsx').get(3), 4);
});

test('parses Cobertura classes and lines with Windows paths', () => {
  const xml = `<coverage>
    <packages><package><classes>
      <class filename="src\\a.ts" line-rate="0.5"><lines>
        <line number="1" hits="1"/>
        <line hits="0" number="2"/>
      </lines></class>
      <class filename="src-tauri/src/lib.rs"><lines>
        <line number="9" hits="2"/>
      </lines></class>
    </classes></package></packages>
  </coverage>`;

  const parsed = parseCobertura(xml, 'C:/repo');
  assert.equal(parsed.get('src/a.ts').get(1), 1);
  assert.equal(parsed.get('src/a.ts').get(2), 0);
  assert.equal(parsed.get('src-tauri/src/lib.rs').get(9), 2);
});

test('parses added lines across multiple hunks and ignores deletions', () => {
  const diff = [
    'diff --git a/src/a.ts b/src/a.ts',
    '--- a/src/a.ts',
    '+++ b/src/a.ts',
    '@@ -1,2 +1,3 @@',
    ' const kept = 1;',
    '-const removed = 2;',
    '+const added = 3;',
    ' const tail = 4;',
    '@@ -20,0 +22,2 @@',
    '+const later = 5;',
    '+const later2 = 6;',
    '',
  ].join('\n');

  assert.deepEqual([...parseUnifiedDiff(diff).get('src/a.ts')], [2, 22, 23]);
});

test('ignores a pure rename and evaluates a changed rename at the new path', () => {
  const pureRename = [
    'diff --git a/src/old.ts b/src/new.ts',
    'similarity index 100%',
    'rename from src/old.ts',
    'rename to src/new.ts',
    '',
  ].join('\n');

  const changedRename = [
    'diff --git a/src/old.ts b/src/new.ts',
    'similarity index 90%',
    'rename from src/old.ts',
    'rename to src/new.ts',
    '--- a/src/old.ts',
    '+++ b/src/new.ts',
    '@@ -1,0 +2,1 @@',
    '+export const added = 1;',
    '',
  ].join('\n');

  assert.equal(parseUnifiedDiff(pureRename).size, 0);

  const parsed = parseUnifiedDiff(changedRename);
  assert.deepEqual([...parsed.keys()], ['src/new.ts']);
  assert.deepEqual([...parsed.get('src/new.ts')], [2]);
});

test('ignores deletions and /dev/null targets', () => {
  const diff = [
    'diff --git a/src/gone.ts b/src/gone.ts',
    'deleted file mode 100644',
    '--- a/src/gone.ts',
    '+++ /dev/null',
    '@@ -1,2 +0,0 @@',
    '-const a = 1;',
    '-const b = 2;',
    'diff --git a/src/keep.ts b/src/keep.ts',
    '--- a/src/keep.ts',
    '+++ b/src/keep.ts',
    '@@ -1,1 +1,1 @@',
    '-const old = 1;',
    '+const fresh = 1;',
    '',
  ].join('\n');

  const parsed = parseUnifiedDiff(diff);
  assert.equal(parsed.has('src/gone.ts'), false);
  assert.deepEqual([...parsed.get('src/keep.ts')], [1]);
});

test('ignores test files across TypeScript, Rust, and e2e locations', () => {
  const diff = [
    newFileDiff('src/a.test.ts', ['it("works", () => {});']),
    newFileDiff('src/features/b.spec.tsx', ['it("works", () => {});']),
    newFileDiff('src/test/helpers.ts', ['export const helper = 1;']),
    newFileDiff('e2e/smoke.ts', ['export const smoke = 1;']),
    newFileDiff('src-tauri/tests/smoke.rs', ['fn smoke() {}']),
    newFileDiff('crates/rafiq-core/tests/it.rs', ['fn it() {}']),
  ].join('');

  const { changed } = collectChangedLines(diff);
  assert.equal(changed.size, 0);
});

test('ignores Rust lines inside #[cfg(test)] modules', () => {
  const source = [
    'pub fn live() {',
    '    helper();',
    '}',
    '',
    '#[cfg(test)]',
    'mod tests {',
    '    #[test]',
    '    fn works() {',
    '        let brace = "}";',
    '        assert!(true);',
    '    }',
    '}',
    '',
  ].join('\n');

  const testLines = rustTestLines(source);
  assert.equal(testLines.has(5), true);
  assert.equal(testLines.has(9), true);
  assert.equal(testLines.has(12), true);
  assert.equal(testLines.has(1), false);

  const { changed } = collectChangedLines(newFileDiff('src-tauri/src/probe.rs', source.split('\n')), {
    readSource: () => source,
  });
  const lines = changed.get('src-tauri/src/probe.rs');
  assert.equal(lines.has(1), true);
  assert.equal(lines.has(9), false);
  assert.equal(lines.has(12), false);
});

test('excludes a test-only use without swallowing live production lines', () => {
  const source = [
    '#[cfg(test)]',
    'use std::sync::Mutex;',
    'pub fn live_production() -> u32 { 7 }',
    '#[cfg(test)]',
    'mod tests { #[test] fn t() {} }',
    '',
  ].join('\n');

  const testLines = rustTestLines(source);
  assert.equal(testLines.has(2), true, 'the attributed use must be test-only');
  assert.equal(testLines.has(3), false, 'live production must stay counted');
  assert.equal(testLines.has(4), true, 'the tests module attribute must be test-only');
  assert.equal(testLines.has(5), true, 'the tests module body must be test-only');

  const { changed } = collectChangedLines(newFileDiff('src-tauri/src/probe.rs', source.split('\n')), {
    readSource: () => source,
  });
  const lines = changed.get('src-tauri/src/probe.rs');
  assert.equal(lines.has(3), true);
  assert.equal(lines.has(2), false);
  assert.equal(lines.has(5), false);
});

test('excludes only an attributed helper body, including pub(crate) items', () => {
  const source = [
    '#[cfg(test)]',
    "pub(crate) fn helper() -> &'static str {",
    '    let brace = "}";',
    '    brace',
    '}',
    'pub fn live() -> u32 { 7 }',
    '',
  ].join('\n');

  const testLines = rustTestLines(source);
  assert.equal(testLines.has(1), true);
  assert.equal(testLines.has(3), true);
  assert.equal(testLines.has(5), true);
  assert.equal(testLines.has(6), false);
});

test('ignores Markdown, JSON, and workflow changes', () => {
  const diff = [
    newFileDiff('README.md', ['# Docs']),
    newFileDiff('package.json', ['{"name":"rafiq"}']),
    newFileDiff('.github/workflows/ci.yml', ['name: CI']),
  ].join('');

  assert.equal(collectChangedLines(diff).changed.size, 0);
});

test('fails closed when a new source file has no coverage entries', () => {
  const { changed } = collectChangedLines(newFileDiff('src/coverage-probe.ts', ['export const probe = 1;']));
  const result = evaluateChangedCoverage({
    changed,
    coverage: { typescript: new Map(), rust: new Map() },
  });

  assert.equal(result.ok, false);
  assert.equal(result.languages.typescript.total, 1);
  assert.deepEqual(result.languages.typescript.uncovered, [{ path: 'src/coverage-probe.ts', line: 1 }]);
});

test('passes a covered change and fails an uncovered change', () => {
  const { changed } = collectChangedLines(addedHunk('src/feature.ts', 5, ['export const value = 1;']));

  const covered = evaluateChangedCoverage({
    changed,
    coverage: { typescript: coverageFor('src/feature.ts', [[5, 1]]), rust: new Map() },
  });
  assert.equal(covered.ok, true);
  assert.equal(covered.languages.typescript.percent, 100);

  const uncovered = evaluateChangedCoverage({
    changed,
    coverage: { typescript: coverageFor('src/feature.ts', [[5, 0]]), rust: new Map() },
  });
  assert.equal(uncovered.ok, false);
  assert.deepEqual(uncovered.uncovered, [{ path: 'src/feature.ts', line: 5 }]);
});

test('treats lines absent from an existing report as non-executable', () => {
  const { changed } = collectChangedLines(
    addedHunk('src/feature.ts', 5, ['export const a = 1;', 'export const b = 2;']),
  );
  const result = evaluateChangedCoverage({
    changed,
    coverage: { typescript: coverageFor('src/feature.ts', [[6, 1]]), rust: new Map() },
  });

  assert.equal(result.ok, true);
  assert.equal(result.languages.typescript.total, 1);
  assert.equal(result.languages.typescript.covered, 1);
});

test('passes at exactly 80% and fails at 79.9%', () => {
  const lines = Array.from({ length: 1000 }, (_, index) => index + 1);
  const changed = new Map([['src/ratio.ts', new Set(lines)]]);
  const coverage = coverageFor(
    'src/ratio.ts',
    lines.map((line) => [line, line <= 800 ? 1 : 0]),
  );

  const boundary = evaluateChangedCoverage({ changed, coverage: { typescript: coverage, rust: new Map() } });
  assert.equal(boundary.ok, true);
  assert.equal(boundary.languages.typescript.percent, 80);

  const below = coverageFor(
    'src/ratio.ts',
    lines.map((line) => [line, line <= 799 ? 1 : 0]),
  );
  const failing = evaluateChangedCoverage({ changed, coverage: { typescript: below, rust: new Map() } });
  assert.equal(failing.ok, false);
  assert.equal(failing.languages.typescript.percent, 79.9);
});

test('applies the tray policy exclusion only to the exact runtime path', () => {
  const runtime = collectChangedLines(
    newFileDiff('src-tauri/src/tray/runtime.rs', ['pub fn init() {}']),
  );
  assert.deepEqual(runtime.excluded, ['src-tauri/src/tray/runtime.rs']);
  assert.equal(runtime.changed.size, 0);

  const other = collectChangedLines(
    newFileDiff('src-tauri/src/tray/runtime_extra.rs', ['pub fn extra() {}']),
    { readSource: () => '' },
  );
  assert.deepEqual(other.excluded, []);
  assert.equal(other.changed.has('src-tauri/src/tray/runtime_extra.rs'), true);
});

test('passes with no changed lines and an explicit message', () => {
  const result = evaluateChangedCoverage({ changed: new Map(), coverage: {} });
  assert.equal(result.ok, true);
  assert.equal(result.noRelevantChanges, true);
});

test('fails when a language has changed lines but its report is missing', () => {
  const { changed } = collectChangedLines(addedHunk('src/feature.ts', 1, ['export const value = 1;']));
  const result = evaluateChangedCoverage({
    changed,
    coverage: { typescript: null, rust: new Map() },
  });

  assert.equal(result.ok, false);
  assert.equal(result.languages.typescript.missingReport, true);
});

test('does not require a report for a language with no changed lines', () => {
  const { changed } = collectChangedLines(addedHunk('src/feature.ts', 1, ['export const value = 1;']));
  const result = evaluateChangedCoverage({
    changed,
    coverage: { typescript: coverageFor('src/feature.ts', [[1, 1]]), rust: null },
  });

  assert.equal(result.ok, true);
  assert.equal(result.languages.rust.missingReport, false);
});

test('includes untracked source files as wholly added', () => {
  const source = 'export const probe = 1;\nexport const probe2 = 2;\n';
  const changed = new Map();
  addUntrackedFiles(changed, ['src/coverage-probe.ts', 'README.md'], () => source);

  assert.deepEqual([...changed.keys()], ['src/coverage-probe.ts']);
  assert.deepEqual([...changed.get('src/coverage-probe.ts')], [1, 2, 3]);
});

test('CLI passes a clean repository with the no-relevant-changes message', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'diff-coverage-'));
  try {
    const git = (args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8' });
    git(['init']);
    writeFileSync(path.join(directory, 'README.md'), '# Fixture\n');
    git(['add', 'README.md']);
    git([
      '-c',
      'user.email=test@example.com',
      '-c',
      'user.name=Test',
      'commit',
      '-m',
      'fixture',
    ]);

    const result = spawnSync(process.execPath, [scriptPath, '--base', 'HEAD'], {
      cwd: directory,
      encoding: 'utf8',
    });

    assert.equal(result.status, 0);
    assert.match(result.stdout, /no coverage-relevant changes/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
