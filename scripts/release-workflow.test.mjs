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
  assert.match(workflow, /echo 'body<<RELEASE_NOTES_EOF'/);
  assert.match(workflow, /echo 'RELEASE_NOTES_EOF'/);
  assert.match(
    workflow,
    /releaseBody:\s*\$\{\{\s*steps\.release_notes\.outputs\.body\s*\}\}/,
  );
});

test('release publication still uses the tag and signing secrets', () => {
  assert.match(workflow, /tags:\s*\n\s+- "v\*"/);
  assert.match(workflow, /tagName:\s*\$\{\{\s*github\.ref_name\s*\}\}/);
  assert.match(workflow, /secrets\.GITHUB_TOKEN/);
  assert.match(workflow, /secrets\.TAURI_SIGNING_PRIVATE_KEY/);
  assert.match(workflow, /secrets\.TAURI_SIGNING_PRIVATE_KEY_PASSWORD/);
});
