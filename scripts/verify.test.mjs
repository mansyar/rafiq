import assert from 'node:assert/strict';
import test from 'node:test';
import { LANES, runVerify } from './verify.mjs';

const silentLog = () => {};

const PREVIOUS_SERIAL_CHAIN = [
  'pnpm check:versions',
  'pnpm check:ui',
  'pnpm test',
  'pnpm test:packs',
  'pnpm test:audit',
  'pnpm test:diff-coverage',
  'pnpm test:native-smoke',
  'pnpm test:schema-compat',
  'pnpm check:rust',
  'cargo test --workspace',
];

function deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

test('lane definitions equal the previous serial gate set exactly', () => {
  assert.deepEqual(LANES, [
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
  ]);
  assert.deepEqual(
    LANES.flatMap((lane) => lane.steps),
    PREVIOUS_SERIAL_CHAIN,
  );
});

test('lanes run concurrently: both first steps start before either finishes', async () => {
  const gates = new Map();
  const started = [];
  const executeStep = (step) => {
    started.push(step);
    if (step === 'pnpm check:versions' || step === 'pnpm check:rust') {
      const gate = deferred();
      gates.set(step, gate);
      return gate.promise.then(() => ({ code: 0, signal: null }));
    }
    return Promise.resolve({ code: 0, signal: null });
  };

  const run = runVerify({ executeStep, log: silentLog });
  // Both lanes must have started their first step while both are still gated.
  assert.ok(started.includes('pnpm check:versions'));
  assert.ok(started.includes('pnpm check:rust'));
  assert.equal(gates.size, 2);

  gates.get('pnpm check:versions').resolve();
  gates.get('pnpm check:rust').resolve();
  const { exitCode, failures } = await run;
  assert.equal(exitCode, 0);
  assert.deepEqual(failures, []);
});

test('lane B steps never overlap each other', async () => {
  const events = [];
  const gate = deferred();
  const executeStep = (step) => {
    events.push(`start:${step}`);
    const finish = { code: 0, signal: null };
    if (step === 'pnpm check:rust') {
      return gate.promise.then(() => {
        events.push(`end:${step}`);
        return finish;
      });
    }
    events.push(`end:${step}`);
    return Promise.resolve(finish);
  };

  const run = runVerify({ executeStep, log: silentLog });
  // Give the microtask queue a chance to run lane A ahead; lane B step 2
  // must still be waiting on the gated step 1.
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(!events.includes('start:cargo test --workspace'));

  gate.resolve();
  const { exitCode } = await run;
  assert.equal(exitCode, 0);
  const rustEnd = events.indexOf('end:pnpm check:rust');
  const cargoStart = events.indexOf('start:cargo test --workspace');
  assert.ok(rustEnd !== -1 && cargoStart !== -1 && cargoStart > rustEnd);
});

test('within-lane stop: lane A stops at first failure, lane B still settles', async () => {
  const started = [];
  const executeStep = (step) => {
    started.push(step);
    return Promise.resolve({
      code: step === 'pnpm test' ? 1 : 0,
      signal: null,
    });
  };

  const { exitCode, failures } = await runVerify({
    executeStep,
    log: silentLog,
  });
  assert.equal(exitCode, 1);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].lane, 'A');
  assert.equal(failures[0].step, 'pnpm test');
  // Remaining lane A steps never started.
  for (const skipped of [
    'pnpm test:packs',
    'pnpm test:audit',
    'pnpm test:diff-coverage',
    'pnpm test:native-smoke',
    'pnpm test:schema-compat',
  ]) {
    assert.ok(!started.includes(skipped), `${skipped} should not run`);
  }
  // Lane B ran to completion despite lane A failing.
  assert.ok(started.includes('pnpm check:rust'));
  assert.ok(started.includes('cargo test --workspace'));
});

test('failures in both lanes are aggregated and exit code is non-zero', async () => {
  const failing = new Set(['pnpm check:ui', 'pnpm check:rust']);
  const executeStep = (step) =>
    Promise.resolve({ code: failing.has(step) ? 7 : 0, signal: null });

  const { exitCode, failures } = await runVerify({
    executeStep,
    log: silentLog,
  });
  assert.equal(exitCode, 1);
  assert.equal(failures.length, 2);
  assert.deepEqual(
    failures.map((f) => `${f.lane}:${f.step}`).sort(),
    ['A:pnpm check:ui', 'B:pnpm check:rust'],
  );
});

test('a step ended by signal with no exit code is a failure and stops its lane', async () => {
  const started = [];
  const executeStep = (step) => {
    started.push(step);
    if (step === 'pnpm check:versions') {
      return Promise.resolve({ code: null, signal: 'SIGTERM' });
    }
    return Promise.resolve({ code: 0, signal: null });
  };

  const { exitCode, failures } = await runVerify({
    executeStep,
    log: silentLog,
  });
  assert.equal(exitCode, 1);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].step, 'pnpm check:versions');
  assert.equal(failures[0].signal, 'SIGTERM');
  assert.ok(!started.includes('pnpm check:ui'));
});

test('all-pass run yields exit code zero', async () => {
  const executeStep = () => Promise.resolve({ code: 0, signal: null });
  const { exitCode, failures } = await runVerify({
    executeStep,
    log: silentLog,
  });
  assert.equal(exitCode, 0);
  assert.deepEqual(failures, []);
});

test('per-step timing lines and summary are logged in pass and fail shapes', async () => {
  const lines = [];
  const log = (line) => lines.push(line);

  const failing = await runVerify({
    executeStep: (step) =>
      Promise.resolve({
        code: step === 'pnpm check:ui' ? 1 : 0,
        signal: null,
      }),
    log,
  });
  assert.equal(failing.exitCode, 1);
  assert.ok(
    lines.some((line) =>
      /^\[verify\] pnpm check:versions \.\.\. ok \(\d+\.\d\d?s\)$/.test(line),
    ),
    'expected an ok timing line for a passing step',
  );
  assert.ok(
    lines.some((line) =>
      /^\[verify\] pnpm check:ui \.\.\. FAILED \(exit 1, \d+\.\d\d?s\)$/.test(
        line,
      ),
    ),
    'expected a FAILED timing line naming the exit code and duration',
  );
  assert.ok(
    lines.some((line) =>
      /^\[verify\] summary: FAILED 1 step\(s\) after \d+\/10 executed/.test(
        line,
      ),
    ),
    'expected the FAILED summary line',
  );

  lines.length = 0;
  const passing = await runVerify({
    executeStep: () => Promise.resolve({ code: 0, signal: null }),
    log,
  });
  assert.equal(passing.exitCode, 0);
  assert.ok(
    lines.some((line) =>
      /^\[verify\] summary: 10\/10 steps passed in \d+\.\d\d?s$/.test(line),
    ),
    'expected the all-pass summary line',
  );
});

test('a rejecting executor fails its lane, stops it, and lets the other lane settle', async () => {
  const started = [];
  const executeStep = (step) => {
    started.push(step);
    if (step === 'pnpm check:rust') {
      return Promise.reject(new Error('spawn boom'));
    }
    return Promise.resolve({ code: 0, signal: null });
  };

  const { exitCode, failures } = await runVerify({
    executeStep,
    log: silentLog,
  });
  assert.equal(exitCode, 1);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].lane, 'B');
  assert.equal(failures[0].step, 'pnpm check:rust');
  assert.equal(failures[0].error, 'spawn boom');
  // Lane B stopped at the rejecting step…
  assert.ok(!started.includes('cargo test --workspace'));
  // …while lane A ran to completion.
  assert.ok(started.includes('pnpm test:schema-compat'));
});
