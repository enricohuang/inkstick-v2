import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { prepareNativeStateViewArtifacts, prepareNativeSemanticViewArtifacts, renderNativeStateView, SemanticDataError } from '@inkstick/core';
import { activity } from '../examples/semantic/parcel-activity-view.mjs';
import { lockerStateWorkspace, stateMachine } from '../examples/semantic/locker-state-machine.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('native State artifact manifests hash the image and both exact model sidecars', async () => {
  const workspace = lockerStateWorkspace();
  const options = { stateMachine, renderer: 'excalidraw', format: 'png', regionLayout: 'side-by-side', seed: 37 };
  const expected = await prepareNativeStateViewArtifacts(workspace, 'locker', options);
  assert.deepEqual(await prepareNativeSemanticViewArtifacts(workspace, 'locker', options), expected);
  assert.deepEqual(expected.files.map(file => file.fileName), ['view.png', 'workspace.json', 'projection.json', 'manifest.json']);
  for (const file of expected.files) {
    const data = Buffer.from(file.content, file.encoding);
    assert.equal(sha(data), file.sha256);
    assert.equal(data.length, file.bytes);
    if (file.fileName === 'view.png') assert.equal(data.subarray(1, 4).toString(), 'PNG');
  }
  assert.deepEqual(JSON.parse(expected.files[1].content), workspace);
  assert.ok(JSON.parse(expected.files[2].content).transitions.some(item => item.presentation === 'state-body'));
});

test('State image and projection keep Region and caption bindings aligned', async () => {
  const rendered = await renderNativeStateView(lockerStateWorkspace(), 'locker', { stateMachine });
  assert.match(rendered.image.svg, /data-state-region-header/);
  assert.match(rendered.image.svg, /data-state-region-separator/);
  assert.match(rendered.image.svg, /unlock door/);
  assert.equal(rendered.image.layout.separators.length, 1);
  assert.equal(rendered.projection.stateMachine.ref, 'Locker');
});

test('view selection admits explicit family options and rejects conflicting ones', async () => {
  const workspace = lockerStateWorkspace();
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'locker', { stateMachine, activity }),
    diagnostic('native-view-selection-conflict'));
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'locker', { regionLayout: 'stacked' }),
    diagnostic('native-state-option-scope'));
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'locker', { stateMachine, showOperations: true }),
    diagnostic('native-state-option-scope'));
});
