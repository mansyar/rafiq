/** Self-tests for the minimal WebDriver client: pure payloads and a stubbed fetch. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDriverUrl,
  buildFindPayload,
  buildSessionPayload,
  createWebDriverClient,
  elementIdFrom,
  mapWebDriverError,
  SESSION_TIMEOUT_MS,
  WebDriverError,
} from './webdriver.mjs';

const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function stubFetch(responses) {
  const calls = [];
  let index = 0;
  const fetchStub = async (url, options) => {
    calls.push({ url, options });
    const next = responses[Math.min(index, responses.length - 1)];
    index += 1;
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(url, options) : next;
  };
  fetchStub.calls = calls;
  return fetchStub;
}

function clientWith(responses, overrides = {}) {
  const fetchStub = stubFetch(responses);
  const client = createWebDriverClient({
    port: 4444,
    fetch: fetchStub,
    sleep: async () => {},
    ...overrides,
  });
  return { client, fetchStub };
}

test('buildDriverUrl targets the local tauri-driver port', () => {
  assert.equal(buildDriverUrl(4444), 'http://127.0.0.1:4444');
  assert.equal(buildDriverUrl(9123), 'http://127.0.0.1:9123');
});

test('buildSessionPayload carries tauri:options.application and browserName', () => {
  assert.deepEqual(buildSessionPayload('/opt/rafiq'), {
    capabilities: {
      alwaysMatch: {
        'tauri:options': { application: '/opt/rafiq' },
        browserName: 'wry',
      },
    },
  });
});

test('buildFindPayload uses the W3C css selector strategy', () => {
  assert.deepEqual(buildFindPayload('nav a[href="/quran"]'), {
    using: 'css selector',
    value: 'nav a[href="/quran"]',
  });
});

test('elementIdFrom reads both W3C and legacy element keys', () => {
  assert.equal(elementIdFrom({ [ELEMENT_KEY]: 'el-1' }), 'el-1');
  assert.equal(elementIdFrom({ ELEMENT: 'el-2' }), 'el-2');
  assert.equal(elementIdFrom({}), null);
  assert.equal(elementIdFrom(null), null);
});

test('mapWebDriverError names the command and keeps the W3C error code', () => {
  const error = mapWebDriverError('click', {
    status: 404,
    body: { value: { error: 'stale element reference', message: 'gone' } },
  });
  assert.ok(error instanceof WebDriverError);
  assert.equal(error.name, 'WebDriverError');
  assert.equal(error.command, 'click');
  assert.equal(error.webDriverError, 'stale element reference');
  assert.equal(error.status, 404);
  assert.match(error.message, /click failed/);
  assert.match(error.message, /gone/);
});

test('createSession posts the payload and retains the session id', async () => {
  const { client, fetchStub } = clientWith([
    jsonResponse({ value: { sessionId: 'session-1', capabilities: {} } }),
  ]);
  assert.equal(await client.createSession('/opt/rafiq'), 'session-1');
  assert.equal(client.sessionId, 'session-1');
  assert.equal(fetchStub.calls.length, 1);
  assert.equal(fetchStub.calls[0].url, 'http://127.0.0.1:4444/session');
  assert.equal(fetchStub.calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(fetchStub.calls[0].options.body), buildSessionPayload('/opt/rafiq'));
});

test('createSession fails with a named error when no session id is returned', async () => {
  const { client } = clientWith([jsonResponse({ value: {} })]);
  await assert.rejects(() => client.createSession('/opt/rafiq'), (error) => {
    assert.ok(error instanceof WebDriverError);
    assert.equal(error.command, 'create session');
    return true;
  });
});

test('findElement reads the W3C element key and returns null for no such element', async () => {
  const found = clientWith([
    jsonResponse({ value: { sessionId: 'session-1' } }),
    jsonResponse({ value: { [ELEMENT_KEY]: 'el-1' } }),
  ]);
  assert.equal(await found.client.createSession('/opt/rafiq'), 'session-1');
  found.fetchStub.calls.length = 0;
  assert.equal(await found.client.findElement('nav a'), 'el-1');
  assert.equal(found.fetchStub.calls[0].url, 'http://127.0.0.1:4444/session/session-1/element');
  assert.deepEqual(JSON.parse(found.fetchStub.calls[0].options.body), buildFindPayload('nav a'));

  const missing = clientWith([
    jsonResponse({ value: { sessionId: 'session-1' } }),
    jsonResponse({ value: { error: 'no such element', message: 'not yet' } }, 404),
  ]);
  await missing.client.createSession('/opt/rafiq');
  assert.equal(await missing.client.findElement('nav a'), null);
  assert.equal(missing.fetchStub.calls.length, 2, 'no such element must not be retried');
});

test('findElements returns every element reference', async () => {
  const { client } = clientWith([
    jsonResponse({ value: { sessionId: 'session-1' } }),
    jsonResponse({ value: [{ [ELEMENT_KEY]: 'a' }, { ELEMENT: 'b' }] }),
  ]);
  await client.createSession('/opt/rafiq');
  assert.deepEqual(await client.findElements('li'), ['a', 'b']);
});

test('click, sendKeys, getText, getAttribute, screenshot and deleteSession use W3C endpoints', async () => {
  const { client, fetchStub } = clientWith([
    jsonResponse({ value: { sessionId: 's' } }),
    jsonResponse({ value: null }),
    jsonResponse({ value: null }),
    jsonResponse({ value: 'Fajr' }),
    jsonResponse({ value: 'Fajr — Missed (4 Dec)' }),
    jsonResponse({ value: 'base64png' }),
    jsonResponse({ value: null }),
  ]);
  await client.createSession('/opt/rafiq');
  await client.click('el');
  await client.sendKeys('el', 'hello');
  assert.equal(await client.getText('el'), 'Fajr');
  assert.equal(await client.getAttribute('el', 'aria-label'), 'Fajr — Missed (4 Dec)');
  assert.equal(await client.screenshot(), 'base64png');
  await client.deleteSession();
  assert.equal(client.sessionId, null);

  const paths = fetchStub.calls.map((call) => `${call.options.method} ${call.url}`);
  assert.deepEqual(paths, [
    'POST http://127.0.0.1:4444/session',
    'POST http://127.0.0.1:4444/session/s/element/el/click',
    'POST http://127.0.0.1:4444/session/s/element/el/value',
    'GET http://127.0.0.1:4444/session/s/element/el/text',
    'GET http://127.0.0.1:4444/session/s/element/el/attribute/aria-label',
    'GET http://127.0.0.1:4444/session/s/screenshot',
    'DELETE http://127.0.0.1:4444/session/s',
  ]);
  assert.deepEqual(JSON.parse(fetchStub.calls[2].options.body), { text: 'hello' });
  assert.deepEqual(
    JSON.parse(fetchStub.calls[1].options.body),
    {},
    'click must send the empty W3C payload; WebKitWebDriver rejects a bodyless POST',
  );
});

test('commands outside a session fail with a named error', async () => {
  const { client } = clientWith([]);
  await assert.rejects(() => client.findElement('nav a'), (error) => {
    assert.equal(error.command, 'webdriver command');
    return true;
  });
});

test('transient HTTP 5xx is retried with a bounded number of attempts', async () => {
  const { client, fetchStub } = clientWith(
    [
      jsonResponse({ value: { error: 'unknown error', message: 'booting' } }, 500),
      jsonResponse({ value: { sessionId: 's' } }),
    ],
    { retries: 2 },
  );
  assert.equal(await client.createSession('/opt/rafiq'), 's');
  assert.equal(fetchStub.calls.length, 2);
});

test('network failures are retried then surfaced as a named command error', async () => {
  const { client, fetchStub } = clientWith([new Error('socket closed')], { retries: 1 });
  await assert.rejects(() => client.createSession('/opt/rafiq'), (error) => {
    assert.ok(error instanceof WebDriverError);
    assert.equal(error.command, 'create session');
    assert.match(error.message, /socket closed/);
    return true;
  });
  assert.equal(fetchStub.calls.length, 2);
});

test('retryable W3C errors stop after the retry budget', async () => {
  const { client, fetchStub } = clientWith(
    [
      jsonResponse({ value: { sessionId: 's' } }),
      jsonResponse({ value: { error: 'stale element reference', message: 'rerender' } }, 500),
    ],
    { retries: 2 },
  );
  await client.createSession('/opt/rafiq');
  await assert.rejects(() => client.findElements('li'), (error) => {
    assert.equal(error.command, 'find elements');
    assert.equal(error.webDriverError, 'stale element reference');
    return true;
  });
  assert.equal(fetchStub.calls.length, 4, 'one create + three find attempts');
});

test('creating a session waits longer than a normal command (cold CI start)', async () => {
  // WebKitWebDriver has to start the app and attach to its a11y tree; on a runner
  // without a GPU that regularly exceeds a regular command's 15s budget.
  assert.ok(SESSION_TIMEOUT_MS >= 60_000, `session timeout ${SESSION_TIMEOUT_MS}ms is too short`);

  const { client, fetchStub } = clientWith([jsonResponse({ value: { sessionId: 's' } })]);
  await client.createSession('/opt/rafiq');
  const signal = fetchStub.calls[0].options.signal;
  assert.ok(signal instanceof AbortSignal, 'create session must be abortable');
});
