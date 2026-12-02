#!/usr/bin/env node
/**
 * Changed-line coverage gate.
 *
 * Computes coverage of executable lines added by the current branch, compared
 * against an explicit base ref, for TypeScript (Vitest lcov) and Rust
 * (llvm-cov Cobertura). Pure parsing/decision helpers are exported so the
 * behaviour is covered by `node:test` without invoking git or the real reports.
 *
 * Rules (Phase 3 brief):
 *   - only added lines from `@@ ... +start,count @@` hunks count;
 *   - deletions, pure renames, and non-source paths are ignored;
 *   - test files and Rust `#[cfg(test)]` modules are ignored;
 *   - a changed source file absent from the report fails closed;
 *   - lines absent from a report are treated as non-executable;
 *   - the tray runtime file is excluded by hardcoded policy (manual boundary).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_THRESHOLD = 80;
export const TYPESCRIPT = 'typescript';
export const RUST = 'rust';

/**
 * GUI/tray wiring has no automatable hosted-runner path; tray behaviour stays a
 * documented manual exception (spec Out of Scope). This is deliberately not a
 * general escape hatch: only this exact path is exempt.
 */
const POLICY_EXCLUSIONS = new Set(['src-tauri/src/tray/runtime.rs']);
const POLICY_MESSAGE = 'excluded by policy: src-tauri/src/tray/runtime.rs (manual tray boundary)';

export function toPosix(value) {
  return String(value).replace(/\\/g, '/');
}

export function normalizeCoveragePath(raw, repoRoot = process.cwd()) {
  let value = toPosix(String(raw ?? '').trim());
  if (!value) return '';

  if (value.startsWith('file://')) value = value.slice('file://'.length);

  const root = toPosix(path.resolve(repoRoot)).replace(/\/+$/, '');
  if (value.toLowerCase().startsWith(`${root.toLowerCase()}/`)) {
    value = value.slice(root.length + 1);
  } else {
    for (const marker of ['src-tauri/', 'crates/', 'src/']) {
      if (value.startsWith(marker)) break;
      const index = value.indexOf(`/${marker}`);
      if (index !== -1) {
        value = value.slice(index + 1);
        break;
      }
    }
  }

  if (value.startsWith('./')) value = value.slice(2);
  while (value.startsWith('/')) value = value.slice(1);
  return value;
}

export function languageOf(filePath) {
  const value = toPosix(filePath);
  if (/^src\/.*\.(ts|tsx)$/.test(value)) return TYPESCRIPT;
  if (/^crates\/.*\.rs$/.test(value) || /^src-tauri\/src\/.*\.rs$/.test(value)) return RUST;
  return null;
}

export function isTestPath(filePath) {
  const value = toPosix(filePath);
  const base = value.slice(value.lastIndexOf('/') + 1);
  if (/\.(test|spec)\.[^/]+$/.test(base)) return true;
  return (
    value.startsWith('src/test/') ||
    value.startsWith('e2e/') ||
    value.startsWith('src-tauri/tests/') ||
    /^crates\/.*\/tests\//.test(value)
  );
}

function mergeHit(target, line, hits) {
  const previous = target.get(line);
  target.set(line, previous === undefined ? hits : Math.max(previous, hits));
}

export function parseLcov(text, repoRoot = process.cwd()) {
  const coverage = new Map();
  let current = null;

  for (const line of String(text).split(/\r?\n/)) {
    if (line.startsWith('SF:')) {
      const file = normalizeCoveragePath(line.slice(3), repoRoot);
      current = file || null;
      if (current && !coverage.has(current)) coverage.set(current, new Map());
      continue;
    }
    if (line === 'end_of_record') {
      current = null;
      continue;
    }
    if (!current) continue;

    const match = /^DA:(\d+),(\d+)/.exec(line.trim());
    if (!match) continue;
    mergeHit(coverage.get(current), Number(match[1]), Number(match[2]));
  }

  return coverage;
}

function decodeXml(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function attribute(attributes, name) {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(attributes);
  return match ? match[1] : null;
}

export function parseCobertura(xml, repoRoot = process.cwd()) {
  const coverage = new Map();
  const classPattern = /<class\b([^>]*)>([\s\S]*?)<\/class>/g;

  for (const classMatch of String(xml).matchAll(classPattern)) {
    const filename = attribute(classMatch[1], 'filename');
    if (!filename) continue;
    const file = normalizeCoveragePath(decodeXml(filename), repoRoot);
    if (!file) continue;
    if (!coverage.has(file)) coverage.set(file, new Map());
    const lines = coverage.get(file);

    for (const lineMatch of classMatch[2].matchAll(/<line\b([^>]*?)\/?>/g)) {
      const number = attribute(lineMatch[1], 'number');
      const hits = attribute(lineMatch[1], 'hits');
      if (number === null || hits === null) continue;
      mergeHit(lines, Number(number), Number(hits));
    }
  }

  return coverage;
}

function decodeGitPath(value) {
  let file = value;
  if (file.startsWith('"') && file.endsWith('"')) {
    try {
      file = JSON.parse(file);
    } catch {
      file = file.slice(1, -1);
    }
  }
  if (file.startsWith('b/')) file = file.slice(2);
  return file;
}

export function parseUnifiedDiff(text) {
  const files = new Map();
  let current = null;
  let newLine = 0;
  let inHunk = false;

  for (const line of String(text).split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      const raw = line.slice(4).replace(/\t.*$/, '').trim();
      if (raw === '/dev/null') {
        current = null;
        inHunk = false;
        continue;
      }
      current = decodeGitPath(raw);
      if (!files.has(current)) files.set(current, new Set());
      inHunk = false;
      continue;
    }
    if (line.startsWith('--- ')) continue;

    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      newLine = Number(hunk[1]);
      inHunk = current !== null;
      continue;
    }
    if (!inHunk) continue;

    if (line.startsWith('+')) {
      files.get(current).add(newLine);
      newLine += 1;
    } else if (line.startsWith('-')) {
      // Deletions do not consume a new-file line number.
    } else if (line.startsWith('\\')) {
      // "\ No newline at end of file".
    } else if (line.startsWith(' ') || line === '') {
      newLine += 1;
    } else {
      inHunk = false;
    }
  }

  return files;
}

function skipQuoted(source, start, quote) {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '\\') {
      index += 2;
      continue;
    }
    if (source[index] === quote) return index;
    index += 1;
  }
  return source.length - 1;
}

function rawStringEnd(source, start) {
  let index = start;
  if (source[index] === 'b') index += 1;
  if (source[index] !== 'r') return -1;
  index += 1;

  let hashes = 0;
  while (source[index] === '#') {
    hashes += 1;
    index += 1;
  }
  if (source[index] !== '"') return -1;
  index += 1;

  const terminator = `"${'#'.repeat(hashes)}`;
  const end = source.indexOf(terminator, index);
  return end === -1 ? source.length - 1 : end + terminator.length - 1;
}

function findMatchingBrace(source, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];

    if (char === '/' && source[index + 1] === '/') {
      const newline = source.indexOf('\n', index);
      if (newline === -1) return -1;
      index = newline;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      let commentDepth = 1;
      index += 2;
      while (index < source.length && commentDepth > 0) {
        if (source[index] === '/' && source[index + 1] === '*') {
          commentDepth += 1;
          index += 2;
          continue;
        }
        if (source[index] === '*' && source[index + 1] === '/') {
          commentDepth -= 1;
          index += 2;
          continue;
        }
        index += 1;
      }
      index -= 1;
      continue;
    }
    if (char === '"') {
      index = skipQuoted(source, index, '"');
      continue;
    }
    if (char === "'") {
      const literal = /^'(?:\\.|[^'\\])'/.exec(source.slice(index, index + 12));
      if (literal) index += literal[0].length - 1;
      continue;
    }
    if (char === 'r' || char === 'b') {
      const end = rawStringEnd(source, index);
      if (end !== -1) {
        index = end;
        continue;
      }
    }

    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function skipBlockComment(source, start) {
  let depth = 1;
  let index = start + 2;
  while (index < source.length && depth > 0) {
    if (source[index] === '/' && source[index + 1] === '*') {
      depth += 1;
      index += 2;
    } else if (source[index] === '*' && source[index + 1] === '/') {
      depth -= 1;
      index += 2;
    } else {
      index += 1;
    }
  }
  return depth === 0 ? index : -1;
}

/** Brace/bracket/string aware scan from `openIndex` to its matching delimiter. */
function matchDelimiter(source, openIndex, openChar, closeChar) {
  let depth = 0;
  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];
    if (char === '/' && source[index + 1] === '/') {
      const newline = source.indexOf('\n', index);
      if (newline === -1) return -1;
      index = newline;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      const end = skipBlockComment(source, index);
      if (end === -1) return -1;
      index = end - 1;
      continue;
    }
    if (char === '"') {
      index = skipQuoted(source, index, '"');
      continue;
    }
    if (char === "'") {
      const literal = /^'(?:\\.|[^'\\])'/.exec(source.slice(index, index + 12));
      if (literal) index += literal[0].length - 1;
      continue;
    }
    if (char === 'r' || char === 'b') {
      const end = rawStringEnd(source, index);
      if (end !== -1) {
        index = end;
        continue;
      }
    }
    if (char === openChar) depth += 1;
    else if (char === closeChar) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/**
 * Skips whitespace, blank lines, line/block/doc comments, and further
 * attributes so the item after a `#[cfg(test)]` attribute can be classified.
 */
function skipRustTrivia(source, start) {
  let index = start;
  while (index < source.length) {
    const char = source[index];
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r') {
      index += 1;
      continue;
    }
    if (char === '/' && source[index + 1] === '/') {
      const newline = source.indexOf('\n', index);
      if (newline === -1) return source.length;
      index = newline + 1;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      const end = skipBlockComment(source, index);
      if (end === -1) return source.length;
      index = end;
      continue;
    }
    if (
      char === '#' &&
      (source[index + 1] === '[' || (source[index + 1] === '!' && source[index + 2] === '['))
    ) {
      const open = source[index + 1] === '!' ? index + 2 : index + 1;
      const end = matchDelimiter(source, open, '[', ']');
      if (end === -1) return source.length;
      index = end + 1;
      continue;
    }
    break;
  }
  return index;
}

function readWord(source, index) {
  const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(index));
  return match ? { word: match[0], end: index + match[0].length } : null;
}

const SEMICOLON_ITEMS = new Set(['use', 'type', 'const', 'static', 'extern crate']);
const BODY_ITEMS = new Set(['fn', 'impl', 'trait', 'struct', 'enum', 'union']);

/**
 * Finds the keyword of the item after visibility/mutability modifiers. Returns
 * null when the shape is not understood so callers can fail closed.
 */
function skipItemModifiers(source, start) {
  let cursor = start;
  for (;;) {
    const word = readWord(source, cursor);
    if (!word) return null;

    if (word.word === 'pub') {
      cursor = skipRustTrivia(source, word.end);
      if (source[cursor] === '(') {
        const end = matchDelimiter(source, cursor, '(', ')');
        if (end === -1) return null;
        cursor = skipRustTrivia(source, end + 1);
      }
      continue;
    }
    if (word.word === 'unsafe' || word.word === 'async' || word.word === 'default') {
      cursor = skipRustTrivia(source, word.end);
      continue;
    }
    if (word.word === 'const') {
      const next = readWord(source, skipRustTrivia(source, word.end));
      if (next?.word === 'fn') {
        cursor = skipRustTrivia(source, word.end);
        continue;
      }
      return { keyword: 'const', end: word.end };
    }
    if (word.word === 'extern') {
      const next = readWord(source, skipRustTrivia(source, word.end));
      if (next?.word === 'crate') return { keyword: 'extern crate', end: next.end };
      return null;
    }
    return { keyword: word.word, end: word.end };
  }
}

/**
 * Scans an attributed item for its terminator. In `body` mode the first
 * depth-zero `{` is the body (unit structs/trait declarations end at `;`); in
 * `semicolon` mode braces are only nesting so a `const` initializer works.
 */
function findItemTerminator(source, start, mode) {
  let parens = 0;
  let brackets = 0;
  let braces = 0;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (char === '/' && source[index + 1] === '/') {
      const newline = source.indexOf('\n', index);
      if (newline === -1) return -1;
      index = newline;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      const end = skipBlockComment(source, index);
      if (end === -1) return -1;
      index = end - 1;
      continue;
    }
    if (char === '"') {
      index = skipQuoted(source, index, '"');
      continue;
    }
    if (char === "'") {
      const literal = /^'(?:\\.|[^'\\])'/.exec(source.slice(index, index + 12));
      if (literal) index += literal[0].length - 1;
      continue;
    }
    if (char === 'r' || char === 'b') {
      const end = rawStringEnd(source, index);
      if (end !== -1) {
        index = end;
        continue;
      }
    }

    if (char === '(') parens += 1;
    else if (char === ')') parens = Math.max(0, parens - 1);
    else if (char === '[') brackets += 1;
    else if (char === ']') brackets = Math.max(0, brackets - 1);
    else if (char === '{') {
      if (mode === 'body' && parens === 0 && brackets === 0 && braces === 0) return index;
      braces += 1;
    } else if (char === '}') {
      if (braces === 0) return -1;
      braces -= 1;
    } else if (char === ';' && parens === 0 && brackets === 0 && braces === 0) {
      return index;
    }
  }
  return -1;
}

/** End index of the single item an attribute is attached to, or null. */
function attributedItemEnd(source, start) {
  const signature = skipItemModifiers(source, start);
  if (!signature) return null;

  if (signature.keyword === 'mod') {
    const name = readWord(source, skipRustTrivia(source, signature.end));
    if (!name) return null;
    const braceIndex = skipRustTrivia(source, name.end);
    if (source[braceIndex] === ';') return braceIndex;
    if (source[braceIndex] !== '{') return null;
    return findMatchingBrace(source, braceIndex);
  }

  if (SEMICOLON_ITEMS.has(signature.keyword)) {
    return findItemTerminator(source, signature.end, 'semicolon');
  }
  if (BODY_ITEMS.has(signature.keyword)) {
    const terminator = findItemTerminator(source, signature.end, 'body');
    if (terminator === -1) return null;
    return source[terminator] === '{' ? findMatchingBrace(source, terminator) : terminator;
  }
  return null;
}

/**
 * Line numbers (1-based) belonging to `#[cfg(test)]` items. Only an
 * immediately following `mod <ident> {` is treated as a test module; any other
 * attributed item (`use`, helper `fn`, `static`, ...) excludes just that item so
 * production lines are never swallowed. Unknown shapes are left counted.
 */
export function rustTestLines(source) {
  const text = String(source);
  const lines = new Set();
  if (!text.includes('#[cfg(test)]')) return lines;

  const lineStarts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') lineStarts.push(index + 1);
  }
  const lineOf = (index) => {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (lineStarts[mid] <= index) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };

  for (const match of text.matchAll(/^[ \t]*#\[cfg\(test\)\]/gm)) {
    const itemStart = skipRustTrivia(text, match.index + match[0].length);
    const end = attributedItemEnd(text, itemStart);
    if (end === null || end === -1) continue;

    for (let line = lineOf(match.index); line <= lineOf(end); line += 1) lines.add(line);
  }

  return lines;
}

export function collectChangedLines(diffText, options = {}) {
  const { readSource = null, repoRoot = process.cwd() } = options;
  const parsed = parseUnifiedDiff(diffText);
  const changed = new Map();
  const excluded = [];

  for (const [rawPath, lines] of parsed) {
    const file = normalizeCoveragePath(rawPath, repoRoot);
    const language = languageOf(file);
    if (!language) continue;

    if (POLICY_EXCLUSIONS.has(file)) {
      if (!excluded.includes(file)) excluded.push(file);
      continue;
    }
    if (isTestPath(file)) continue;

    let effective = lines;
    if (language === RUST && readSource) {
      let source = '';
      try {
        source = String(readSource(file) ?? '');
      } catch {
        source = '';
      }
      if (source) {
        const testLines = rustTestLines(source);
        effective = new Set([...lines].filter((line) => !testLines.has(line)));
      }
    }

    if (effective.size === 0) continue;
    if (!changed.has(file)) changed.set(file, new Set());
    for (const line of effective) changed.get(file).add(line);
  }

  return { changed, excluded };
}

/**
 * New untracked source files are treated as wholly added so a local run cannot
 * skip an uncounted file. In CI the tree is clean and this is a no-op.
 */
export function addUntrackedFiles(changed, files, readSource, repoRoot = process.cwd()) {
  for (const raw of files) {
    const file = normalizeCoveragePath(raw, repoRoot);
    const language = languageOf(file);
    if (!language || POLICY_EXCLUSIONS.has(file) || isTestPath(file)) continue;

    let source = '';
    try {
      source = String(readSource(file) ?? '');
    } catch {
      continue;
    }
    if (!source) continue;

    const testLines = language === RUST ? rustTestLines(source) : new Set();
    if (!changed.has(file)) changed.set(file, new Set());

    const lineCount = source.split('\n').length;
    for (let line = 1; line <= lineCount; line += 1) {
      if (!testLines.has(line)) changed.get(file).add(line);
    }
  }
}

export function evaluateChangedCoverage({ changed, coverage = {}, threshold = DEFAULT_THRESHOLD }) {
  const languages = {
    [TYPESCRIPT]: [],
    [RUST]: [],
  };
  for (const file of changed.keys()) {
    const language = languageOf(file);
    if (language) languages[language].push(file);
  }

  const result = {
    ok: true,
    noRelevantChanges: changed.size === 0,
    threshold,
    languages: {},
    uncovered: [],
  };

  for (const language of [TYPESCRIPT, RUST]) {
    const files = languages[language].sort();
    const report = coverage[language] ?? null;
    const summary = {
      changedFiles: files.length,
      covered: 0,
      total: 0,
      percent: null,
      uncovered: [],
      missingReport: false,
    };

    if (files.length > 0 && !report) {
      summary.missingReport = true;
      result.ok = false;
      result.languages[language] = summary;
      continue;
    }

    const reportMap = report ?? new Map();
    for (const file of files) {
      const changedLines = [...changed.get(file)].sort((a, b) => a - b);
      const fileCoverage = reportMap.get(file);

      if (!fileCoverage) {
        // Fail closed: a changed source file with no entries at all is fully
        // uncovered, not silently treated as non-executable.
        for (const line of changedLines) summary.uncovered.push({ path: file, line });
        summary.total += changedLines.length;
        continue;
      }

      for (const line of changedLines) {
        if (!fileCoverage.has(line)) continue;
        summary.total += 1;
        if (fileCoverage.get(line) > 0) summary.covered += 1;
        else summary.uncovered.push({ path: file, line });
      }
    }

    if (summary.total > 0) summary.percent = (summary.covered * 100) / summary.total;
    if (summary.total > 0 && summary.covered * 100 < threshold * summary.total) {
      result.ok = false;
    }

    result.languages[language] = summary;
  }

  result.uncovered = [...result.languages[TYPESCRIPT].uncovered, ...result.languages[RUST].uncovered]
    .sort((a, b) => (a.path === b.path ? a.line - b.line : a.path.localeCompare(b.path)));

  return result;
}

export function parseArgs(argv) {
  const options = {
    base: null,
    lcov: 'coverage/frontend/lcov.info',
    cobertura: 'coverage/cobertura.xml',
    threshold: DEFAULT_THRESHOLD,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const equals = argument.indexOf('=');
    const name = equals === -1 ? argument : argument.slice(0, equals);
    const inline = equals === -1 ? null : argument.slice(equals + 1);

    if (!['--base', '--lcov', '--cobertura', '--threshold'].includes(name)) {
      throw new Error(`unknown argument: ${argument}`);
    }

    let value = inline;
    if (value === null) {
      value = argv[index + 1];
      index += 1;
    }
    if (value === undefined || value === '') throw new Error(`${name} requires a value`);

    if (name === '--base') options.base = value;
    else if (name === '--lcov') options.lcov = value;
    else if (name === '--cobertura') options.cobertura = value;
    else {
      const threshold = Number(value);
      if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
        throw new Error(`--threshold must be between 0 and 100, got: ${value}`);
      }
      options.threshold = threshold;
    }
  }

  return options;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function readReport(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`could not read ${file}: ${error.message}`);
  }
}

function printSummary(label, summary, reportPath) {
  if (summary.changedFiles === 0) return;
  if (summary.missingReport) {
    console.error(`${label}: changed lines present but report is missing (${reportPath})`);
    return;
  }
  if (summary.total === 0) {
    console.log(`${label}: 0 executable changed lines`);
    return;
  }
  console.log(
    `${label}: ${summary.covered}/${summary.total} covered (${summary.percent.toFixed(1)}%)`,
  );
}

function main(argv) {
  try {
    const options = parseArgs(argv);
    if (!options.base) throw new Error('--base <ref> is required');

    const cwd = process.cwd();
    let base;
    try {
      base = git(['rev-parse', '--verify', `${options.base}^{commit}`], cwd).trim();
    } catch {
      throw new Error(`could not resolve base ref: ${options.base}`);
    }

    const readSource = (file) => {
      const full = path.resolve(cwd, file);
      return existsSync(full) ? readFileSync(full, 'utf8') : '';
    };

    // Committed branch delta (merge-base..HEAD) plus the working tree, so a
    // local negative control added after HEAD is still evaluated.
    const committed = git(['diff', '--find-renames', '--unified=0', `${base}...HEAD`], cwd);
    const worktree = git(['diff', '--find-renames', '--unified=0', 'HEAD'], cwd);

    const committedChanges = collectChangedLines(committed, { readSource, repoRoot: cwd });
    const worktreeChanges = collectChangedLines(worktree, { readSource, repoRoot: cwd });

    const changed = new Map();
    for (const { changed: source } of [committedChanges, worktreeChanges]) {
      for (const [file, lines] of source) {
        if (!changed.has(file)) changed.set(file, new Set());
        for (const line of lines) changed.get(file).add(line);
      }
    }

    const excluded = [...new Set([...committedChanges.excluded, ...worktreeChanges.excluded])];
    if (excluded.includes('src-tauri/src/tray/runtime.rs')) console.log(POLICY_MESSAGE);

    let untracked = [];
    try {
      untracked = git(['ls-files', '--others', '--exclude-standard'], cwd)
        .split(/\r?\n/)
        .filter(Boolean);
    } catch {
      untracked = [];
    }
    addUntrackedFiles(changed, untracked, readSource, cwd);

    const lcovPath = path.resolve(cwd, options.lcov);
    const coberturaPath = path.resolve(cwd, options.cobertura);
    const lcov = existsSync(lcovPath) ? parseLcov(readReport(lcovPath), cwd) : null;
    const cobertura = existsSync(coberturaPath) ? parseCobertura(readReport(coberturaPath), cwd) : null;

    const evaluation = evaluateChangedCoverage({
      changed,
      coverage: { [TYPESCRIPT]: lcov, [RUST]: cobertura },
      threshold: options.threshold,
    });

    if (evaluation.noRelevantChanges) {
      console.log(`Changed-line coverage: PASS - no coverage-relevant changes (threshold ${options.threshold}%)`);
      return 0;
    }

    console.log(
      `Changed-line coverage (threshold ${options.threshold}%, base ${options.base})`,
    );
    printSummary('TypeScript', evaluation.languages[TYPESCRIPT], options.lcov);
    printSummary('Rust', evaluation.languages[RUST], options.cobertura);

    if (!evaluation.ok) {
      console.error('Changed-line coverage: FAIL - changed executable lines below threshold');
      for (const item of evaluation.uncovered) console.error(`  ${item.path}:${item.line}`);
      return 1;
    }

    console.log('Changed-line coverage: PASS');
    return 0;
  } catch (error) {
    console.error(`Changed-line coverage: ERROR - ${error.message}`);
    return 1;
  }
}

const entryPoint = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entryPoint === import.meta.url) process.exitCode = main(process.argv.slice(2));
