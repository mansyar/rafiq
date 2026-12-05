/**
 * Shared evidence-directory helpers for the native smokes.
 *
 * Keeping the directory name, `result.json` serialization and log file format
 * here makes every OS entry produce the same artifact layout.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Creates a timestamped evidence directory beneath `<root>/<baseDir>`.
 * The stamp is an ISO timestamp with `:` and `.` replaced by `-` so it is a
 * valid directory name on every host.
 *
 * @param {{root: string, baseDir: string, prefix?: string}} options
 * @returns {{dir: string, stamp: string}}
 */
export function createArtifactsDir({ root, baseDir, prefix = 'native-smoke' }) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.resolve(root, baseDir, `${prefix}-${stamp}`);
  mkdirSync(dir, { recursive: true });
  return { dir, stamp };
}

/**
 * Writes `result.json` with the same pretty-printed, newline-terminated shape
 * the smoke has always emitted.
 *
 * @param {string} artifactsDir
 * @param {unknown} result
 * @returns {string} Path to the written file.
 */
export function writeResultJson(artifactsDir, result) {
  const filePath = path.join(artifactsDir, 'result.json');
  writeFileSync(filePath, `${JSON.stringify(result, null, 2)}\n`);
  return filePath;
}

/**
 * Writes the captured log lines into the evidence directory.
 *
 * @param {string} artifactsDir
 * @param {string[]} lines
 * @param {string} [filename]
 * @returns {string} Path to the written file.
 */
export function writeLogFile(artifactsDir, lines, filename = 'native-smoke.log') {
  const filePath = path.join(artifactsDir, filename);
  writeFileSync(filePath, `${lines.join('\n')}\n`);
  return filePath;
}

/**
 * Keeps only the last `count` lines, for bounded log evidence on failure.
 *
 * @param {string[]} lines
 * @param {number} [count]
 * @returns {string[]}
 */
export function captureLogTail(lines, count = 50) {
  if (count === 0) return [];
  return lines.slice(-count);
}

/**
 * Copies a SQLite file into the evidence directory.
 *
 * @param {string} sourcePath
 * @param {string} artifactsDir
 * @param {string} filename
 * @returns {string} Path to the copy.
 */
export function copyDatabase(sourcePath, artifactsDir, filename) {
  const destination = path.join(artifactsDir, filename);
  copyFileSync(sourcePath, destination);
  return destination;
}
