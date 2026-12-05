/**
 * Minimal W3C WebDriver client for `tauri-driver`.
 *
 * Only the commands the Linux packaged smoke needs are implemented: session
 * lifecycle, element lookup, click, keys, text/attributes, screenshot. Every
 * command is named in its error so a failed step is diagnosable in the log.
 */
import { delay } from './process.mjs';

const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';
const COMMAND_TIMEOUT_MS = 15_000;
export const SESSION_TIMEOUT_MS = 90_000;
/** Transient W3C errors: the UI may still be mounting or an element re-rendered. */
const RETRYABLE_ERRORS = new Set([
  'stale element reference',
  'no such window',
  'timeout',
  'unknown error',
]);

export class WebDriverError extends Error {
  /**
   * @param {string} command
   * @param {{status?: number | null, error?: string, message?: string}} detail
   */
  constructor(command, { status = null, error = 'unknown error', message = '' } = {}) {
    super(`${command} failed (${error}): ${message || 'no details supplied'}`);
    this.name = 'WebDriverError';
    this.command = command;
    this.status = status;
    this.webDriverError = error;
  }
}

/** @param {number} port */
export function buildDriverUrl(port) {
  return `http://127.0.0.1:${port}`;
}

/** Pure session payload so the capability shape can be unit-tested. */
export function buildSessionPayload(application) {
  return {
    capabilities: {
      alwaysMatch: {
        'tauri:options': { application },
        browserName: 'wry',
      },
    },
  };
}

/** @param {string} selector */
export function buildFindPayload(selector) {
  return { using: 'css selector', value: selector };
}

/** Accept both the W3C and the legacy element key. */
export function elementIdFrom(value) {
  const id = value?.[ELEMENT_KEY] ?? value?.ELEMENT;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Maps a W3C error response to a named command error. */
export function mapWebDriverError(command, { status = null, body } = {}) {
  const value = body?.value && typeof body.value === 'object' ? body.value : {};
  return new WebDriverError(command, {
    status,
    error: typeof value.error === 'string' ? value.error : 'unknown error',
    message: typeof value.message === 'string' ? value.message : `HTTP ${status ?? 'unknown'}`,
  });
}

function isRetryable(error) {
  return (
    error instanceof WebDriverError &&
    (RETRYABLE_ERRORS.has(error.webDriverError) || (error.status ?? 0) >= 500)
  );
}

/**
 * @param {{port: number, fetch?: Function, sleep?: Function, retries?: number,
 *   retryDelayMs?: number}} options
 */
export function createWebDriverClient({
  port,
  fetch: fetchImpl = globalThis.fetch,
  sleep = delay,
  retries = 2,
  retryDelayMs = 150,
} = {}) {
  const baseUrl = buildDriverUrl(port);
  let sessionId = null;

  async function request(command, method, endpointPath, body, timeoutMs = COMMAND_TIMEOUT_MS) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetchImpl(`${baseUrl}${endpointPath}`, {
          method,
          headers: body === undefined ? undefined : { 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
        let payload = {};
        try {
          payload = await response.json();
        } catch {
          payload = {};
        }
        if (!response.ok) {
          const error = mapWebDriverError(command, { status: response.status, body: payload });
          if (!isRetryable(error)) throw error;
          lastError = error;
        } else {
          return payload?.value;
        }
      } catch (error) {
        if (error instanceof WebDriverError && !isRetryable(error)) throw error;
        lastError = error;
      }
      if (attempt < retries) await sleep(retryDelayMs);
    }
    if (lastError instanceof WebDriverError) throw lastError;
    throw new WebDriverError(command, { message: String(lastError?.message ?? lastError) });
  }

  function sessionPath(suffix = '') {
    if (!sessionId) throw new WebDriverError('webdriver command', { message: 'no active session' });
    return `/session/${encodeURIComponent(sessionId)}${suffix}`;
  }

  return {
    get sessionId() {
      return sessionId;
    },
    async createSession(application) {
      // Creating a session starts the app and waits for WebKitWebDriver to attach, which
      // on a cold CI runner (GTK init, no GPU, software rendering) needs far longer than
      // a normal command. A 15s cap aborted every attempt and made the retry spawn the
      // app three times.
      const value = await request(
        'create session',
        'POST',
        '/session',
        buildSessionPayload(application),
        SESSION_TIMEOUT_MS,
      );
      sessionId = value?.sessionId ?? value?.session_id ?? null;
      if (!sessionId) {
        throw new WebDriverError('create session', { message: 'response did not include a session id' });
      }
      return sessionId;
    },
    async findElement(selector) {
      try {
        const value = await request(
          'find element',
          'POST',
          sessionPath('/element'),
          buildFindPayload(selector),
        );
        return elementIdFrom(value);
      } catch (error) {
        if (error instanceof WebDriverError && error.webDriverError === 'no such element') {
          return null;
        }
        throw error;
      }
    },
    async findElements(selector) {
      const value = await request(
        'find elements',
        'POST',
        sessionPath('/elements'),
        buildFindPayload(selector),
      );
      if (!Array.isArray(value)) return [];
      return value.map(elementIdFrom).filter((id) => id !== null);
    },
    async click(elementId) {
      // WebKitWebDriver rejects a POST with no body ("Invalid JSON in request body"),
      // so the empty W3C payload is sent explicitly.
      return request('click', 'POST', sessionPath(`/element/${encodeURIComponent(elementId)}/click`), {});
    },
    async sendKeys(elementId, text) {
      return request('send keys', 'POST', sessionPath(`/element/${encodeURIComponent(elementId)}/value`), {
        text,
      });
    },
    async getText(elementId) {
      return request('get text', 'GET', sessionPath(`/element/${encodeURIComponent(elementId)}/text`));
    },
    async getAttribute(elementId, name) {
      return request(
        'get attribute',
        'GET',
        sessionPath(`/element/${encodeURIComponent(elementId)}/attribute/${encodeURIComponent(name)}`),
      );
    },
    async screenshot() {
      return request('screenshot', 'GET', sessionPath('/screenshot'));
    },
    async deleteSession() {
      const id = sessionId;
      if (!id) return null;
      sessionId = null;
      return request('delete session', 'DELETE', `/session/${encodeURIComponent(id)}`);
    },
  };
}
