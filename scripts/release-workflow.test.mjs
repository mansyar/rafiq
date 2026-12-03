import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = readFileSync(
  new URL('../.github/workflows/release.yml', import.meta.url),
  'utf8',
);

test('release workflow uses tauri-action v1 without removed inputs', () => {
  assert.match(workflow, /uses:\s*tauri-apps\/tauri-action@v1/);

  for (const removed of [
    'includeRelease',
    'includeDebug',
    'includeUpdaterJson',
    'assetNamePattern',
    'updaterJsonKeepUniversal',
  ]) {
    assert.doesNotMatch(workflow, new RegExp(`\\b${removed}:`));
  }
});

test('extracted changelog notes are exported for the v1 action', () => {
  assert.match(workflow, /id:\s*release_notes/);
  assert.match(workflow, /body<<RELEASE_NOTES_EOF/);
  assert.match(
    workflow,
    /fs\.appendFileSync\(\s*process\.env\.GITHUB_OUTPUT,/,
  );
  assert.match(workflow, /replace\(\/\\r\\n\/g, '\\n'\)/);

  const actionIndex = workflow.indexOf('uses: tauri-apps/tauri-action@v1');
  const withIndex = workflow.indexOf('with:', actionIndex);
  assert.ok(actionIndex >= 0, 'tauri-action step must exist');
  assert.ok(withIndex > actionIndex, 'tauri-action step must have a with block');

  const nextStepIndex = workflow.indexOf('\n      - ', withIndex);
  const actionStep = workflow.slice(
    withIndex,
    nextStepIndex === -1 ? undefined : nextStepIndex,
  );
  assert.match(
    actionStep,
    /releaseBody:\s*\$\{\{\s*steps\.release_notes\.outputs\.body\s*\}\}/,
  );
});

test('release publication still uses the tag and signing secrets', () => {
  assert.match(workflow, /tags:\s*\n\s+- "v\*"/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(
    workflow,
    /RELEASE_TAG:\s*\$\{\{\s*github\.event\.inputs\.tag \|\| github\.ref_name\s*\}\}/,
  );
  assert.match(workflow, /tagName:\s*\$\{\{\s*env\.RELEASE_TAG\s*\}\}/);
  assert.match(workflow, /secrets\.GITHUB_TOKEN/);
  assert.match(workflow, /secrets\.TAURI_SIGNING_PRIVATE_KEY/);
  assert.match(workflow, /secrets\.TAURI_SIGNING_PRIVATE_KEY_PASSWORD/);
});
