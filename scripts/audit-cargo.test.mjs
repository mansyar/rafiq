import assert from 'node:assert/strict';
import test from 'node:test';
import { cvssBaseScore, evaluateCargoAudit, resolveSeverity } from './audit-cargo.mjs';

const report = (list, overrides = {}) => ({
  vulnerabilities: { found: list.length > 0, count: list.length, list, ...overrides },
});

const entry = (advisory) => ({
  advisory: {
    package: 'example-package',
    id: 'RUSTSEC-TEST-0001',
    title: 'An example advisory',
    ...advisory,
  },
});

test('passes a clean report', () => {
  const result = evaluateCargoAudit(report([]));

  assert.equal(result.ok, true);
  assert.equal(result.findings.length, 0);
  assert.deepEqual(result.blocking, []);
});

test('fails a high severity advisory', () => {
  const result = evaluateCargoAudit(report([entry({ severity: 'high' })]));

  assert.equal(result.ok, false);
  assert.equal(result.counts.high, 1);
  assert.equal(result.blocking.length, 1);
  assert.equal(result.blocking[0].package, 'example-package');
});

test('fails a critical severity advisory', () => {
  const result = evaluateCargoAudit(report([entry({ severity: 'critical' })]));

  assert.equal(result.ok, false);
  assert.equal(result.counts.critical, 1);
  assert.equal(result.blocking.length, 1);
});

test('fails closed when severity is missing and no CVSS vector is present', () => {
  const result = evaluateCargoAudit(report([entry({})]));

  assert.equal(result.ok, false);
  assert.equal(result.counts.unknown, 1);
  assert.equal(result.blocking[0].severity, 'unknown');
});

test('fails closed on an unrecognised severity label', () => {
  const result = evaluateCargoAudit(report([entry({ severity: 'severe' })]));

  assert.equal(result.ok, false);
  assert.equal(result.findings[0].severity, 'unknown');
});

test('reports medium and low advisories without failing', () => {
  const result = evaluateCargoAudit(
    report([entry({ id: 'RUSTSEC-MEDIUM', severity: 'medium' }), entry({ id: 'RUSTSEC-LOW', severity: 'low' })]),
  );

  assert.equal(result.ok, true);
  assert.equal(result.counts.medium, 1);
  assert.equal(result.counts.low, 1);
  assert.deepEqual(result.blocking, []);
});

test('derives medium severity from the live CVSS 4.0 advisory shape', () => {
  const advisory = {
    severity: undefined,
    cvss: 'CVSS:4.0/AV:L/AC:L/AT:N/PR:N/UI:P/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N',
  };
  const result = evaluateCargoAudit(report([entry(advisory)]));

  assert.equal(resolveSeverity(advisory), 'medium');
  assert.equal(result.ok, true);
  assert.equal(result.findings[0].severity, 'medium');
});

test('derives critical severity from a CVSS 3.1 vector', () => {
  const advisory = {
    severity: undefined,
    cvss: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
  };
  const result = evaluateCargoAudit(report([entry(advisory)]));

  assert.equal(cvssBaseScore(advisory.cvss), 9.8);
  assert.equal(result.ok, false);
  assert.equal(result.counts.critical, 1);
});

test('fails closed when cargo audit says vulnerabilities were found but lists none', () => {
  const result = evaluateCargoAudit(report([], { found: true, count: 1 }));

  assert.equal(result.ok, false);
  assert.equal(result.findings[0].severity, 'unknown');
});

test('fails closed when the report shape is unusable', () => {
  assert.throws(() => evaluateCargoAudit({}), /missing vulnerabilities\.list/);
});
