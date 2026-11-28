import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  prepareNativeSemanticViewArtifacts, prepareNativeSequenceViewArtifacts, renderNativeSequenceView, SemanticDataError,
} from '@inkstick/core';
import { activity } from '../examples/semantic/parcel-activity-view.mjs';
import { interaction, lockerSequenceWorkspace } from '../examples/semantic/locker-sequence-view.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
const code = value => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === value);

test('native Sequence artifacts keep exact binding sidecars and reproducible byte hashes', async () => {
  const workspace = lockerSequenceWorkspace();
  const options = { interaction, renderer: 'excalidraw', format: 'png', seed: 37 };
  const expected = await prepareNativeSequenceViewArtifacts(workspace, 'pickup', options);
  assert.deepEqual(await prepareNativeSemanticViewArtifacts(workspace, 'pickup', options), expected);
  assert.deepEqual(expected.files.map(file => file.fileName), ['view.png', 'workspace.json', 'projection.json', 'manifest.json']);
  for (const file of expected.files) {
    const bytes = Buffer.from(file.content, file.encoding);
    assert.equal(sha(bytes), file.sha256);
    assert.equal(bytes.length, file.bytes);
    if (file.fileName === 'view.png') assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  }
  assert.deepEqual(JSON.parse(expected.files[1].content), workspace);
  const projection = JSON.parse(expected.files[2].content);
  assert.equal(projection.executions[0].finish.ref, 'replySend');
  assert.ok(projection.points.some(point => point.element.ref === 'replyReceive'));
});

test('the SDK renders and independently matches the SVG and native receive roles', async () => {
  const workspace = lockerSequenceWorkspace();
  const options = { interaction, seed: 37 };
  const native = await renderNativeSequenceView(workspace, 'pickup', options);
  const prepared = await prepareNativeSequenceViewArtifacts(workspace, 'pickup', { ...options, format: 'svg' });
  const request = native.projection.messages.find(item => item.element.ref === 'request');
  assert.equal(native.image.svg, prepared.files[0].content);
  assert.ok(native.image.svg.includes('data-receive-at="' + request.receivePoint + '"'));
  assert.match(native.image.svg, /ticket &lt; expiry/);
});

test('explicit family options refuse ambiguous or incompatible native artifact selection', async () => {
  const workspace = lockerSequenceWorkspace();
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'pickup', { activity, interaction }),
    code('native-view-selection-conflict'));
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'pickup', { interaction, showOperations: true }),
    code('native-sequence-option-scope'));
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'pickup', { maxInteractionSteps: 300 }),
    code('native-sequence-option-scope'));
  await assert.rejects(prepareNativeSequenceViewArtifacts(workspace, 'pickup', { interaction, format: 'pdf' }),
    code('native-artifact-format-unavailable'));
});
