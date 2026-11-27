import assert from 'node:assert/strict';
import test from 'node:test';
import { parseNativeOperationViewOptions, projectNativeClassView, renderNativeClassView, SemanticDataError } from '@inkstick/core';
import { libraryOperationWorkspace } from '../examples/semantic/library-operation-view.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const workspace = libraryOperationWorkspace;
const view = (document = workspace(), extra = {}) => projectNativeClassView(document, 'catalogue', { showOperations: true, ...extra });
const native = (document, id) => document.model.resources[0].elements.find(element => element.id === id);
const rows = result => result.diagram.nodes.find(node => node.label === 'Book').operations;
const issue = (code, check = () => true) => error =>
  error instanceof SemanticDataError && error.diagnostics.some(diagnostic => diagnostic.code === code && check(diagnostic));

test('Operation presentation is opt-in and leaves default Class attributes intact', () => {
  const doc = workspace();
  const off = projectNativeClassView(doc, 'catalogue');
  const on = view(doc);
  assert.equal(off.operations, undefined);
  assert.deepEqual(rows(off), []);
  assert.equal(on.operations.length, 2);
  assert.deepEqual(on.members.filter(member => member.memberKey.startsWith('attributes.')), off.members);
});

test('direct Operation order is the native order rather than record enumerations', () => {
  const doc = workspace();
  doc.model.resources[0].elements.reverse();
  assert.deepEqual(view(doc).operations.map(({ operation }) => operation.ref), ['reserve', 'cancel']);
  assert.deepEqual(rows(view(doc)).map(({ displayKind }) => displayKind), ['method', 'method']);
});

test('Parameter directions, optional types and return offsets refer to the native signature', () => {
  const [row] = view().operations;
  assert.equal(row.text, '# reserve(in requested: Book [1], out matched: Member [1], inout [1]): Member [1] {query}');
  assert.deepEqual(row.parameters.map(({ direction }) => direction), ['in', 'out', 'inout']);
  assert.equal(row.parameters[2].name, undefined);
  assert.equal(row.parameters[2].type, undefined);
  assert.deepEqual(row.result.parameter, libraryRef('result'));
  assert.deepEqual(row.result.type, libraryRef('Member'));
  for (const part of [...row.parameters, row.result]) assert.equal(row.text.slice(part.start, part.end), part.text);
});

test('an Operation without a return has an empty parameter list and no result token', () => {
  const [, cancel] = view().operations;
  assert.equal(cancel.text, '+ cancel()');
  assert.deepEqual(cancel.parameters, []);
  assert.equal(cancel.result, undefined);
});

test('repeated classifier occurrences get independent display IDs for the same native Operation', () => {
  const doc = workspace();
  // Use a view without directed edges so multiple visible Books are unambiguous.
  doc.views.find(({ id }) => id === 'inventory').occurrences.push({ id: 'another book', element: libraryRef('Book') });
  const result = projectNativeClassView(doc, 'inventory', { showOperations: true });
  const originals = result.operations.filter(({ operation }) => operation.ref === 'reserve');
  assert.deepEqual(originals.map(({ occurrenceId }) => occurrenceId), ['book', 'another book']);
  assert.deepEqual(originals[0].operation, originals[1].operation);
  assert.notEqual(originals[0].presentationId, originals[1].presentationId);
});

test('multiple inverse-only Operations cannot establish row order', () => {
  const doc = workspace();
  delete native(doc, 'Book').properties.ownedOperation;
  for (const name of ['reserve', 'cancel']) native(doc, name).properties.class = [{ ref: 'Book' }];
  assert.throws(() => view(doc), issue('native-operation-order-inconclusive',
    ({ path, category }) => path.endsWith('/ownedOperation') && category === 'inconclusive'));
});

test('Operation mode and work settings have explicit native-version boundaries', () => {
  assert.deepEqual(parseNativeOperationViewOptions({}), { showOperations: false, maxOperationSteps: 100000 });
  assert.throws(() => parseNativeOperationViewOptions({ maxOperationSteps: 0 }), issue('native-operation-view-options'));
  const doc = workspace();
  doc.model.umlVersion = '2.5';
  assert.throws(() => view(doc), issue('native-operation-view-version'));
});

test('Parameter facets without view notation return a located refusal', () => {
  const doc = workspace();
  native(doc, 'requested').properties.isStream = [true];
  assert.throws(() => view(doc), issue('native-parameter-notation-unsupported',
    ({ path, elementId }) => path.endsWith('/isStream') && elementId === 'requested'));
});

test('shared Operation work is bounded before a partial projection is published', () => {
  assert.throws(() => view(workspace(), { maxOperationSteps: 1 }),
    issue('native-operation-view-budget', ({ category }) => category === 'inconclusive'));
});

test('signature rows render literal visibility, static underlining and abstract italics', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { image, projection } = await renderNativeClassView(workspace(), 'catalogue', { showOperations: true, renderer });
    assert.match(image.svg, /# reserve\(/);
    assert.match(image.svg, /\+ cancel\(\)/);
    assert.match(image.svg, /text-decoration="underline"/);
    assert.match(image.svg, /font-style="italic"/);
    assert(projection.members.some(({ memberKey, element }) => memberKey === 'operations.1' && element.ref === 'cancel'));
  }
});
