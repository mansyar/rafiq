import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = readFileSync(
  new URL('../.github/workflows/release.yml', import.meta.url),
  'utf8',
);

// Locate one `- name:` step by the `id:` it declares, so assertions cannot be
// satisfied by unrelated text elsewhere in the workflow.
function releaseStepBounds(source, id) {
  const idIndex = source.indexOf(`id: ${id}`);
  assert.ok(idIndex >= 0, `step '${id}' must exist`);
  const start = source.lastIndexOf('\n      - ', idIndex);
  assert.ok(start >= 0, `step '${id}' must be a workflow step`);
  const next = source.indexOf('\n      - ', idIndex);
  const end = next === -1 ? source.length : next;
  return { start, end, text: source.slice(start, end) };
}

function releaseStep(source, id) {
  return releaseStepBounds(source, id).text;
}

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
  const notesStep = releaseStep(workflow, 'release_notes');

  // Step-scoped: a relocation of these lines into a neighbouring step must
  // fail here even though the text still exists in the workflow file.
  assert.match(notesStep, /body<<RELEASE_NOTES_EOF/);
  assert.match(
    notesStep,
    /fs\.appendFileSync\(\s*process\.env\.GITHUB_OUTPUT,/,
  );
  assert.match(notesStep, /replace\(\/\\r\\n\/g, '\\n'\)/);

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

test('relocating the notes export out of its step fails the guard', () => {
  const exportMatcher = /fs\.appendFileSync\(\s*process\.env\.GITHUB_OUTPUT,/;
  const { start, end, text } = releaseStepBounds(workflow, 'release_notes');
  assert.match(text, exportMatcher);

  // Move the export into a stray block at the end of the file while keeping
  // `id: release_notes` in place — the mutation N1 reported as undetected.
  const mutated = `${workflow.slice(0, start)}${text.replace(
    exportMatcher,
    '# export moved',
  )}${workflow.slice(end)}\n          fs.appendFileSync(process.env.GITHUB_OUTPUT, "moved");\n`;

  assert.match(mutated, exportMatcher, 'mutation must keep the text in the file');
  assert.doesNotMatch(releaseStep(mutated, 'release_notes'), exportMatcher);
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
