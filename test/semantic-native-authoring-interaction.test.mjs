import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, projectNativeSequenceView, renderNativeSequenceView, SemanticDataError,
  SemanticWorkspaceBindings,
} from '@inkstick/core';
import {
  parcelSequenceAuthoringView, parcelSequenceDeclarations,
} from '../examples/semantic/parcel-sequence-authoring.mjs';

const build = () => buildNativeUmlWorkspace(parcelSequenceDeclarations());
const identity = (result, alias) => result.aliases.find(row => row.alias === alias).element;
const diagnose = code => error => error instanceof SemanticDataError && error.diagnostics[0].code === code;

test('authored message, operand and execution roles keep qualified identities', () => {
  const result = build();
  const { workspace } = result;
  const owner = new SemanticWorkspaceBindings(workspace).ownership();
  const element = alias => identity(result, 'Intake::' + alias);
  const projection = projectNativeSequenceView(workspace, 'intake', { interaction: identity(result, 'Intake') });
  const receipt = projection.messages.find(row => row.native.name === 'Return receipt');
  assert.deepEqual(receipt.native.sendEvent, element('recorded::success::receiptSent'));
  assert.deepEqual(owner.ownerOf(receipt.native.sendEvent), element('recorded::success'));
  const [post] = projection.executions;
  assert.deepEqual(post.start, element('scanReceived'));
  assert.deepEqual(post.finish, receipt.native.sendEvent);
  assert.equal(projection.messages.find(row => row.native.name === 'Notify audit').native.kind, 'lost');
});

test('the authored lifeline permutation leaves native message direction and order facts intact', () => {
  const input = parcelSequenceDeclarations();
  const primary = buildNativeUmlWorkspace(input);
  input.views[0].interactionView.lifelineOrder.reverse();
  const reordered = buildNativeUmlWorkspace(input);
  const options = { interaction: identity(primary, 'Intake') };
  const first = projectNativeSequenceView(primary.workspace, 'intake', options);
  const second = projectNativeSequenceView(reordered.workspace, 'intake', options);
  assert.deepEqual(second.diagram.participants, first.diagram.participants.toReversed());
  assert.deepEqual(second.nativeOrderFacts, first.nativeOrderFacts);
  assert.deepEqual(second.messages, first.messages);
});

test('sequence intent rejects cross-family use and ill-typed aliases', () => {
  const input = parcelSequenceDeclarations();
  input.views[0].kind = 'class';
  assert.throws(() => buildNativeUmlWorkspace(input), diagnose('native-authoring-interaction-view-family'));
  input.views[0].kind = 'sequence';
  input.views[0].interactionView.lifelineOrder[0] = 'Intake::scan';
  assert.throws(() => buildNativeUmlWorkspace(input), error => diagnose('native-authoring-reference-kind')(error) &&
    error.diagnostics[0].path === '/views/0/interactionView/lifelineOrder/0');
});

test('unsupported combined operators and misplaced execution roles retain distinct refusals', () => {
  const input = parcelSequenceDeclarations();
  const fragment = input.declarations[0].fragments[3];
  fragment.operator = 'critical';
  assert.throws(() => buildNativeUmlWorkspace(input), diagnose('native-authoring-interaction-operator'));
  fragment.operator = 'opt';
  input.declarations[0].fragments[0].execution = 'post';
  assert.throws(() => buildNativeUmlWorkspace(input), diagnose('native-authoring-execution-role'));
});

test('both Sequence renderers show authored passive guard, lost message and ref frame', async () => {
  const { workspace, interaction } = parcelSequenceAuthoringView();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeSequenceView(workspace, 'intake', { interaction, renderer });
    assert.match(image.svg, /record committed/);
    assert.match(image.svg, /data-unknown-occurrence="lost"/);
    assert.match(image.svg, /data-sequence-reference="true"/);
    assert.ok(image.layout.executions.some(row => row.execution === projection.executions[0].executionKey));
  }
});
