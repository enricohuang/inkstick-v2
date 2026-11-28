import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  prepareNativeSemanticViewArtifacts, prepareNativeTimingViewArtifacts, renderNativeTimingView, SemanticDataError,
} from '@inkstick/core';
import { interaction, lockerTimingViewWorkspace } from '../examples/semantic/locker-timing-view.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
const code = value => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === value);

test('explicit Timing bundles publish the same measured PNG and exact sidecars through the shared dispatcher', async () => {
  const workspace = lockerTimingViewWorkspace();
  const options = { interaction, renderer: 'excalidraw', format: 'png', seed: 37 };
  const prepared = await prepareNativeTimingViewArtifacts(workspace, 'pickup-timing', options);
  assert.deepEqual(await prepareNativeSemanticViewArtifacts(workspace, 'pickup-timing', options), prepared);
  assert.deepEqual(prepared.files.map(file => file.fileName), ['view.png', 'workspace.json', 'projection.json', 'manifest.json']);
  for (const file of prepared.files) {
    const bytes = Buffer.from(file.content, file.encoding);
    assert.equal(sha(bytes), file.sha256);
    assert.equal(bytes.length, file.bytes);
    if (file.fileName === 'view.png') assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  }
  assert.deepEqual(JSON.parse(prepared.files[1].content), workspace);
  const projection = JSON.parse(prepared.files[2].content);
  assert.equal(projection.samples[2].at.text, '9007199254740997.125');
  assert.equal(projection.constraints[0].native.interval.ref, 'ResponseInterval');
});

test('the Timing rendering SDK preserves exact ruler labels and observation roles', async () => {
  const workspace = lockerTimingViewWorkspace();
  const rendered = await renderNativeTimingView(workspace, 'pickup-timing', { interaction, seed: 37 });
  assert.match(rendered.image.svg, /9007199254740997\.125/);
  assert.equal(rendered.projection.diagram.duration, 10);
  assert.equal(rendered.projection.observations[0].from.point.ref, 'requestSend');
});

test('Timing artifact selection refuses Class options and mismatched view kind', async () => {
  const workspace = lockerTimingViewWorkspace();
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'pickup-timing', { interaction, showOperations: true }),
    code('native-timing-option-scope'));
  const wrongFamily = structuredClone(workspace);
  wrongFamily.views[0].kind = 'sequence';
  delete wrongFamily.views[0].timingView;
  await assert.rejects(prepareNativeTimingViewArtifacts(wrongFamily, 'pickup-timing', { interaction }),
    code('native-timing-view-kind'));
});
