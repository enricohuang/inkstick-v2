import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileNativeUmlText, projectNativeSequenceView, renderNativeSequenceView, SemanticDataError,
  SemanticWorkspaceBindings,
} from '@inkstick/core';
import {
  parcelSequenceSource, parcelSequenceTextOptions, parcelSequenceTextView,
} from '../examples/semantic/parcel-native-sequence.mjs';

const compile = (source, options = {}) => compileNativeUmlText(source, { ...parcelSequenceTextOptions, ...options });
const wrap = body => '@startuml\n' + body + '\n@enduml\n';
const picked = (result, alias) => result.aliases.find(row => row.alias === 'Interaction::' + alias);
const error = (category, code) => reason => reason instanceof SemanticDataError &&
  reason.diagnostics.some(item => item.category === category && item.code === code && item.path);

test('the native reader lowers message arrows to explicit send and receive identities', () => {
  const { result, interaction } = parcelSequenceTextView();
  const view = projectNativeSequenceView(result.workspace, 'intake', { interaction });
  assert.deepEqual(view.messages.map(row => row.native.sort), ['synchCall', 'reply', 'asynchCall', 'reply']);
  const [request] = view.messages;
  assert.deepEqual(request.native.sender, picked(result, 'Scanner').element);
  assert.deepEqual(request.native.receiver, picked(result, 'Registry').element);
  assert.deepEqual(request.native.sendEvent, picked(result, 'send_request').element);
  assert.deepEqual(request.native.receiveEvent, picked(result, 'receive_request').element);
  assert.equal(picked(result, 'notify').source.line, 9);
});

test('nested scopes carry independent native fragment order and passive guard roles', () => {
  const { result, interaction } = parcelSequenceTextView();
  const ownership = new SemanticWorkspaceBindings(result.workspace).ownership();
  const notify = picked(result, 'registered::operand_1::scheduled::operand_1::receive_notify');
  const owner = picked(result, 'registered::operand_1::scheduled::operand_1');
  assert.deepEqual(ownership.ownerOf(notify.element), owner.element);
  const source = result.workspace.views[0].interactionView.linearizations.find(row => row.scope.ref === owner.element.ref);
  assert.deepEqual(source.fragments[1], notify.element);
  const projection = projectNativeSequenceView(result.workspace, 'intake', { interaction });
  const guard = projection.fragments.find(row => row.element.ref === owner.element.ref).native.guard;
  assert.equal(guard.specification.caption, 'collection scheduled');
});

test('unsupported Sequence directives and a missing operand terminator are located', () => {
  assert.throws(() => compile(wrap('participant A as A\nactivate A')),
    error('unsupported-capability', 'native-text-sequence-construct'));
  assert.throws(() => compile(wrap('participant A as A\nopt "ready"')),
    error('malformed-transport', 'native-text-fragment-end'));
});

test('the reader and the native builder debit one work allowance', () => {
  const { work } = compile(parcelSequenceSource);
  assert.equal(compile(parcelSequenceSource, { maxAuthoringSteps: work.usedAuthoringSteps }).work.usedAuthoringSteps,
    work.usedAuthoringSteps);
  assert.throws(() => compile(parcelSequenceSource, { maxAuthoringSteps: work.usedAuthoringSteps - 1 }),
    error('inconclusive', 'native-authoring-budget'));
});

test('both Sequence styles render authored nested guards and asynchronous messages', async () => {
  const { result, interaction } = parcelSequenceTextView();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { image } = await renderNativeSequenceView(result.workspace, 'intake', { interaction, renderer });
    assert.match(image.svg, /barcode readable/);
    assert.match(image.svg, /collection scheduled/);
    assert.match(image.svg, /Notify pickup desk/);
  }
});
