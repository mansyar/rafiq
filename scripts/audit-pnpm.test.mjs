import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluatePnpmAudit } from './audit-pnpm.mjs';

const legacyReport = (advisories, counts = {}) => ({
  advisories,
  metadata: {
    vulnerabilities: {
      info: 0,
      low: 0,
      moderate: 0,
      high: 0,
      critical: 0,
      ...counts,
    },
  },
});

const advisory = (overrides = {}) => ({
  id: 1000,
  module_name: 'example-package',
  title: 'An example advisory',
  severity: 'medium',
  url: 'https://example.test/advisory',
  ...overrides,
});

test('passes a clean legacy report', () => {
  const result = evaluatePnpmAudit(legacyReport({}));

  assert.equal(result.ok, true);
  assert.equal(result.findings.length, 0);
});

test('fails a high severity advisory', () => {
  const result = evaluatePnpmAudit(
    legacyReport({ 1000: advisory({ severity: 'high' }) }, { high: 1 }),
  );

  assert.equal(result.ok, false);
  assert.equal(result.counts.high, 1);
  assert.equal(result.blocking[0].package, 'example-package');
});

test('fails a critical severity advisory', () => {
  const result = evaluatePnpmAudit(
    legacyReport({ 1000: advisory({ severity: 'critical' }) }, { critical: 1 }),
  );

  assert.equal(result.ok, false);
  assert.equal(result.counts.critical, 1);
});

test('reports moderate and low advisories without failing', () => {
  const result = evaluatePnpmAudit(
    legacyReport(
      {
        1000: advisory({ severity: 'moderate' }),
        1001: advisory({ severity: 'low' }),
      },
      { moderate: 1, low: 1 },
    ),
  );

  assert.equal(result.ok, true);
  assert.equal(result.counts.medium, 1);
  assert.equal(result.counts.low, 1);
  assert.deepEqual(result.blocking, []);
});

test('fails closed when an advisory has no severity', () => {
  const result = evaluatePnpmAudit(legacyReport({ 1000: advisory({ severity: undefined }) }));

  assert.equal(result.ok, false);
  assert.equal(result.findings[0].severity, 'unknown');
});

test('fails closed when metadata reports a high vulnerability with no advisory object', () => {
  const result = evaluatePnpmAudit(legacyReport({}, { high: 1 }));

  assert.equal(result.ok, false);
  assert.equal(result.blocking[0].id, 'pnpm-audit-metadata');
});

test('parses the npm v7 vulnerabilities shape and fails on high', () => {
  const result = evaluatePnpmAudit({
    vulnerabilities: {
      'example-package': {
        name: 'example-package',
        severity: 'high',
        via: [{ title: 'An example advisory', url: 'https://example.test/advisory', severity: 'high' }],
      },
    },
    metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 1, critical: 0 } },
  });

  assert.equal(result.ok, false);
  assert.equal(result.counts.high, 1);
  assert.equal(result.findings[0].title, 'An example advisory');
});

test('parses the npm v7 vulnerabilities shape and passes on moderate', () => {
  const result = evaluatePnpmAudit({
    vulnerabilities: {
      'example-package': {
        name: 'example-package',
        severity: 'moderate',
        via: [{ title: 'An example advisory', severity: 'moderate' }],
      },
    },
    metadata: { vulnerabilities: { info: 0, low: 0, moderate: 1, high: 0, critical: 0 } },
  });

  assert.equal(result.ok, true);
  assert.equal(result.counts.medium, 1);
});

test('fails closed when pnpm audit returns an error envelope', () => {
  assert.throws(
    () => evaluatePnpmAudit({ error: { summary: 'registry unavailable' } }),
    /pnpm audit failed: registry unavailable/,
  );
});

test('fails closed on an unrecognised audit report', () => {
  assert.throws(() => evaluatePnpmAudit({}), /unrecognised pnpm audit report/);
});

test('accepts recognised empty report shapes', () => {
  assert.equal(evaluatePnpmAudit({ advisories: {} }).ok, true);
  assert.equal(evaluatePnpmAudit({ vulnerabilities: {} }).ok, true);
  assert.equal(evaluatePnpmAudit({ metadata: { vulnerabilities: { total: 0 } } }).ok, true);
});

test('accepts a metadata-only report whose counters are all zero', () => {
  const result = evaluatePnpmAudit({
    metadata: {
      vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 },
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.findings.length, 0);
});

test('fails closed on a positive metadata-only total with no advisory details', () => {
  assert.throws(
    () => evaluatePnpmAudit({ metadata: { vulnerabilities: { total: 1 } } }),
    /metadata-only report declares 1 total vulnerabilities/,
  );
  assert.throws(
    () => evaluatePnpmAudit({ metadata: { vulnerabilities: { total: 5 } } }),
    /metadata-only report declares 5 total vulnerabilities/,
  );
  assert.throws(
    () => evaluatePnpmAudit({ metadata: { vulnerabilities: { high: 1 } } }),
    /metadata-only report declares 1 high vulnerabilities/,
  );
});

test('ignores the npm v7 total count on a medium-only report', () => {
  const result = evaluatePnpmAudit({
    vulnerabilities: {
      'example-package': {
        name: 'example-package',
        severity: 'moderate',
        via: [{ title: 'An example advisory', severity: 'moderate' }],
      },
    },
    metadata: { vulnerabilities: { info: 0, low: 0, moderate: 1, high: 0, critical: 0, total: 1 } },
  });

  assert.equal(result.ok, true);
  assert.equal(result.counts.medium, 1);
});

test('fails closed when the report is not an object', () => {
  assert.throws(() => evaluatePnpmAudit([]), /not an object/);
});
