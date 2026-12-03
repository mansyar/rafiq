import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateCompatibility, evaluateStartupEvidence } from './schema-compat.mjs';

const TABLES = ['meta', 'prayer_log', 'recitation', 'settings'];

function snapshot(overrides = {}) {
  return { schemaVersion: 3, tables: [...TABLES], prayers: 4, settings: 11, ...overrides };
}

/** Minimal input that every rule accepts: a healthy started run. */
function healthyInput(overrides = {}) {
  return {
    before: snapshot(),
    after: snapshot(),
    binaryVersion: '1.4.1',
    expectedVersion: '1.4.1',
    startup: { childAlive: true, webview2Seen: true, waitedMs: 2000 },
    ...overrides,
  };
}

test('accepts a healthy run with startup evidence', () => {
  const startup = evaluateStartupEvidence({ childAlive: true, webview2Seen: true });
  assert.deepEqual(startup, { ok: true, failures: [] });

  const result = evaluateCompatibility(healthyInput());
  assert.deepEqual(result, { ok: true, failures: [] });
});

test('rejects a run that never created the WebView2 profile', () => {
  const startup = evaluateStartupEvidence({ childAlive: true, webview2Seen: false });
  assert.equal(startup.ok, false);
  assert.ok(startup.failures.some((failure) => failure.includes('WebView2')));

  const result = evaluateCompatibility(
    healthyInput({ startup: { childAlive: true, webview2Seen: false, waitedMs: 8000 } }),
  );
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((failure) => failure.includes('WebView2')));
});

test('rejects a run whose child exited early', () => {
  const startup = evaluateStartupEvidence({ childAlive: false, webview2Seen: true });
  assert.equal(startup.ok, false);
  assert.ok(startup.failures.some((failure) => failure.includes('not observed alive')));

  const result = evaluateCompatibility(
    healthyInput({ startup: { childAlive: false, webview2Seen: true, waitedMs: 8000 } }),
  );
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((failure) => failure.includes('not observed alive')));
});

test('treats a zero wait budget (--wait-ms=0) as missing startup evidence', () => {
  const startup = { childAlive: false, webview2Seen: false, waitedMs: 0 };
  const startupResult = evaluateStartupEvidence(startup);
  assert.equal(startupResult.ok, false);
  assert.equal(startupResult.failures.length, 2);

  const result = evaluateCompatibility(healthyInput({ startup }));
  assert.equal(result.ok, false);
  assert.equal(result.failures.length, 2);
});

test('rejects a schema version mismatch before or after the run', () => {
  const before = evaluateCompatibility(healthyInput({ before: snapshot({ schemaVersion: 2 }) }));
  assert.equal(before.ok, false);
  assert.ok(before.failures.some((failure) => failure.includes('before schema version is 2')));

  const after = evaluateCompatibility(healthyInput({ after: snapshot({ schemaVersion: 2 }) }));
  assert.equal(after.ok, false);
  assert.ok(after.failures.some((failure) => failure.includes('after schema version is 2')));
});

test('rejects a table list mismatch', () => {
  const result = evaluateCompatibility(
    healthyInput({ after: snapshot({ tables: [...TABLES, 'unexpected'] }) }),
  );
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((failure) => failure.includes('table list changed')));
});

test('rejects a prayer_log row-count mismatch', () => {
  const result = evaluateCompatibility(healthyInput({ after: snapshot({ prayers: 3 }) }));
  assert.equal(result.ok, false);
  assert.ok(
    result.failures.some((failure) => failure.includes('prayer_log row count changed from 4 to 3')),
  );
});

test('rejects a settings row-count mismatch', () => {
  const result = evaluateCompatibility(healthyInput({ after: snapshot({ settings: 10 }) }));
  assert.equal(result.ok, false);
  assert.ok(
    result.failures.some((failure) => failure.includes('settings row count changed from 11 to 10')),
  );
});

test('rejects a binary version mismatch', () => {
  const result = evaluateCompatibility(healthyInput({ binaryVersion: '1.4.0' }));
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((failure) => failure.includes('binary ProductVersion is 1.4.0')));
});

test('fails closed when the snapshots are missing', () => {
  const result = evaluateCompatibility(healthyInput({ before: null, after: null }));
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((failure) => failure.includes('before schema version')));
  assert.ok(result.failures.some((failure) => failure.includes('after schema version')));
  assert.ok(result.failures.some((failure) => failure.includes('table list changed')));
});
