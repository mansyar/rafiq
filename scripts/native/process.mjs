/**
 * Shared process control for the native smokes.
 *
 * The launcher itself stays in each OS entry, but port selection, exit
 * waiting and tree termination are identical everywhere.
 */
import { spawnSync } from 'node:child_process';
import net from 'node:net';

export function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

/**
 * Waits for a child to exit, reporting the code and signal that ended it.
 *
 * @param {import('node:child_process').ChildProcess} child
 * @param {number} timeoutMs
 * @returns {Promise<{exited: boolean, code: number | null, signal: string | null}>}
 */
export function waitForExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve({ exited: true, code: child.exitCode, signal: child.signalCode });
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.off('exit', onExit);
      resolve({ exited: false, code: null, signal: null });
    }, timeoutMs);
    const onExit = (code, signal) => {
      clearTimeout(timer);
      resolve({ exited: true, code, signal });
    };
    child.once('exit', onExit);
  });
}

/**
 * Stops the launched app. Windows kills the whole process tree because a
 * close-to-tray app swallows a graceful close; Unix hosts send SIGTERM first
 * and escalate to SIGKILL when the webview ignores it.
 *
 * @param {import('node:child_process').ChildProcess} child
 * @param {(message: string) => void} log
 * @param {{platform?: string, group?: boolean, timeoutMs?: number, termTimeoutMs?: number,
 *   killTimeoutMs?: number}} [options] `group` signals the whole process group, which is
 *   what a child spawned with `detached: true` needs: tauri-driver's own children (the
 *   app and its helpers) hold the X display, so signalling only the driver leaves them
 *   running and `xvfb-run` never exits.
 * @returns {Promise<{stopped: boolean, signal: string | null, escalated: boolean}>}
 */
export async function stopApp(child, log, options = {}) {
  if (!child || child.exitCode !== null) {
    return { stopped: false, signal: null, escalated: false };
  }
  const platform = options.platform ?? process.platform;
  log(`Stopping process tree (pid ${child.pid})`);

  if (platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    const outcome = await waitForExit(child, options.timeoutMs ?? 15_000);
    if (!outcome.exited) throw new Error(`app process ${child.pid} did not exit`);
    return { stopped: true, signal: outcome.signal, escalated: false };
  }

  const send = (signal) => {
    if (!options.group) {
      child.kill(signal);
      return;
    }
    try {
      process.kill(-child.pid, signal);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  };

  send('SIGTERM');
  let outcome = await waitForExit(child, options.termTimeoutMs ?? 10_000);
  if (!outcome.exited) {
    send('SIGKILL');
    outcome = await waitForExit(child, options.killTimeoutMs ?? 5_000);
    if (!outcome.exited) throw new Error(`app process ${child.pid} did not exit`);
    return { stopped: true, signal: outcome.signal ?? 'SIGKILL', escalated: true };
  }
  return { stopped: true, signal: outcome.signal ?? 'SIGTERM', escalated: false };
}
