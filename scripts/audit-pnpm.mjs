#!/usr/bin/env node
/**
 * Severity-aware npm/pnpm advisory gate.
 *
 * `pnpm audit --json` emits either the legacy `advisories` map or the npm v7
 * `vulnerabilities` map plus `metadata.vulnerabilities` counts. Both shapes are
 * parsed defensively:
 *
 *   - `advisories` is authoritative when it has entries,
 *   - otherwise `vulnerabilities` is used,
 *   - metadata counts are cross-checked against the parsed findings so a
 *     truncated or unrecognised report cannot silently pass.
 *
 * High, critical, and unknown severities are blocking. Medium (including the
 * legacy "moderate" label), low, and info are reported without failing.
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

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeSeverity(value) {
  if (typeof value !== 'string') return 'unknown';
  return SEVERITY_ALIASES.get(value.trim().toLowerCase()) ?? 'unknown';
}

function countSeverities(findings) {
  const counts = Object.fromEntries(SEVERITY_ORDER.map((severity) => [severity, 0]));
  for (const finding of findings) counts[finding.severity] += 1;
  return counts;
}

function advisoryFindings(advisories) {
  return Object.entries(advisories).map(([key, advisory]) => {
    if (!isRecord(advisory)) {
      throw new Error(`pnpm audit advisory ${key} is not an object`);
    }
    return {
      package: String(advisory.module_name ?? advisory.name ?? key),
      id: String(advisory.github_advisory_id ?? advisory.id ?? key),
      title: String(advisory.title ?? '(no title)'),
      severity: normalizeSeverity(advisory.severity),
      url: typeof advisory.url === 'string' ? advisory.url : null,
    };
  });
}

function vulnerabilityFindings(vulnerabilities) {
  const findings = [];

  for (const [name, vulnerability] of Object.entries(vulnerabilities)) {
    if (!isRecord(vulnerability)) {
      throw new Error(`pnpm audit vulnerability ${name} is not an object`);
    }

    const via = Array.isArray(vulnerability.via) ? vulnerability.via : [];
    const advisoryVia = via.filter(isRecord);
    const severity = normalizeSeverity(vulnerability.severity);

    if (advisoryVia.length === 0) {
      findings.push({
        package: name,
        id: name,
        title: `${name} has a known vulnerability`,
        severity,
        url: null,
      });
      continue;
    }

    for (const advisory of advisoryVia) {
      findings.push({
        package: name,
        id: String(advisory.github_advisory_id ?? advisory.source ?? advisory.url ?? name),
        title: String(advisory.title ?? `${name} has a known vulnerability`),
        severity: normalizeSeverity(advisory.severity ?? vulnerability.severity),
        url: typeof advisory.url === 'string' ? advisory.url : null,
      });
    }
  }

  return findings;
}

/**
 * `metadata.vulnerabilities` also carries non-severity counters (npm v7 adds
 * `total`). Those are ignored only when an advisory map is present: there they
 * are redundant with the parsed findings, and `metadataGapCount` still fails
 * closed on any declared high/critical count. When no advisory map is present
 * at all, `evaluatePnpmAudit` rejects every positive counter before this set is
 * consulted, so a truncated metadata-only report cannot pass.
 */
const METADATA_NON_SEVERITY_KEYS = new Set([
  'total',
  'dependencies',
  'devdependencies',
  'optionaldependencies',
  'peerdependencies',
  'proddependencies',
]);

function positiveMetadataGapCount(report) {
  const metadata = report.metadata?.vulnerabilities;
  if (!isRecord(metadata)) return null;

  for (const [key, rawCount] of Object.entries(metadata)) {
    if (typeof rawCount !== 'number' || rawCount <= 0) continue;
    return { key, declared: rawCount };
  }

  return null;
}

function metadataGapCount(report, findings) {
  const metadata = report.metadata?.vulnerabilities;
  if (!isRecord(metadata)) return null;

  const parsed = new Map();
  for (const finding of findings) {
    parsed.set(finding.severity, (parsed.get(finding.severity) ?? 0) + 1);
  }

  for (const [key, rawCount] of Object.entries(metadata)) {
    if (typeof rawCount !== 'number' || rawCount <= 0) continue;
    if (METADATA_NON_SEVERITY_KEYS.has(key.trim().toLowerCase())) continue;
    const severity = normalizeSeverity(key);
    if (severity === 'unknown') return { key, declared: rawCount, parsed: 0 };
    if (severity !== 'high' && severity !== 'critical') continue;
    if (rawCount > (parsed.get(severity) ?? 0)) {
      return { key, declared: rawCount, parsed: parsed.get(severity) ?? 0 };
    }
  }

  return null;
}

export function evaluatePnpmAudit(report) {
  if (!isRecord(report)) throw new Error('pnpm audit report is not an object');
  if (report.error) {
    const summary =
      typeof report.error === 'object' && report.error !== null && 'summary' in report.error
        ? report.error.summary
        : JSON.stringify(report.error);
    throw new Error(`pnpm audit failed: ${summary}`);
  }

  let findings = [];

  if (report.advisories !== undefined) {
    if (!isRecord(report.advisories)) {
      throw new Error('pnpm audit report has an invalid advisories field');
    }
    if (Object.keys(report.advisories).length > 0) {
      findings = advisoryFindings(report.advisories);
    }
  }

  if (findings.length === 0 && report.vulnerabilities !== undefined) {
    if (!isRecord(report.vulnerabilities)) {
      throw new Error('pnpm audit report has an invalid vulnerabilities field');
    }
    findings = vulnerabilityFindings(report.vulnerabilities);
  }

  const metadataCounts = report.metadata?.vulnerabilities;
  const recognised =
    report.advisories !== undefined ||
    report.vulnerabilities !== undefined ||
    (isRecord(metadataCounts) && Object.keys(metadataCounts).length > 0);
  if (!recognised) throw new Error('unrecognised pnpm audit report');

  const hasAdvisoryMap =
    report.advisories !== undefined || report.vulnerabilities !== undefined;
  if (!hasAdvisoryMap) {
    const metadataOnlyGap = positiveMetadataGapCount(report);
    if (metadataOnlyGap) {
      throw new Error(
        `pnpm audit metadata-only report declares ${metadataOnlyGap.declared} ` +
          `${metadataOnlyGap.key} vulnerabilities with no advisory details; refusing to pass`,
      );
    }
  }

  const gap = metadataGapCount(report, findings);
  if (gap) {
    findings.push({
      package: '(metadata)',
      id: 'pnpm-audit-metadata',
      title: `metadata reports ${gap.declared} ${gap.key} vulnerabilities but only ${gap.parsed} were parsed; refusing to pass`,
      severity: 'unknown',
      url: null,
    });
  }

  const counts = countSeverities(findings);
  const blocking = findings.filter((finding) => BLOCKING_SEVERITIES.has(finding.severity));
  return { findings, counts, blocking, ok: blocking.length === 0 };
}

export function formatFinding(finding) {
  const url = finding.url ? ` (${finding.url})` : '';
  return `[${finding.severity}] ${finding.package} ${finding.id} - ${finding.title}${url}`;
}

function runPnpmAudit() {
  const options = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
  const result =
    process.platform === 'win32'
      ? spawnSync('pnpm audit --json', { ...options, shell: true })
      : spawnSync('pnpm', ['audit', '--json'], options);
  if (result.error) throw new Error(`could not run pnpm audit: ${result.error.message}`);

  const stdout = (result.stdout ?? '').trim();
  if (!stdout) {
    const stderr = (result.stderr ?? '').trim();
    throw new Error(`pnpm audit produced no JSON (exit ${result.status}): ${stderr || 'no output'}`);
  }
  return stdout;
}

function readReport(fixturePath) {
  if (!fixturePath) return JSON.parse(runPnpmAudit());
  try {
    return JSON.parse(readFileSync(fixturePath, 'utf8'));
  } catch (error) {
    throw new Error(`could not read fixture ${fixturePath}: ${error.message}`);
  }
}

function main() {
  try {
    const report = readReport(process.argv[2]);
    const { findings, counts, blocking, ok } = evaluatePnpmAudit(report);
    const total = findings.length;

    console.log(
      `pnpm audit: ${total} ${total === 1 ? 'vulnerability' : 'vulnerabilities'} ` +
        `(critical ${counts.critical}, high ${counts.high}, medium ${counts.medium}, ` +
        `low ${counts.low}, none ${counts.none}, unknown ${counts.unknown})`,
    );
    for (const finding of findings) console.log(`  ${formatFinding(finding)}`);

    if (!ok) {
      console.error(
        `pnpm audit gate: FAIL - ${blocking.length} blocking ` +
          `${blocking.length === 1 ? 'vulnerability' : 'vulnerabilities'} ` +
          '(high, critical, or unknown severity).',
      );
      process.exit(1);
    }

    console.log('pnpm audit gate: PASS - no high, critical, or unknown-severity advisories.');
  } catch (error) {
    console.error(`pnpm audit gate: ERROR - ${error.message}`);
    process.exit(1);
  }
}

const entryPoint = process.argv[1] ? pathToFileURL(process.argv[1]).href : null;
if (entryPoint === import.meta.url) main();
