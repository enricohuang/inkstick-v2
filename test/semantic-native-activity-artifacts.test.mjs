import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  SemanticDataError, prepareNativeActivityViewArtifacts, prepareNativeClassViewArtifacts,
  prepareNativeSemanticViewArtifacts, renderNativeActivityView,
} from '@inkstick/core';
import { activity, parcelActivityWorkspace } from '../examples/semantic/parcel-activity-view.mjs';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';

const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('native Activity bundles contain independently hashed images and bindings', async () => {
  const workspace = parcelActivityWorkspace();
  for (const [renderer, format] of [['inkstick', 'svg'], ['excalidraw', 'png']]) {
    const options = { activity, renderer, format, seed: 79 };
    const artifacts = await prepareNativeActivityViewArtifacts(workspace, 'details', options);
    assert.deepEqual(artifacts.files.map(file => file.fileName), [
      'view.' + format, 'workspace.json', 'projection.json', 'manifest.json',
    ]);
    assert.equal(artifacts.manifest.renderer, renderer);
    assert.equal(artifacts.manifest.fullModelValidation, false);
    for (const file of artifacts.files) {
      const data = Buffer.from(file.content, file.encoding);
      assert.equal(data.length, file.bytes);
      assert.equal(createHash('sha256').update(data).digest('hex'), file.sha256);
      if (file.mimeType === 'image/png') assert.match(data.subarray(1, 4).toString('ascii'), /PNG/);
    }
    const projected = JSON.parse(artifacts.files[2].content);
    assert.deepEqual(JSON.parse(artifacts.files[1].content), workspace);
    assert.equal(projected.relationships.length, workspace.model.resources[0].elements.find(item => item.id === 'sort').properties.edge.length);
  }
});

test('the explicit Activity dispatch matches direct rendering and keeps the default Class bundles', async () => {
  const workspace = parcelActivityWorkspace();
  const options = { activity, direction: 'right', seed: 91 };
  const result = await renderNativeActivityView(workspace, 'details', options);
  const selected = await prepareNativeSemanticViewArtifacts(workspace, 'details', options);
  assert.equal(selected.files[0].content, result.image.svg);
  assert.deepEqual(JSON.parse(selected.files[2].content), result.projection);
  const structural = libraryAssociationWorkspace();
  const classOptions = { showAssociations: true };
  assert.deepEqual(await prepareNativeSemanticViewArtifacts(structural, 'loan-details', classOptions),
    await prepareNativeClassViewArtifacts(structural, 'loan-details', classOptions));
});

test('behavioral artifacts refuse unrelated selections and absent Activity selectors', async () => {
  const workspace = parcelActivityWorkspace();
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'details', { activity, showOperations: true }),
    diagnostic('native-activity-option-scope'));
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'details', { maxActivitySteps: 5 }),
    diagnostic('native-activity-option-scope'));
  await assert.rejects(prepareNativeSemanticViewArtifacts(workspace, 'details', {
    activity, umlDi: { resource: 'urn:example:diagram', diagramId: 'parcel' },
  }), diagnostic('structural-umldi-option-scope'));
});
