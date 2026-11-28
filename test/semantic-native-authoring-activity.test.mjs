import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, projectNativeActivityView, renderNativeActivityView,
  SemanticDataError, SemanticWorkspaceBindings,
} from '@inkstick/core';
import {
  parcelActivityAuthoringView, parcelActivityDeclarations,
} from '../examples/semantic/parcel-activity-authoring.mjs';

test('authored ObjectFlow endpoints are qualified Pins with their actual OpaqueAction owners', () => {
  const result = buildNativeUmlWorkspace(parcelActivityDeclarations());
  const bindings = new SemanticWorkspaceBindings(result.workspace);
  const element = alias => result.aliases.find(row => row.alias === 'Intake::' + alias).element;
  const source = element('scan::label');
  const target = element('store::label');
  assert.deepEqual(bindings.ownership().ownerOf(source), element('scan'));
  assert.deepEqual(bindings.ownership().ownerOf(target), element('store'));
  assert.deepEqual(bindings.relations().referenceSet(element('transfer'), 'source'), [source]);
  assert.deepEqual(bindings.relations().referenceSet(element('transfer'), 'target'), [target]);
  assert.deepEqual(bindings.relations().referenceSet(element('desk'), 'node'), [
    element('start'), element('scan'), element('accept'), element('discard'),
  ]);
});

test('Pin uniqueness stays an explicit native constraint with the authored location', () => {
  const input = parcelActivityDeclarations();
  delete input.declarations[1].nodes[1].outputs[0].isUnique;
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics.some(item => item.code === 'Pin-not_unique' &&
      item.hint.endsWith('/declarations/1/nodes/1/outputs/0')));
});

test('specialized Activity actions and orphan Pin declarations get distinct diagnostics', () => {
  const input = parcelActivityDeclarations();
  const candidate = input.declarations[1].nodes[1];
  candidate.kind = 'call-operation-action';
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].category === 'unsupported-capability' &&
    error.diagnostics[0].code === 'native-authoring-activity-kind');
  candidate.kind = 'input-pin';
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].category === 'invalid-model' &&
    error.diagnostics[0].code === 'native-authoring-pin-owner');
});

test('authored Activity flow and guard retain direction and passive captions', () => {
  const { workspace, activity } = parcelActivityAuthoringView();
  const right = projectNativeActivityView(workspace, 'intake', { activity, direction: 'right' });
  const left = projectNativeActivityView(workspace, 'intake', { activity, direction: 'left' });
  assert.deepEqual(left.relationships, right.relationships);
  assert.deepEqual(right.relationships.filter(row => row.guard).map(row => row.guardCaption),
    ['barcode readable', 'barcode unreadable']);
  assert.ok(right.nodes.some(row => row.body?.includes('Read the parcel barcode')));
});

test('authored Activity partitions and passive text render in both styles', async () => {
  const { workspace, activity } = parcelActivityAuthoringView();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeActivityView(workspace, 'intake', { activity, renderer });
    assert.equal(projection.partitions.filter(row => row.partition).length, 2);
    assert.match(image.svg, /Pickup desk/);
    assert.match(image.svg, /barcode readable/);
  }
});
