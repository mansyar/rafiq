#!/usr/bin/env node
/**
 * Severity-aware Cargo advisory gate.
 *
 * `cargo audit --json` does not emit a `severity` field for advisories that do
 * not define one; the RustSec database instead carries a `cvss` vector. To keep
 * the gate faithful to the advisory data we:
 *
 *   1. use `advisory.severity` when present,
 *   2. otherwise derive a base score from `advisory.cvss`,
 *   3. otherwise treat the severity as unknown.
 *
 * CVSS v3.x vectors are scored with the official base formula. CVSS v4.0
 * vectors are mapped onto the v3.1 formula (UI:P/A -> UI:R, and a Subsequent
 * System impact -> Scope Changed) to place the advisory in a severity band;
 * this is deliberately conservative and is only used for banding, never for
 * reporting a numeric CVSS score as authoritative.
 *
 * High, critical, and unknown severities are blocking. Medium and low are
 * reported without failing.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SEVERITY_ALIASES = new Map([
  ['none', 'none'],
  ['info', 'low'],
  ['informational', 'low'],
  ['low', 'low'],
  ['medium', 'medium'],
  ['moderate', 'medium'],
  ['high', 'high'],
  ['critical', 'critical'],
]);

const BLOCKING_SEVERITIES = new Set(['high', 'critical', 'unknown']);
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'none', 'unknown'];

const AV = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
const AC = { L: 0.77, H: 0.44 };
const UI = { N: 0.85, R: 0.62 };
const CIA = { H: 0.56, L: 0.22, N: 0 };
const PR_UNCHANGED = { N: 0.85, L: 0.62, H: 0.27 };
const PR_CHANGED = { N: 0.85, L: 0.68, H: 0.5 };

export function normalizeSeverity(value) {
  if (typeof value !== 'string') return 'unknown';
  return SEVERITY_ALIASES.get(value.trim().toLowerCase()) ?? 'unknown';
}

function severityForScore(score) {
  if (score === 0) return 'none';
  if (score < 4) return 'low';
  if (score < 7) return 'medium';
  if (score < 9) return 'high';
  return 'critical';
}

function roundUpOneDecimal(value) {
  return Math.ceil(value * 10 + 1e-9) / 10;
}

function parseVector(vector) {
  if (typeof vector !== 'string') return null;
  const [version, ...parts] = vector.trim().split('/');
  if (version !== 'CVSS:3.0' && version !== 'CVSS:3.1' && version !== 'CVSS:4.0') return null;

  const metrics = new Map();
  for (const part of parts) {
    const [key, value] = part.split(':');
    if (!key || !value || metrics.has(key)) return null;
    metrics.set(key, value);
  }
  return { version, metrics };
}

function scoringInput(parsed) {
  const m = parsed.metrics;
  if (parsed.version === 'CVSS:4.0') {
    return {
      av: m.get('AV'),
      ac: m.get('AC'),
      pr: m.get('PR'),
      ui: m.get('UI') === 'N' ? 'N' : ['P', 'A'].includes(m.get('UI')) ? 'R' : undefined,
      scopeChanged: ['SC', 'SI', 'SA'].some((key) => {
        const value = m.get(key);
        return value === 'L' || value === 'H';
      }),
      c: m.get('VC'),
      i: m.get('VI'),
      a: m.get('VA'),
    };
  }

  return {
    av: m.get('AV'),
    ac: m.get('AC'),
    pr: m.get('PR'),
    ui: m.get('UI'),
    scopeChanged: m.get('S') === 'C',
    c: m.get('C'),
    i: m.get('I'),
    a: m.get('A'),
  };
}

export function cvssBaseScore(vector) {
  const parsed = parseVector(vector);
  if (!parsed) return null;

  const input = scoringInput(parsed);
  const av = AV[input.av];
  const ac = AC[input.ac];
  const prTable = input.scopeChanged ? PR_CHANGED : PR_UNCHANGED;
  const pr = prTable[input.pr];
  const ui = UI[input.ui];
  const c = CIA[input.c];
  const i = CIA[input.i];
  const a = CIA[input.a];
  if ([av, ac, pr, ui, c, i, a].some((value) => value === undefined)) return null;

  const iss = 1 - (1 - c) * (1 - i) * (1 - a);
  const impact = input.scopeChanged
    ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15
    : 6.42 * iss;
  if (impact <= 0) return 0;

  const exploitability = 8.22 * av * ac * pr * ui;
  const combined = impact + exploitability;
  const base = input.scopeChanged ? Math.min(1.08 * combined, 10) : Math.min(combined, 10);
  return roundUpOneDecimal(base);
}

export function resolveSeverity(advisory) {
  const explicit = normalizeSeverity(advisory?.severity);
  if (explicit !== 'unknown') return explicit;

  const score = cvssBaseScore(advisory?.cvss);
  if (score === null) return 'unknown';
  return severityForScore(score);
}

function countSeverities(findings) {
  const counts = Object.fromEntries(SEVERITY_ORDER.map((severity) => [severity, 0]));
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}

function syntheticFinding(id, title) {
  return { package: '(report)', id, title, severity: 'unknown', cvss: null };
}

export function evaluateCargoAudit(report) {
  const vulnerabilities = report?.vulnerabilities;
  if (!vulnerabilities || !Array.isArray(vulnerabilities.list)) {
    throw new Error('cargo audit report is missing vulnerabilities.list');
  }

  const findings = vulnerabilities.list.map((entry) => {
    const advisory = entry?.advisory;
    if (!advisory || typeof advisory !== 'object') {
      throw new Error('cargo audit entry is missing advisory data');
    }
    return {
      package: String(advisory.package ?? '(unknown package)'),
      id: String(advisory.id ?? '(no advisory id)'),
      title: String(advisory.title ?? '(no title)'),
      severity: resolveSeverity(advisory),
      cvss: typeof advisory.cvss === 'string' ? advisory.cvss : null,
    };
  });

  const declaredCount = Number.isInteger(vulnerabilities.count) ? vulnerabilities.count : null;
  if (vulnerabilities.found === true && findings.length === 0) {
    findings.push(
      syntheticFinding(
        'cargo-audit-report',
        'cargo audit reported vulnerabilities but listed none; refusing to pass',
      ),
    );
  } else if (declaredCount !== null && declaredCount !== findings.length) {
    findings.push(
      syntheticFinding(
        'cargo-audit-report',
        `cargo audit declared ${declaredCount} vulnerabilities but listed ${findings.length}; refusing to pass`,
      ),
    );
  }

  const counts = countSeverities(findings);
  const blocking = findings.filter((finding) => BLOCKING_SEVERITIES.has(finding.severity));
  return { findings, counts, blocking, ok: blocking.length === 0 };
}

export function formatFinding(finding) {
  const cvss = finding.cvss ? ` (${finding.cvss})` : '';
  return `[${finding.severity}] ${finding.package} ${finding.id} - ${finding.title}${cvss}`;
}

function runCargoAudit() {
  const result = spawnSync('cargo', ['audit', '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw new Error(`could not run cargo audit: ${result.error.message}`);

  const stdout = (result.stdout ?? '').trim();
  if (!stdout) {
    const stderr = (result.stderr ?? '').trim();
    throw new Error(`cargo audit produced no JSON (exit ${result.status}): ${stderr || 'no output'}`);
  }
  return stdout;
}

function readReport(fixturePath) {
  if (!fixturePath) return JSON.parse(runCargoAudit());
  try {
    return JSON.parse(readFileSync(fixturePath, 'utf8'));
  } catch (error) {
    throw new Error(`could not read fixture ${fixturePath}: ${error.message}`);
  }
}

function main() {
  try {
    const report = readReport(process.argv[2]);
    const { findings, counts, blocking, ok } = evaluateCargoAudit(report);
    const total = findings.length;

    console.log(
      `Cargo audit: ${total} ${total === 1 ? 'vulnerability' : 'vulnerabilities'} ` +
        `(critical ${counts.critical}, high ${counts.high}, medium ${counts.medium}, ` +
        `low ${counts.low}, none ${counts.none}, unknown ${counts.unknown})`,
    );
    for (const finding of findings) console.log(`  ${formatFinding(finding)}`);

    if (!ok) {
      console.error(
        `Cargo audit gate: FAIL - ${blocking.length} blocking ` +
          `${blocking.length === 1 ? 'advisory' : 'advisories'} ` +
          '(high, critical, or unknown severity).',
      );
      process.exit(1);
    }

    console.log('Cargo audit gate: PASS - no high, critical, or unknown-severity advisories.');
  } catch (error) {
    console.error(`Cargo audit gate: ERROR - ${error.message}`);
    process.exit(1);
  }
}

const entryPoint = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entryPoint === import.meta.url) main();
