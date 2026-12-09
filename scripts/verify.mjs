import { spawn } from 'node:child_process';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Parallel verification lanes for `pnpm verify`.
 *
 * Lane A runs the frontend/audit gates serially; Lane B runs the Rust gates
 * serially (`cargo` commands must never overlap each other). The two lanes
 * run concurrently. Within a lane, steps stop at the first failure; the
 * other lane is allowed to settle. The run fails if any lane failed.
 */
export const LANES = [
  {
    name: 'A',
    steps: [
      'pnpm check:versions',
      'pnpm check:ui',
      'pnpm test',
      'pnpm test:packs',
      'pnpm test:audit',
      'pnpm test:diff-coverage',
      'pnpm test:native-smoke',
      'pnpm test:schema-compat',
    ],
  },
  {
    name: 'B',
    steps: ['pnpm check:rust', 'cargo test --workspace'],
  },
];

/**
 * Default step executor: run the shell command with inherited stdio.
 * Resolves with `{ code, signal }` mirroring the child `close` event.
 */
export function executeStep(command) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd: ROOT,
      stdio: 'inherit',
      shell: true,
      windowsHide: true,
    });
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal }));
  });
}

function normalizeResult(result) {
  if (typeof result === 'number') {
    return { code: result, signal: null };
  }
  return {
    code: result?.code ?? null,
    signal: result?.signal ?? null,
  };
}

function describeFailure(result) {
  if (result.signal) return `signal ${result.signal}`;
  if (result.code === null || result.code === undefined) return 'no exit code';
  return `exit ${result.code}`;
}

function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(2)}s`;
}

/**
 * Run one lane serially, stopping at the first failure.
 * `executeStep(step)` resolves with `{ code, signal }` (or a bare code).
 */
export async function runLane(lane, stepExecutor, log) {
  const results = [];
  for (const step of lane.steps) {
    const startedAt = performance.now();
    let result;
    let error = null;
    try {
      result = normalizeResult(await stepExecutor(step));
    } catch (err) {
      result = { code: null, signal: null };
      error = err instanceof Error ? err.message : String(err);
    }
    const durationMs = performance.now() - startedAt;
    const ok = error === null && result.code === 0 && !result.signal;
    results.push({
      lane: lane.name,
      step,
      ok,
      code: result.code,
      signal: result.signal,
      ...(error ? { error } : {}),
      durationMs,
    });
    if (ok) {
      log(`[verify] ${step} ... ok (${formatSeconds(durationMs)})`);
    } else {
      const detail = error ?? describeFailure(result);
      log(`[verify] ${step} ... FAILED (${detail}, ${formatSeconds(durationMs)})`);
      break;
    }
  }
  return { lane: lane.name, results };
}

/**
 * Run all lanes concurrently and aggregate failures.
 * Returns `{ exitCode, failures, lanes, durationMs }` where `failures`
 * holds one entry per failed lane (the step that stopped the lane).
 */
export async function runVerify({
  lanes = LANES,
  executeStep: stepExecutor = executeStep,
  log = (line) => console.log(line),
} = {}) {
  const startedAt = performance.now();
  const laneResults = await Promise.all(
    lanes.map((lane) => runLane(lane, stepExecutor, log)),
  );
  const durationMs = performance.now() - startedAt;

  const failures = [];
  let executed = 0;
  for (const { results } of laneResults) {
    executed += results.length;
    for (const result of results) {
      if (!result.ok) failures.push(result);
    }
  }
  const total = lanes.reduce((sum, lane) => sum + lane.steps.length, 0);

  if (failures.length === 0) {
    log(`[verify] summary: ${executed}/${total} steps passed in ${formatSeconds(durationMs)}`);
  } else {
    const detail = failures
      .map((f) => `lane ${f.lane} ${f.step} (${f.error ?? describeFailure(f)})`)
      .join('; ');
    log(
      `[verify] summary: FAILED ${failures.length} step(s) after ${executed}/${total} executed in ${formatSeconds(durationMs)}: ${detail}`,
    );
  }

  return {
    exitCode: failures.length === 0 ? 0 : 1,
    failures,
    lanes: laneResults,
    durationMs,
  };
}

const invokedAsScript =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedAsScript) {
  const { exitCode } = await runVerify();
  process.exitCode = exitCode;
}
