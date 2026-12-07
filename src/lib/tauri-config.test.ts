/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

interface TauriConfig {
  app: {
    security: {
      csp: string | null;
    };
  };
  bundle?: {
    resources?: string[];
  };
}

/** Read a Tauri config straight from disk, independent of the working directory. */
function readConfig(name: string): TauriConfig {
  const path = fileURLToPath(new URL(`../../src-tauri/${name}`, import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as TauriConfig;
}

const production = readConfig('tauri.conf.json');
const development = readConfig('tauri.dev.json');

const packageJson = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8'),
) as { scripts: Record<string, string> };

const productionCsp = production.app.security.csp ?? '';
const developmentCsp = development.app.security.csp ?? '';

/** HTTP(S)/WS origins other than the Tauri IPC and asset sentinels. */
function remoteOrigins(csp: string): string[] {
  return [...csp.matchAll(/(?:https?|wss?):\/\/[^\s;]+/g)]
    .map((match) => match[0])
    .filter((origin) => origin !== 'http://ipc.localhost' && origin !== 'http://asset.localhost');
}

describe('production Tauri CSP (AC-1)', () => {
  it('is non-null and allows the required local sources', () => {
    expect(production.app.security.csp).toBeTypeOf('string');
    expect(productionCsp).toContain("default-src 'self'");
    expect(productionCsp).toContain("script-src 'self'");
    expect(productionCsp).toContain('ipc:');
    expect(productionCsp).toContain('http://ipc.localhost');
    expect(productionCsp).toContain('asset:');
    expect(productionCsp).toContain('http://asset.localhost');
    expect(productionCsp).toMatch(/media-src [^;]*'self'[^;]*asset:[^;]*http:\/\/asset\.localhost/);
    expect(productionCsp).toMatch(/img-src [^;]*'self'[^;]*asset:[^;]*http:\/\/asset\.localhost/);
  });

  it('allows no eval, localhost, websocket, or remote origin (AC-2)', () => {
    expect(productionCsp).not.toContain('unsafe-eval');
    expect(productionCsp).not.toContain('localhost:1420');
    expect(productionCsp).not.toMatch(/\bwss?:/);
    expect(remoteOrigins(productionCsp)).toEqual([]);
  });
});

describe('bundled signed content packs', () => {
  it('ships the baseline rafiqpack resources in production (AC-2, AC-5)', () => {
    expect(production.bundle?.resources).toContain('assets/packs/*.rafiqpack');
  });
});

describe('development command (AC-4)', () => {
  it('launches Tauri with the development-only CSP config', () => {
    expect(packageJson.scripts['tauri:dev']).toBe('tauri dev --config src-tauri/tauri.dev.json');
  });
});

describe('development Tauri CSP (AC-3)', () => {
  it('adds the Vite HTTP and WebSocket origins, which production omits', () => {
    expect(developmentCsp).toContain('http://localhost:1420');
    expect(developmentCsp).toContain('ws://localhost:1420');
    expect(productionCsp).not.toContain('http://localhost:1420');
    expect(productionCsp).not.toContain('ws://localhost:1420');
  });

  it('keeps the production IPC and asset sources', () => {
    expect(developmentCsp).toContain('ipc:');
    expect(developmentCsp).toContain('http://ipc.localhost');
    expect(developmentCsp).toContain('asset:');
    expect(developmentCsp).toContain('http://asset.localhost');
  });

  it('relaxes only script-src with eval for React refresh', () => {
    expect(developmentCsp).toContain("script-src 'self' 'unsafe-eval'");
  });
});
